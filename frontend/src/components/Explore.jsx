import { useMemo, useState } from 'react'
import Markdown from './Markdown.jsx'
import { Button, Note, Spinner } from './ui.jsx'
import {
  columnKind,
  columnsOf,
  correlationMatrix,
  countBlanks,
  formatNumber,
  histogram,
  isIdColumn,
  linearFit,
  numericValues,
  outlierInfo,
  profileColumns,
  scatterPoints,
  summarize,
  valueCounts,
} from '../lib/data.js'

// ---------- layout helper: a left column that says what the chart is, a right column with the chart ----------
function Section({ title, help, children }) {
  return (
    <section className="grid gap-6 border-t border-line py-10 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-10">
      <div>
        <h2 className="text-2xl font-bold">{title}</h2>
        {help && <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{help}</p>}
      </div>
      <div className="min-w-0 rounded-xl border border-line bg-sheet p-5 shadow-sm">{children}</div>
    </section>
  )
}

// ---------- blanks, before and after ----------
function BlankBars({ raw, cleaned, cols }) {
  const before = useMemo(() => countBlanks(raw, cols).byColumn, [raw, cols])
  const after = useMemo(() => countBlanks(cleaned, cols).byColumn, [cleaned, cols])
  const rows = cols.filter((c) => before[c] > 0 || after[c] > 0)
  const max = Math.max(1, ...rows.map((c) => Math.max(before[c], after[c])))

  if (!rows.length) return <p className="text-ink-soft">There were no blank values in this data.</p>

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-soft">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-5 rounded-sm border border-proof bg-proof/25" /> Before cleaning
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-5 rounded-sm bg-ink" /> After cleaning
        </span>
      </div>
      <ul className="grid gap-5">
        {rows.map((c) => (
          <li key={c} className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 text-[15px]">
            <span className="truncate font-semibold" title={c}>{c}</span>
            <div className="grid gap-1.5">
              {/* Each row keeps a visible track, so a column that's now fully clean (0 blanks
                  left) still shows an empty track next to the "0" instead of just disappearing. */}
              {[
                ['before', before[c], 'border border-proof bg-proof/25'],
                ['after', after[c], 'bg-ink'],
              ].map(([key, n, style]) => (
                <div key={key} className="flex items-center gap-3">
                  <div className="h-2.5 flex-1 rounded-full bg-ink/[0.07]">
                    <div
                      className={`bar-fill h-2.5 rounded-full ${style}`}
                      style={{ width: `${Math.max(n ? 3 : 0, (n / max) * 100)}%` }}
                    />
                  </div>
                  <span
                    className={`w-6 shrink-0 text-right text-sm tabular-nums ${
                      key === 'after' && n === 0 ? 'font-semibold text-pen-rule' : 'text-ink-soft'
                    }`}
                  >
                    <span className="sr-only">{key}: </span>
                    {n}
                  </span>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------- correlation heatmap ----------
const NEG = [180, 35, 24]
const POS = [15, 118, 110]
const MID = [255, 255, 255]

function heatColor(r) {
  if (r === null) return { bg: 'transparent', fg: 'var(--color-muted)' }
  const t = Math.min(1, Math.abs(r))
  const end = r < 0 ? NEG : POS
  const mix = MID.map((m, i) => Math.round(m + (end[i] - m) * t))
  return { bg: `rgb(${mix.join(',')})`, fg: t > 0.55 ? '#fff' : '#0f1f33' }
}

function Heatmap({ rows, cols }) {
  const shown = cols.slice(0, 10)
  const matrix = useMemo(() => correlationMatrix(rows, shown), [rows, shown.join('|')])

  if (shown.length < 2) {
    return <p className="text-ink-soft">At least two numeric columns are needed to compare how numbers move together.</p>
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <div
          className="grid min-w-max gap-px rounded-lg border border-line bg-line"
          style={{ gridTemplateColumns: `minmax(6rem,auto) repeat(${shown.length}, minmax(3.75rem, 1fr))` }}
        >
          <div className="bg-paper" />
          {shown.map((c) => (
            <div key={c} title={c} className="truncate bg-paper px-2 py-2 text-center text-sm font-semibold">
              {c}
            </div>
          ))}
          {shown.map((rowName, i) => (
            <div key={rowName} className="contents">
              <div title={rowName} className="truncate bg-paper px-3 py-3 text-sm font-semibold">
                {rowName}
              </div>
              {shown.map((colName, j) => {
                const r = matrix[i][j]
                const { bg, fg } = heatColor(r)
                return (
                  <div
                    key={colName}
                    title={`${rowName} and ${colName}: ${r === null ? 'not enough data' : r.toFixed(2)}`}
                    className="flex items-center justify-center px-1 py-3 text-sm font-semibold"
                    style={{ background: bg, color: fg }}
                  >
                    {r === null ? 'n/a' : r.toFixed(2)}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3 text-sm text-ink-soft">
        <span>Move in opposite directions</span>
        <div
          className="h-2.5 w-40 rounded-full border border-line-strong"
          style={{ background: `linear-gradient(to right, rgb(${NEG}), rgb(${MID}), rgb(${POS}))` }}
        />
        <span>Move together</span>
      </div>
      <p className="mt-3 max-w-prose text-sm text-ink-soft">
        Calculated on the cleaned data. Blanks filled with an average pull correlations toward zero, so use this as a
        guide, not a verdict.
        {cols.length > shown.length && ` Showing the first ${shown.length} of ${cols.length} numeric columns.`}
      </p>
    </div>
  )
}

// ---------- distribution ----------
function ColumnHealth({ rows }) {
  const profiles = useMemo(() => profileColumns(rows), [rows])
  if (!profiles.length) return <p className="text-ink-soft">No columns to profile.</p>
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {profiles.map((p) => (
        <li key={p.col} className="rounded-lg border border-line bg-paper/70 p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate font-semibold" title={p.col}>{p.col}</p>
            <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-muted">
              {p.kind === 'number' ? 'Numeric' : 'Text'}
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
            <div className="h-1.5 rounded-full bg-marker" style={{ width: `${Math.round(p.completeness * 100)}%` }} />
          </div>
          <p className="mt-2 text-sm text-ink-soft">
            {Math.round(p.completeness * 100)}% filled · {p.distinct} distinct
            {p.outliers?.count ? ` · ${p.outliers.count} outlier${p.outliers.count === 1 ? '' : 's'}` : ''}
          </p>
        </li>
      ))}
    </ul>
  )
}

// How the trend line's strength is described, kept in one place so this wording can never again
// disagree with another part of the page (e.g. the AI-written summary) about the same number.
// Convention: weak < 0.3, moderate 0.3-0.7, strong > 0.7 (by absolute value).
function describeStrength(r) {
  const abs = Math.abs(r)
  const direction = r < 0 ? 'move in opposite directions' : 'move together'
  if (abs > 0.7) return `These two ${direction} strongly.`
  if (abs > 0.3) return `These two ${direction}, moderately.`
  return 'The relationship is weak.'
}

function Scatter({ rows, cols }) {
  const [xCol, setXCol] = useState(cols[0])
  const [yCol, setYCol] = useState(cols[1] ?? cols[0])
  const x = cols.includes(xCol) ? xCol : cols[0]
  const y = cols.includes(yCol) ? yCol : cols[1] ?? cols[0]
  const points = useMemo(() => scatterPoints(rows, x, y), [rows, x, y])
  const fit = useMemo(() => linearFit(points), [points])

  if (cols.length < 2) {
    return <p className="text-ink-soft">Two numeric columns are needed to plot a relationship.</p>
  }
  if (points.length < 3) {
    return <p className="text-ink-soft">Not enough paired numbers in the selected columns.</p>
  }

  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const W = 640
  const H = 280
  // The left margin has to fit the widest Y-axis label (e.g. "900,000"), or the label gets clipped
  // by the SVG's own edge. 64px, with the text ending 10px short of it, comfortably fits 7 digits.
  const m = { t: 16, r: 16, b: 36, l: 64 }
  const dx = maxX - minX || 1
  const dy = maxY - minY || 1
  const px = (v) => m.l + ((v - minX) / dx) * (W - m.l - m.r)
  const py = (v) => m.t + (1 - (v - minY) / dy) * (H - m.t - m.b)
  const axis = { fill: 'var(--color-ink-soft)', fontSize: 12 }

  return (
    <div>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm font-semibold">
          X
          <select value={x} onChange={(e) => setXCol(e.target.value)} className="rounded-lg border border-line-strong bg-sheet px-3 py-1.5 font-normal">
            {cols.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Y
          <select value={y} onChange={(e) => setYCol(e.target.value)} className="rounded-lg border border-line-strong bg-sheet px-3 py-1.5 font-normal">
            {cols.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-auto w-full" role="img" aria-label={`Scatter plot of ${x} against ${y}`}>
        {[0, 0.5, 1].map((t) => {
          const yv = minY + dy * (1 - t)
          const ypos = m.t + t * (H - m.t - m.b)
          return (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={ypos} y2={ypos} stroke="var(--color-line)" />
              <text x={m.l - 10} y={ypos + 4} textAnchor="end" style={axis}>{formatNumber(yv)}</text>
            </g>
          )
        })}
        {fit && (
          <line
            x1={px(minX)}
            y1={py(fit.m * minX + fit.b)}
            x2={px(maxX)}
            y2={py(fit.m * maxX + fit.b)}
            stroke="var(--color-pen-ai)"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
        )}
        {points.map((p) => (
          <circle key={p.i} cx={px(p.x)} cy={py(p.y)} r="3.5" fill="var(--color-marker)" fillOpacity="0.75">
            <title>{`${x}: ${formatNumber(p.x)} · ${y}: ${formatNumber(p.y)}`}</title>
          </circle>
        ))}
        {/* Real X-axis value ticks (min/max), matching how the Y-axis and the Histogram below both
            label their scales. This used to print the column's NAME here instead of a number,
            which could land right on top of the lowest point and told you nothing about the scale. */}
        <text x={m.l} y={H - 10} style={axis}>{formatNumber(minX)}</text>
        <text x={W - m.r} y={H - 10} textAnchor="end" style={axis}>{formatNumber(maxX)}</text>
      </svg>
      {fit?.r != null && (
        <p className="mt-2 text-sm text-ink-soft">
          Trend line r = {fit.r.toFixed(2)}. {describeStrength(fit.r)}
        </p>
      )}
    </div>
  )
}

function Histogram({ bins }) {
  const W = 640
  const H = 230
  const m = { t: 12, r: 8, b: 34, l: 40 }
  const max = Math.max(...bins.map((b) => b.count))
  const bw = (W - m.l - m.r) / bins.length
  const y = (n) => m.t + (H - m.t - m.b) * (1 - n / max)
  const axis = { fill: 'var(--color-ink-soft)', fontSize: 12 }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Histogram of the selected column" className="h-auto w-full">
      {[0, max / 2, max].map((tick) => (
        <g key={tick}>
          <line x1={m.l} x2={W - m.r} y1={y(tick)} y2={y(tick)} stroke="var(--color-line)" />
          <text x={m.l - 8} y={y(tick) + 4} textAnchor="end" style={axis}>{formatNumber(tick, 0)}</text>
        </g>
      ))}
      {bins.map((b, i) => (
        <rect
          key={i}
          x={m.l + i * bw + 1}
          y={y(b.count)}
          width={Math.max(1, bw - 2)}
          height={H - m.b - y(b.count)}
          rx="2"
          style={{ fill: 'var(--color-ink)' }}
        >
          <title>{`${formatNumber(b.x0)} to ${formatNumber(b.x1)}: ${b.count} rows`}</title>
        </rect>
      ))}
      <text x={m.l} y={H - 10} style={axis}>{formatNumber(bins[0].x0)}</text>
      <text x={W - m.r} y={H - 10} textAnchor="end" style={axis}>{formatNumber(bins[bins.length - 1].x1)}</text>
    </svg>
  )
}

function Distribution({ rows, cols }) {
  const firstReal = cols.find((c) => !isIdColumn(c)) ?? cols[0]
  const [col, setCol] = useState(firstReal)
  const selected = cols.includes(col) ? col : firstReal
  const kind = useMemo(() => columnKind(rows, selected), [rows, selected])

  const numeric = useMemo(() => (kind === 'number' ? numericValues(rows, selected) : []), [rows, selected, kind])
  const stats = useMemo(() => summarize(numeric), [numeric])
  const bins = useMemo(() => histogram(numeric), [numeric])
  const counts = useMemo(() => (kind === 'text' ? valueCounts(rows, selected) : null), [rows, selected, kind])

  return (
    <div>
      <label className="flex flex-wrap items-center gap-3 text-[15px] font-semibold">
        Column
        <select
          value={selected}
          onChange={(e) => setCol(e.target.value)}
          className="rounded-lg border border-line-strong bg-sheet px-3 py-1.5 font-normal hover:border-ink"
        >
          {cols.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>

      <div className="mt-5">
        {kind === 'number' && stats && (
          <>
            <Histogram bins={bins} />
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[['Lowest', stats.min], ['Median', stats.median], ['Average', stats.mean], ['Highest', stats.max]].map(([label, v]) => (
                <div key={label}>
                  <dt className="text-sm text-ink-soft">{label}</dt>
                  <dd className="font-display text-2xl font-bold">{formatNumber(v)}</dd>
                </div>
              ))}
            </dl>
            {(() => {
              const extra = outlierInfo(numeric)
              if (!extra.count) return null
              return (
                <p className="mt-3 text-sm text-ink-soft">
                  {extra.count} value{extra.count === 1 ? '' : 's'} sit outside the typical range ({formatNumber(extra.lo)} to {formatNumber(extra.hi)}).
                </p>
              )
            })()}
          </>
        )}

        {kind === 'number' && !stats && <p className="text-ink-soft">This column has no numbers to chart.</p>}

        {kind === 'text' && counts && (
          <>
            {counts.shown.length === 0 ? (
              <p className="text-ink-soft">This column has no values to chart.</p>
            ) : (
              <ul className="grid gap-2">
                {counts.shown.map(({ value, count }) => {
                  const top = counts.shown[0].count
                  return (
                    <li key={value} className="grid grid-cols-[minmax(6rem,11rem)_minmax(0,1fr)_3rem] items-center gap-3 text-[15px]">
                      <span className="truncate" title={value}>{value}</span>
                      <div className="h-3 rounded-sm bg-ink/10">
                        <div className="h-3 rounded-sm bg-ink" style={{ width: `${(count / top) * 100}%` }} />
                      </div>
                      <span className="text-right text-sm text-ink-soft">{count}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="mt-3 text-sm text-ink-soft">
              {counts.distinct} different values
              {counts.other > 0 && `, ${counts.other} rows have values not shown`}
              {counts.blanks > 0 && `, ${counts.blanks} blank`}.
            </p>
          </>
        )}
      </div>
    </div>
  )
}

// ---------- written summary ----------
function Insights({ insights, onExplain, onCancel }) {
  const loading = insights.status === 'loading'
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(insights.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard may be blocked */
    }
  }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ink" icon={loading ? undefined : 'sparkles'} onClick={onExplain} disabled={loading}>
          {loading ? (<><Spinner /> Writing the summary</>) : insights.text ? 'Write it again' : 'Write a summary'}
        </Button>
        {loading && <Button variant="outline" onClick={onCancel}>Cancel</Button>}
        {insights.text && (
          <Button variant="quiet" icon="copy" onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        )}
      </div>

      {insights.status === 'error' && (
        <div className="mt-4">
          <Note tone="error" role="alert" title="The summary couldn't be written" details={insights.error?.details}>
            {insights.error?.message}
          </Note>
        </div>
      )}

      {insights.text && (
        <div className="mt-6 max-w-prose rounded-xl border border-line bg-paper/80 p-5">
          <Markdown text={insights.text} />
        </div>
      )}
    </div>
  )
}

// ---------- the page ----------
export default function Explore({ result, insights, onExplain, onCancelExplain, onGoClean }) {
  const cleaned = result?.cleaned ?? []
  const raw = result?.raw ?? []
  const cols = useMemo(() => columnsOf(cleaned), [cleaned])
  const rawCols = useMemo(() => columnsOf(raw), [raw])
  const numericCols = useMemo(
    () => cols.filter((c) => !isIdColumn(c) && columnKind(cleaned, c) === 'number'),
    [cleaned, cols],
  )

  if (!result || !cleaned.length) {
    return (
      <div className="pb-8 pt-16">
        <h1 className="max-w-2xl text-4xl font-bold md:text-5xl">No dataset to explore yet</h1>
        <p className="mt-4 max-w-prose text-lg text-ink-soft">
          Charts and written insights are built from a cleaned dataset. Ingest a file, query, or API first, then return
          here.
        </p>
        <div className="mt-6">
          <Button variant="marker" size="lg" onClick={onGoClean}>Go to workspace</Button>
        </div>
      </div>
    )
  }

  const blanksNow = countBlanks(cleaned, cols).total

  return (
    <div>
      <div className="pb-8 pt-12">
        <p className="mb-2 text-sm font-semibold uppercase tracking-[0.12em] text-marker">Exploratory analysis</p>
        <h1 className="max-w-3xl break-words text-4xl font-bold md:text-5xl">{result.sourceName}</h1>
        <p className="mt-3 text-lg text-ink-soft">
          {cleaned.length} rows and {cols.length} columns, with {blanksNow} blank {blanksNow === 1 ? 'value' : 'values'} left.
        </p>
      </div>

      <Section title="Column health" help="How complete each field is after cleaning, plus a quick read on variety and outliers.">
        <ColumnHealth rows={cleaned} />
      </Section>

      <Section title="Blank values" help="How many cells were empty in each column, before and after cleaning.">
        <BlankBars raw={raw} cleaned={cleaned} cols={rawCols.length ? rawCols : cols} />
      </Section>

      <Section title="How numbers move together" help="Correlation between each pair of numeric columns. ID columns are left out.">
        <Heatmap rows={cleaned} cols={numericCols} />
      </Section>

      <Section title="Relationship" help="Pick two numeric columns to see how they sit against each other.">
        <Scatter rows={cleaned} cols={numericCols} />
      </Section>

      <Section title="Spread of values" help="Pick a column to see how its values are distributed.">
        <Distribution rows={cleaned} cols={cols} />
      </Section>

      <Section title="In plain words" help="A short summary of what stands out in your data.">
        <Insights insights={insights} onExplain={onExplain} onCancel={onCancelExplain} />
      </Section>
    </div>
  )
}
