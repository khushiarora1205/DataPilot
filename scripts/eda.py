import numpy as np
import pandas as pd

from .data_cleaning import DataCleaning

MAX_CATEGORIES = 50  # skip text columns with more distinct values than this (names, free text)


def _num(x):
    """numpy number -> plain float, or None if it isn't a finite number (safe for JSON)."""
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, 4) if np.isfinite(x) else None


def compute_facts(df):
    """Works out real numbers about the data with pandas (no AI involved).

    The AI is only asked to explain these facts, so it can't make up statistics.
    Everything returned is plain JSON-safe Python.
    """
    rows = len(df)
    facts = {"rows": rows, "columns": len(df.columns)}
    if rows == 0:
        return facts

    # --- blanks ---
    blanks = df.isna().sum()
    facts["blank_values_total"] = int(blanks.sum())
    facts["columns_with_blanks"] = {
        str(col): {"count": int(n), "pct": round(100 * n / rows, 1)} for col, n in blanks.items() if n
    }

    # --- numbers: spread and outliers (ID-like columns are skipped, their numbers mean nothing) ---
    numeric_cols = [
        c for c in df.columns
        if pd.api.types.is_numeric_dtype(df[c])
        and not pd.api.types.is_bool_dtype(df[c])
        and not DataCleaning._looks_like_id(c)
    ]
    numeric = {}
    for col in numeric_cols:
        s = df[col].dropna()
        if s.empty:
            continue
        info = {
            "min": _num(s.min()), "max": _num(s.max()),
            "mean": _num(s.mean()), "median": _num(s.median()), "std": _num(s.std()),
        }
        if len(s) >= 4:
            q1, q3 = s.quantile(0.25), s.quantile(0.75)
            iqr = q3 - q1
            if iqr > 0:
                outliers = s[(s < q1 - 1.5 * iqr) | (s > q3 + 1.5 * iqr)]
                if len(outliers):
                    order = np.argsort(-(outliers - s.median()).abs().to_numpy())[:3]
                    info["outliers"] = {
                        "count": int(len(outliers)),
                        "most_extreme_values": [_num(v) for v in outliers.iloc[order]],
                    }
        numeric[str(col)] = info
    facts["numeric_columns"] = numeric

    # --- which numbers move together ---
    if len(numeric_cols) >= 2 and rows >= 3:
        corr = df[numeric_cols].corr()
        pairs = []
        for i, a in enumerate(numeric_cols):
            for b in numeric_cols[i + 1:]:
                r = corr.loc[a, b]
                if np.isfinite(r):
                    pairs.append((str(a), str(b), float(r)))
        pairs.sort(key=lambda p: abs(p[2]), reverse=True)
        facts["strongest_correlations"] = [
            {"columns": [a, b], "r": round(r, 3)} for a, b, r in pairs[:5]
        ]

    # --- categories: what is most common ---
    categories = {}
    for col in df.columns:
        if DataCleaning._kind(df[col]) != "text":
            continue
        s = df[col].dropna()
        distinct = int(s.nunique())
        if s.empty or distinct > MAX_CATEGORIES or (distinct == len(s) and len(s) > 3):
            continue  # empty, too many values, or every value unique (names, IDs, free text)
        shares = s.astype(str).value_counts(normalize=True).head(3)
        categories[str(col)] = {
            "distinct_values": distinct,
            "most_common": [[v, round(100 * share, 1)] for v, share in shares.items()],  # [value, % of rows]
        }
    facts["text_columns"] = categories

    return facts