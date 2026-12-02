// Small, dependency-free helpers for working with rows (arrays of plain objects).

export const isBlank = (v) => v === null || v === undefined || v === ''

export function columnsOf(rows) {
  const seen = new Set()
  const cols = []
  for (const row of rows.slice(0, 50)) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key)
        cols.push(key)
      }
    }
  }
  return cols
}

/** 'number' if every non-blank value in the column is a number, otherwise 'text'. */
export function columnKind(rows, col) {
  let seen = 0
  for (let i = 0; i < rows.length && i < 3000; i++) {
    const v = rows[i][col]
    if (isBlank(v)) continue
    if (typeof v !== 'number' || !Number.isFinite(v)) return 'text'
    seen++
  }
  return seen > 0 ? 'number' : 'text'
}

export function countBlanks(rows, cols) {
  const byColumn = {}
  let total = 0
  for (const col of cols) byColumn[col] = 0
  for (const row of rows) {
    for (const col of cols) {
      if (isBlank(row[col])) {
        byColumn[col]++
        total++
      }
    }
  }
  return { total, byColumn }
}

export const isIdColumn = (name) => /(^|[_\s])id($|[_\s])/i.test(String(name))

export function formatNumber(n, digits = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return ''
  return new Intl.NumberFormat('en', { maximumFractionDigits: digits }).format(n)
}

export function formatCell(v) {
  if (isBlank(v)) return ''
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toFixed(4))
  return String(v)
}

// ---------- files ----------

function csvEscape(value) {
  if (isBlank(value)) return ''
  const s = String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows, cols) {
  const lines = [cols.map(csvEscape).join(',')]
  for (const row of rows) lines.push(cols.map((c) => csvEscape(row[c])).join(','))
  return lines.join('\r\n')
}

export function downloadText(filename, text, mime = 'text/csv') {
  // The BOM makes Excel read accents and other non-English letters correctly
  const blob = new Blob(['\uFEFF', text], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const fileStem = (name) => (name || 'data').replace(/\.[^.]+$/, '') || 'data'

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// ---------- statistics for the Explore view ----------

export function numericValues(rows, col) {
  const out = []
  for (const row of rows) {
    const v = row[col]
    if (typeof v === 'number' && Number.isFinite(v)) out.push(v)
  }
  return out
}

export function summarize(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const sum = sorted.reduce((a, b) => a + b, 0)
  const mid = Math.floor(sorted.length / 2)
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  return { min: sorted[0], max: sorted[sorted.length - 1], mean: sum / sorted.length, median, count: sorted.length }
}

export function histogram(values, maxBins = 14) {
  if (!values.length) return []
  const { min, max } = summarize(values)
  if (min === max) return [{ x0: min, x1: max, count: values.length }]
  const bins = Math.min(maxBins, Math.max(5, Math.ceil(Math.log2(values.length) + 1)))
  const width = (max - min) / bins
  const out = Array.from({ length: bins }, (_, i) => ({ x0: min + i * width, x1: min + (i + 1) * width, count: 0 }))
  for (const v of values) {
    const i = Math.min(bins - 1, Math.floor((v - min) / width))
    out[i].count++
  }
  return out
}

export function valueCounts(rows, col, top = 12) {
  const counts = new Map()
  let blanks = 0
  for (const row of rows) {
    const v = row[col]
    if (isBlank(v)) {
      blanks++
      continue
    }
    const key = String(v)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const shown = sorted.slice(0, top).map(([value, count]) => ({ value, count }))
  const other = sorted.slice(top).reduce((sum, [, c]) => sum + c, 0)
  return { shown, other, distinct: sorted.length, blanks }
}

function pearson(xs, ys) {
  const n = xs.length
  if (n < 3) return null
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    sxy += dx * dy
    sxx += dx * dx
    syy += dy * dy
  }
  if (sxx === 0 || syy === 0) return null
  return sxy / Math.sqrt(sxx * syy)
}

/** Pairwise correlations, using only the rows where both columns have a number. */
export function correlationMatrix(rows, cols) {
  return cols.map((a) =>
    cols.map((b) => {
      if (a === b) return 1
      const xs = []
      const ys = []
      for (const row of rows) {
        const x = row[a]
        const y = row[b]
        if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) {
          xs.push(x)
          ys.push(y)
        }
      }
      return pearson(xs, ys)
    }),
  )
}

function quartile(sorted, p) {
  if (!sorted.length) return null
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

export function outlierInfo(values) {
  if (values.length < 8) return { count: 0, lo: null, hi: null }
  const sorted = [...values].sort((a, b) => a - b)
  const q1 = quartile(sorted, 0.25)
  const q3 = quartile(sorted, 0.75)
  const iqr = q3 - q1
  if (iqr === 0) return { count: 0, lo: q1, hi: q3 }
  const lo = q1 - 1.5 * iqr
  const hi = q3 + 1.5 * iqr
  return { count: values.filter((v) => v < lo || v > hi).length, lo, hi }
}

export function profileColumns(rows) {
  const cols = columnsOf(rows)
  return cols.map((col) => {
    const kind = columnKind(rows, col)
    let blanks = 0
    const distinct = new Set()
    const nums = []
    for (const row of rows) {
      const v = row[col]
      if (isBlank(v)) blanks++
      else {
        distinct.add(String(v))
        if (typeof v === 'number' && Number.isFinite(v)) nums.push(v)
      }
    }
    return {
      col,
      kind,
      blanks,
      distinct: distinct.size,
      completeness: rows.length ? (rows.length - blanks) / rows.length : 1,
      stats: kind === 'number' ? summarize(nums) : null,
      outliers: kind === 'number' ? outlierInfo(nums) : null,
    }
  })
}

export function qualityScore(raw, cleaned, log) {
  const cols = columnsOf(cleaned)
  const blanks = countBlanks(cleaned, cols).total
  const cells = Math.max(1, cleaned.length * Math.max(cols.length, 1))
  const completeness = 1 - blanks / cells
  const profiles = profileColumns(cleaned)
  let numeric = 0
  let out = 0
  for (const p of profiles) {
    if (p.stats) {
      numeric += p.stats.count
      out += p.outliers?.count ?? 0
    }
  }
  const outlierShare = numeric ? out / numeric : 0
  const dupPenalty = Math.min(10, Math.max(0, raw.length - cleaned.length) * 0.35)
  const score = Math.round(
    Math.max(18, Math.min(99, completeness * 76 + (1 - outlierShare) * 16 + Math.min(8, (log?.length ?? 0) * 0.35) - dupPenalty)),
  )
  return { score, completeness, blanks, profiles }
}

export function scatterPoints(rows, xCol, yCol, cap = 500) {
  const pts = []
  for (let i = 0; i < rows.length; i++) {
    const x = rows[i][xCol]
    const y = rows[i][yCol]
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) {
      pts.push({ x, y, i })
    }
  }
  if (pts.length <= cap) return pts
  const step = pts.length / cap
  return Array.from({ length: cap }, (_, i) => pts[Math.floor(i * step)])
}

export function linearFit(points) {
  const n = points.length
  if (n < 3) return null
  let sx = 0
  let sy = 0
  for (const p of points) {
    sx += p.x
    sy += p.y
  }
  const mx = sx / n
  const my = sy / n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (const p of points) {
    const dx = p.x - mx
    const dy = p.y - my
    sxy += dx * dy
    sxx += dx * dx
    syy += dy * dy
  }
  if (sxx === 0) return null
  const m = sxy / sxx
  const r = syy === 0 ? null : sxy / Math.sqrt(sxx * syy)
  return { m, b: my - m * mx, r }
}

export function cellChanges(raw, cleaned, cap = 400) {
  const cols = [...new Set([...columnsOf(raw), ...columnsOf(cleaned)])]
  const idCol = cols.find(isIdColumn)
  const changes = []
  const push = (item) => {
    if (changes.length < cap) changes.push(item)
  }

  if (idCol) {
    const map = new Map()
    cleaned.forEach((row, i) => {
      if (!isBlank(row[idCol])) map.set(String(row[idCol]), { row, i })
    })
    raw.forEach((oldRow, ri) => {
      const key = isBlank(oldRow[idCol]) ? null : String(oldRow[idCol])
      const hit = key ? map.get(key) : null
      if (!hit) {
        push({ kind: 'removed', row: ri + 1, column: '(row)', old: `id ${oldRow[idCol] ?? ri + 1}`, next: null })
        return
      }
      for (const c of cols) {
        if (String(oldRow[c] ?? '') !== String(hit.row[c] ?? '')) {
          push({ kind: 'edit', row: hit.i + 1, column: c, old: oldRow[c], next: hit.row[c] })
        }
      }
    })
  } else {
    const n = Math.min(raw.length, cleaned.length)
    for (let i = 0; i < n; i++) {
      for (const c of cols) {
        if (String(raw[i][c] ?? '') !== String(cleaned[i][c] ?? '')) {
          push({ kind: 'edit', row: i + 1, column: c, old: raw[i][c], next: cleaned[i][c] })
        }
      }
    }
  }
  return { rows: changes, capped: changes.length >= cap }
}

export function filterRows(rows, query) {
  const q = query.trim().toLowerCase()
  if (!q) return rows
  return rows.filter((row) => Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q)))
}

export function sortRows(rows, col, dir) {
  const sign = dir === 'desc' ? -1 : 1
  return [...rows].sort((a, b) => {
    const av = a[col]
    const bv = b[col]
    const aBlank = isBlank(av)
    const bBlank = isBlank(bv)
    if (aBlank && bBlank) return 0
    if (aBlank) return 1
    if (bBlank) return -1
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * sign
    return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * sign
  })
}

// ---------- turning a backend answer into what the UI needs ----------

export function normalizeResult(payload, sourceName) {
  return {
    sourceName,
    raw: payload.raw_data ?? [],
    cleaned: payload.cleaned_data ?? [],
    log: payload.change_log ?? [],
    notices: payload.notices ?? [], // plain-language messages; technical warnings are not shown
  }
}
