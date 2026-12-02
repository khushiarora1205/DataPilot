import re
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

MAX_VALUES_SHOWN = 50  # most distinct values we show the AI for one column
SMALL_TABLE_ROWS = 12  # in tiny tables we show every column's values; otherwise only category-like columns

# Which fill strategies make sense for which kind of column
ALLOWED_STRATEGIES = {
    "number": {"mean", "median", "mode", "leave"},
    "text": {"mode", "unknown", "leave"},
}


# Short, plain-language messages that are fine to show to people using the app.
# (The technical details go into `warnings`, which is for logs and developers.)
NOTICE_SMART_FIXES = (
    "Some automatic fixes for spelling and formats couldn't be applied this time. "
    "Your data is still cleaned. Run it again in a minute for a more thorough pass."
)
NOTICE_BLANKS = "Some blank values couldn't be filled this time."
NOTICE_EMPTY = "There were no rows to clean."


@dataclass
class CleaningResult:
    df: pd.DataFrame                              # the cleaned data
    log: list = field(default_factory=list)       # every change we made, in order
    warnings: list = field(default_factory=list)  # technical details: things that were skipped or went wrong
    notices: list = field(default_factory=list)   # plain-language messages that are safe to show to users


def _num(x):
    """numpy number -> plain float, or None if it isn't a finite number (safe for JSON)."""
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, 4) if np.isfinite(x) else None


class DataCleaning:
    """Cleaning pipeline: deterministic rules first, optional AI advice second.

    Golden rule: the AI only ADVISES ("change 'NYC' to 'New York'", "use the median for salary").
    All actual changes are made by the pandas code in this class, which checks the advice first.
    Every method returns a NEW DataFrame; the DataFrame you pass in is never modified.

    Quick use:
        DataCleaning().clean_data(df)                          # rules only
        DataCleaning().clean(df, advisor=ai_agent)             # rules + AI advice + change log
    """

    # Text values that really mean "nothing here"
    MISSING_TOKENS = {"", "na", "n/a", "nan", "null", "none", "nil", "-", "--", "?"}

    # Column names that look like IDs, e.g. "id", "user_id", "id_number", "user id".
    # We never invent values for these columns.
    _ID_PATTERN = re.compile(r"(^|[_\s])id($|[_\s])")

    # Two date shapes we recognise. Everything else (month names, two-digit years, no
    # separators, ...) is left alone rather than risked.
    _DATE_YMD = re.compile(r"^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\s*$")           # YYYY-MM-DD: always this order
    _DATE_SHORT_YEAR_LAST = re.compile(r"^\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\s*$")  # DD-MM-YYYY or MM-DD-YYYY: order unknown
    _DATE_MATCH_THRESHOLD = 0.6  # a column counts as "dates" once at least this share of it looks like one

    # ------------------------------------------------------------------
    # Small helpers
    # ------------------------------------------------------------------
    @classmethod
    def _looks_like_id(cls, column_name):
        return bool(cls._ID_PATTERN.search(str(column_name).lower()))

    @classmethod
    def _read_ymd(cls, value):
        """'2023-01-15' style. Always year-month-day by convention, so never ambiguous.
        Returns (year, month, day), or None if it isn't this shape or isn't a real date."""
        if not isinstance(value, str):
            return None
        m = cls._DATE_YMD.match(value)
        if not m:
            return None
        year, month, day = (int(g) for g in m.groups())
        if 1 <= month <= 12 and 1 <= day <= 31:
            return year, month, day
        return None

    @classmethod
    def _read_short_year_last(cls, value):
        """'15-02-2023' style: the year is last, and whether the day comes first or the month
        comes first isn't yet known. Returns (year, p1, p2) -- the two short numbers in the order
        they appear in the string -- or None if it isn't this shape or isn't a real date.
        If one of p1/p2 is over 12, it can only be the day (no month goes that high), so that
        value is already provable on its own; the caller resolves the rest from there."""
        if not isinstance(value, str):
            return None
        m = cls._DATE_SHORT_YEAR_LAST.match(value)
        if not m:
            return None
        p1, p2, year = (int(g) for g in m.groups())
        if p1 > 31 or p2 > 31 or (p1 > 12 and p2 > 12):
            return None  # neither number could be a month: not a real date
        return year, p1, p2

    @classmethod
    def _date_hit_ratio(cls, series):
        """What share of this column's non-blank values look like one of our two date shapes."""
        non_null = series.dropna()
        if non_null.empty or cls._kind(series) != "text":
            return 0.0
        is_date = non_null.map(lambda v: cls._read_ymd(v) is not None or cls._read_short_year_last(v) is not None)
        return is_date.mean()

    @classmethod
    def _looks_like_date_column(cls, series):
        return cls._date_hit_ratio(series) >= cls._DATE_MATCH_THRESHOLD

    @staticmethod
    def _kind(series):
        """'number', 'text' or 'other' (dates, True/False, ...)."""
        dtype = series.dtype
        if pd.api.types.is_bool_dtype(dtype):
            return "other"
        if pd.api.types.is_numeric_dtype(dtype):
            return "number"
        if dtype == object or isinstance(dtype, pd.StringDtype):
            return "text"
        return "other"

    def _text_columns(self, df):
        return [c for c in df.columns if self._kind(df[c]) == "text"]

    @staticmethod
    def _record(log, step, column, action, count=None, source="rule", reason=None, old=None, new=None):
        """Adds one line to the change log (does nothing if no log was given).
        old / new are the before and after values, when there is a single clear pair."""
        if log is None:
            return
        entry = {"step": step, "column": column, "action": action, "source": source}
        if count is not None:
            entry["count"] = int(count)
        if reason:
            entry["reason"] = reason
        if old is not None:
            entry["old"] = str(old)
        if new is not None:
            entry["new"] = str(new)
        log.append(entry)

    @staticmethod
    def _notify(notices, text):
        """Adds a user-facing message once (does nothing if no list was given)."""
        if notices is not None and text not in notices:
            notices.append(text)

    @staticmethod
    def _verify(before, after):
        """Safety check after a step that must not add or remove rows/columns or create blanks."""
        problems = []
        if list(before.columns) != list(after.columns):
            problems.append("the columns changed")
        if len(before) != len(after):
            problems.append("the number of rows changed")
        if int(after.isna().sum().sum()) > int(before.isna().sum().sum()):
            problems.append("new blank values appeared")
        return problems

    @staticmethod
    def _numeric_view(series):
        """Text -> numbers where possible ('$5,000' -> 5000). Values that can't convert become NaN."""
        cleaned = (
            series.astype(str)
            .str.replace(r"[$€£₹\s]", "", regex=True)
            .str.replace(",", "", regex=False)
        )
        return pd.to_numeric(cleaned, errors="coerce")

    # ------------------------------------------------------------------
    # Step 1: tidy up text
    # ------------------------------------------------------------------
    def standardize_text(self, df, log=None):
        """Trims spaces around text and turns placeholders like 'N/A' or '' into real blanks."""
        df = df.copy()
        for col in self._text_columns(df):
            original = df[col]
            trimmed = original.apply(lambda x: x.strip() if isinstance(x, str) else x)
            is_placeholder = trimmed.apply(
                lambda x: isinstance(x, str) and x.lower() in self.MISSING_TOKENS
            )
            n_trimmed = int(((trimmed != original) & original.notna()).sum())
            n_placeholders = int(is_placeholder.sum())

            df[col] = trimmed.mask(is_placeholder, np.nan)

            if n_trimmed:
                self._record(log, "tidy_text", col, "Trimmed extra spaces", count=n_trimmed)
            if n_placeholders:
                self._record(log, "tidy_text", col,
                             'Turned placeholders like "N/A" or empty text into blanks',
                             count=n_placeholders)
        return df

    # ------------------------------------------------------------------
    # Step 1b: standardize dates to DD/MM/YYYY
    # ------------------------------------------------------------------
    def standardize_dates(self, df, log=None, warnings=None, notices=None):
        """Rewrites recognisable dates as DD/MM/YYYY. Blanks are always left blank.

        A value only changes when its day/month order is certain -- either the format itself says
        so ('2023-01-15' is always year-month-day by convention), or another value in the SAME
        column proves the column's convention (one '15-02-2023' proves the whole column is
        day-first, since no month is 15). A value left with no such proof anywhere in its column
        is kept exactly as it was, rather than guessed at. Runs before duplicates are removed, so
        two rows that differ only in date format (e.g. '2023-01-15' vs '15/01/2023' for the same
        day) are still caught as the same row.
        """
        df = df.copy()
        warnings = warnings if warnings is not None else []

        for col in self._text_columns(df):
            series = df[col]
            if not self._looks_like_date_column(series):
                continue
            non_null = series.dropna()
            if non_null.empty:
                continue

            ymd = non_null.map(self._read_ymd)
            short = non_null.map(self._read_short_year_last)

            # Does any value in this column PROVE the day/month order? (a part over 12 can only
            # be a day.) If different rows disagree, trust none of them.
            day_is_first = None
            conflict = False
            for parsed in short:
                if parsed is None:
                    continue
                _, p1, p2 = parsed
                if p1 > 12:
                    proven = True
                elif p2 > 12:
                    proven = False
                else:
                    continue
                if day_is_first is None:
                    day_is_first = proven
                elif day_is_first != proven:
                    conflict = True

            new_values = series.copy()
            changed = 0
            skipped = 0
            for idx in non_null.index:
                original = non_null.loc[idx]
                if ymd.loc[idx] is not None:
                    year, month, day = ymd.loc[idx]
                elif short.loc[idx] is not None:
                    year, p1, p2 = short.loc[idx]
                    if p1 > 12:
                        day, month = p1, p2
                    elif p2 > 12:
                        day, month = p2, p1
                    elif conflict or day_is_first is None:
                        skipped += 1
                        continue  # no proof anywhere in this column: leave it exactly as it was
                    elif day_is_first:
                        day, month = p1, p2
                    else:
                        day, month = p2, p1
                else:
                    continue  # doesn't match either date shape: leave it exactly as it was

                formatted = f"{day:02d}/{month:02d}/{year:04d}"
                if formatted != original:
                    new_values.loc[idx] = formatted
                    changed += 1

            if changed:
                df[col] = new_values
                self._record(log, "standardize_dates", col,
                             f"Standardized {changed} date(s) to DD/MM/YYYY", count=changed)
            if skipped:
                warnings.append(
                    f"Left {skipped} date(s) in '{col}' unchanged: the day/month order couldn't "
                    "be told apart from the data in this column."
                )
                self._notify(
                    notices,
                    f'Some dates in "{col}" were left in their original format because the day '
                    "and month order couldn't be told apart safely.",
                )

        return df

    # ------------------------------------------------------------------
    # Step 2: fix data types
    # ------------------------------------------------------------------
    def _convert_if_numeric(self, series):
        """Converts a text column to numbers, but ONLY if every value can be converted."""
        non_null = series.dropna()
        if non_null.empty:
            return series

        as_text = non_null.astype(str)
        # Keep as text: zip codes / IDs with leading zeros ("02134") ...
        if as_text.str.match(r"^0\d").any():
            return series
        # ... and very long numbers (phone or card numbers) that would lose precision.
        if as_text.str.count(r"\d").gt(15).any():
            return series

        numbers = self._numeric_view(series)

        # If converting created new blanks, some values were real text, so leave the column alone.
        if numbers.isna().sum() == series.isna().sum():
            return numbers
        return series

    def fix_data_types(self, df, log=None):
        """Converts text columns that are really numbers (e.g. '25', '$5,000') to numeric."""
        df = df.copy()
        for col in self._text_columns(df):
            converted = self._convert_if_numeric(df[col])
            if pd.api.types.is_numeric_dtype(converted.dtype):
                df[col] = converted
                self._record(log, "fix_types", col, "Converted text to numbers",
                             count=converted.notna().sum())
        return df

    # ------------------------------------------------------------------
    # Step 3: remove duplicates
    # ------------------------------------------------------------------
    def remove_duplicates(self, df, log=None):
        """Removes duplicate rows."""
        result = df.drop_duplicates().reset_index(drop=True)
        removed = len(df) - len(result)
        if removed:
            self._record(log, "remove_duplicates", "(all columns)",
                         f"Removed {removed} duplicate row(s)", count=removed)
        return result

    # ------------------------------------------------------------------
    # Profiling: a small summary of the data (this is what the AI gets to see, NOT the rows)
    # ------------------------------------------------------------------
    def profile(self, df, columns=None):
        rows = len(df)
        info_by_column = {}

        for col in (columns if columns is not None else list(df.columns)):
            series = df[col]
            kind = self._kind(series)
            non_null = series.dropna()
            blanks = int(series.isna().sum())

            info = {
                "type": kind,
                "blank_count": blanks,
                "blank_pct": round(100 * blanks / rows, 1) if rows else 0.0,
                "distinct_values": int(non_null.nunique()),
            }

            if kind == "number" and len(non_null):
                info.update(
                    min=_num(non_null.min()),
                    max=_num(non_null.max()),
                    mean=_num(non_null.mean()),
                    median=_num(non_null.median()),
                    skew=_num(non_null.skew()) if len(non_null) >= 3 else None,
                )

            elif kind == "text" and len(non_null):
                counts = non_null.astype(str).value_counts()
                info["top_values"] = [[v, int(c)] for v, c in counts.head(5).items()]

                numeric = self._numeric_view(non_null)
                if numeric.notna().mean() >= 0.5:
                    # A column that is mostly numbers: only the odd ones out need attention
                    odd = non_null[numeric.isna()].astype(str).value_counts().head(MAX_VALUES_SHOWN)
                    info["odd_values"] = [[v, int(c)] for v, c in odd.items()]
                elif info["distinct_values"] <= MAX_VALUES_SHOWN and (
                    info["distinct_values"] / len(non_null) <= 0.5 or len(non_null) <= SMALL_TABLE_ROWS
                ):
                    # Category-like column (city, department, ...): safe and useful to list
                    info["values"] = [[v, int(c)] for v, c in counts.items()]
                else:
                    # Mostly-unique values (names, emails, free text): not listed, so not sent to the AI
                    info["note"] = "mostly unique values (names, emails or free text), not listed"

            info_by_column[col] = info

        return {"rows": rows, "columns": info_by_column}

    # ------------------------------------------------------------------
    # AI-suggested spelling / format fixes (applied by us, after checking them)
    # ------------------------------------------------------------------
    def apply_value_fixes(self, df, fixes, log=None, warnings=None, source="ai"):
        """fixes looks like {"city": {"NYC": "New York", "new york": "New York"}}.

        We only apply a fix if the old value really exists in that text column.
        Anything else in the advice is ignored.
        """
        df = df.copy()
        warnings = warnings if warnings is not None else []

        for col, mapping in (fixes or {}).items():
            if col not in df.columns or self._kind(df[col]) != "text":
                warnings.append(f"Ignored suggested fixes for '{col}': not a text column in this data.")
                continue

            present = {v for v in df[col].dropna() if isinstance(v, str)}
            valid = {}
            for old, new in mapping.items():
                if not isinstance(old, str) or not isinstance(new, str):
                    continue
                new = new.strip()
                if old in present and new and new != old:
                    valid[old] = new
            if not valid:
                continue

            before = df[col]
            df[col] = before.map(lambda v: valid.get(v, v) if isinstance(v, str) else v)
            for old, new in valid.items():
                self._record(log, "fix_values", col, f'Changed "{old}" to "{new}"',
                             count=(before == old).sum(), source=source, old=old, new=new)
        return df

    def _apply_ai_value_fixes(self, df, advisor, log, warnings, notices=None):
        """Asks the advisor for spelling/format fixes, applies the valid ones, and checks nothing broke."""
        profile = self.profile(df)
        reviewable = [
            c for c, i in profile["columns"].items()
            if i["type"] == "text" and (i.get("values") or i.get("odd_values"))
        ]
        if not reviewable:
            return df  # nothing worth asking about, so don't spend an AI call

        try:
            fixes = advisor.suggest_value_fixes(profile)
        except Exception as e:
            warnings.append(f"AI spelling/format check was skipped: {e}")
            self._notify(notices, NOTICE_SMART_FIXES)
            return df
        if not fixes:
            return df

        stage_log = []
        fixed = self.apply_value_fixes(df, fixes, stage_log, warnings)

        problems = self._verify(df, fixed)
        if problems:
            warnings.append("AI spelling/format fixes were rolled back because " + " and ".join(problems) + ".")
            self._notify(notices, NOTICE_SMART_FIXES)
            return df

        log.extend(stage_log)
        # "60k" -> "60000" only becomes a real number after re-running the type fix.
        # Fixing spellings can also create new duplicates ("NYC" and "New York" rows).
        fixed = self.fix_data_types(fixed, log)
        fixed = self.remove_duplicates(fixed, log)
        return fixed

    # ------------------------------------------------------------------
    # Filling blanks
    # ------------------------------------------------------------------
    def choose_imputation_strategies(self, df, max_missing_pct=50):
        """Picks a fill strategy for every column that has blanks, based on the data itself.

        Returns {column: {"strategy", "reason", "locked", "hard"}}
          locked: the AI is not allowed to change this choice
          hard  : nobody may fill this column (IDs, dates, empty columns)
        """
        choices = {}
        rows = len(df)

        for col in df.columns:
            series = df[col]
            blanks = int(series.isna().sum())
            if blanks == 0:
                continue

            kind = self._kind(series)
            non_null = series.dropna()
            blank_pct = 100 * blanks / rows

            if self._looks_like_id(col):
                choice = ("leave", "ID column: values are never invented", True, True)
            elif self._looks_like_date_column(series):
                choice = ("leave", "date column: dates are never invented", True, True)
            elif kind == "other":
                choice = ("leave", "not a number or text column (e.g. a date)", True, True)
            elif non_null.empty:
                choice = ("leave", "the whole column is blank", True, True)
            elif blank_pct > max_missing_pct:
                choice = ("leave", f"{blank_pct:.0f}% of values are blank: too many to fill honestly", True, False)
            elif kind == "number":
                distinct = non_null.nunique()
                skew = non_null.skew() if len(non_null) >= 3 else np.nan
                if distinct <= 10 and distinct / len(non_null) <= 0.2:
                    choice = ("mode", "only a few distinct values (like a rating or a flag)", False, False)
                elif abs(skew) > 1:  # NaN skew compares as False
                    choice = ("median", "skewed numbers: the median is safer than the mean", False, False)
                else:
                    choice = ("mean", "fairly evenly spread numbers", False, False)
            else:  # text
                shares = non_null.astype(str).value_counts(normalize=True)
                if shares.iloc[0] >= 0.5:
                    choice = ("mode", f'"{shares.index[0]}" makes up {shares.iloc[0]:.0%} of the values', False, False)
                else:
                    choice = ("unknown", "no dominant value, so we don't guess one", False, False)

            choices[col] = {"strategy": choice[0], "reason": choice[1], "locked": choice[2], "hard": choice[3]}

        return choices

    def apply_imputation(self, df, choices, log=None, warnings=None):
        """choices looks like {"salary": {"strategy": "median", "reason": "...", "source": "ai"}}."""
        df = df.copy()
        warnings = warnings if warnings is not None else []

        for col, choice in choices.items():
            series = df[col]
            blanks = int(series.isna().sum())
            if blanks == 0:
                continue

            strategy = choice["strategy"]
            reason = choice.get("reason")
            source = choice.get("source", "rule")
            kind = self._kind(series)

            if strategy != "leave" and strategy not in ALLOWED_STRATEGIES.get(kind, set()):
                warnings.append(f"Skipped '{col}': '{strategy}' doesn't work for {kind} columns.")
                strategy = "leave"
            if series.notna().sum() == 0:
                strategy = "leave"

            if strategy == "leave":
                self._record(log, "fill_blanks", col, f"Left {blanks} blank value(s) empty",
                             count=blanks, source=source, reason=reason)
                continue

            if kind == "number":
                if strategy == "mean":
                    fill = series.mean()
                elif strategy == "median":
                    fill = series.median()
                else:
                    fill = series.mode().iloc[0]

                # A column of whole numbers (like age) should get a whole number back, not 26.67
                is_whole = bool((series.dropna() % 1 == 0).all())
                if is_whole:
                    fill = round(fill)

                df[col] = series.fillna(fill)
                if is_whole:
                    df[col] = df[col].astype("int64")
                action = f"Filled {blanks} blank(s) with the {strategy} ({fill:g})"
                shown = f"{fill:g}"

            else:  # text
                fill = "Unknown"
                if strategy == "mode":
                    fill = series.dropna().astype(str).value_counts().index[0]
                    action = f'Filled {blanks} blank(s) with the most common value ("{fill}")'
                else:
                    action = f'Filled {blanks} blank(s) with "Unknown"'
                df[col] = series.fillna(fill)
                shown = fill

            self._record(log, "fill_blanks", col, action, count=blanks, source=source, reason=reason, new=shown)

        return df

    def handle_missing_values(self, df, strategy="auto", text_strategy="auto",
                              advisor=None, log=None, warnings=None, max_missing_pct=50, notices=None):
        """Fills blanks.

        strategy      (number columns): "auto" (decide per column from the data), "mean", "median",
                                        "mode", or "drop" (drop rows that have any blank)
        text_strategy (text columns)  : "auto", "unknown" (fill with 'Unknown') or "mode"
        advisor       : optional AI helper. In "auto" mode it may improve the per-column choice,
                        but it can never fill ID/date columns or columns that are mostly blank.
        """
        if strategy not in {"auto", "mean", "median", "mode", "drop"}:
            raise ValueError(f"Unknown strategy: {strategy}")
        if text_strategy not in {"auto", "unknown", "mode"}:
            raise ValueError(f"Unknown text_strategy: {text_strategy}")
        warnings = warnings if warnings is not None else []

        if strategy == "drop":
            result = df.dropna().reset_index(drop=True)
            removed = len(df) - len(result)
            if removed:
                self._record(log, "fill_blanks", "(all columns)",
                             f"Dropped {removed} row(s) that had blank values", count=removed)
            return result

        df = df.copy()
        rule_choices = self.choose_imputation_strategies(df, max_missing_pct)

        final = {}
        auto_columns = []  # columns where the strategy is ours (or the AI's) to decide
        for col, rule in rule_choices.items():
            kind = self._kind(df[col])
            fixed = strategy if kind == "number" else text_strategy
            if rule["hard"]:
                final[col] = {"strategy": "leave", "reason": rule["reason"], "source": "rule"}
            elif fixed != "auto":
                final[col] = {"strategy": fixed, "reason": "strategy chosen by the caller", "source": "rule"}
            else:
                final[col] = {"strategy": rule["strategy"], "reason": rule["reason"], "source": "rule"}
                if not rule["locked"]:
                    auto_columns.append(col)

        # --- optional AI advice for the columns that are still open ---
        if advisor is not None and auto_columns:
            profile = self.profile(df, columns=auto_columns)
            for col in auto_columns:
                profile["columns"][col]["rule_choice"] = {
                    "strategy": rule_choices[col]["strategy"],
                    "reason": rule_choices[col]["reason"],
                }
            try:
                suggestions = advisor.suggest_imputation(profile) or {}
            except Exception as e:
                warnings.append(f"AI advice on filling blanks was skipped (using rules instead): {e}")
                self._notify(notices, NOTICE_BLANKS)
                suggestions = {}

            for col in auto_columns:
                suggestion = suggestions.get(col)
                if not suggestion:
                    continue
                kind = self._kind(df[col])
                chosen = suggestion.get("strategy")
                if chosen not in ALLOWED_STRATEGIES.get(kind, set()):
                    warnings.append(f"Ignored AI suggestion for '{col}': '{chosen}' doesn't work for {kind} columns.")
                    continue
                final[col] = {"strategy": chosen, "reason": suggestion.get("reason") or "AI suggestion", "source": "ai"}

        filled = self.apply_imputation(df, final, log, warnings)

        problems = self._verify(df, filled)
        if problems:  # should never happen, but never hand back damaged data
            warnings.append("Filling blanks was rolled back because " + " and ".join(problems) + ".")
            self._notify(notices, NOTICE_BLANKS)
            return df
        return filled

    # ------------------------------------------------------------------
    # Run everything, in a sensible order
    # ------------------------------------------------------------------
    def clean(self, df, advisor=None, strategy="auto", text_strategy="auto", max_missing_pct=50):
        """Full pipeline. Returns a CleaningResult(df, log, warnings, notices).

        Order matters:
          1. tidy text            ('N/A' -> blank)
          2. standardize dates    ('2023-01-15' / '15-02-2023' -> '15/01/2023', ambiguous ones kept as-is)
          3. fix types            ('$5,000' -> 5000)
          4. remove duplicates    (so duplicates don't skew averages, and so same-day dates in
                                   different formats are recognised as the same date)
          5. AI spelling/format fixes (optional), then fix types + duplicates again
          6. fill blanks          (numbers AND text, strategy chosen per column; dates are never invented)
        """
        log, warnings, notices = [], [], []
        if df.empty:
            return CleaningResult(df.copy(), log, ["There were no rows to clean."], [NOTICE_EMPTY])

        df = self.standardize_text(df, log)
        df = self.standardize_dates(df, log, warnings, notices)
        df = self.fix_data_types(df, log)
        df = self.remove_duplicates(df, log)

        if advisor is not None:
            df = self._apply_ai_value_fixes(df, advisor, log, warnings, notices)

        df = self.handle_missing_values(
            df, strategy=strategy, text_strategy=text_strategy, advisor=advisor,
            log=log, warnings=warnings, max_missing_pct=max_missing_pct, notices=notices,
        )
        return CleaningResult(df, log, warnings, notices)

    def clean_data(self, df, strategy="auto", text_strategy="auto"):
        """Rule-based cleaning only. Returns just the cleaned DataFrame."""
        return self.clean(df, strategy=strategy, text_strategy=text_strategy).df