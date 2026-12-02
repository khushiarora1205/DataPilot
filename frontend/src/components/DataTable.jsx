import { useEffect, useMemo, useState } from 'react'
import Icon from './Icon.jsx'
import { Button } from './ui.jsx'
import { columnKind, columnsOf, filterRows, formatCell, isBlank, sortRows } from '../lib/data.js'

const PAGE_SIZES = [25, 50, 100]

export default function DataTable({ rows, label }) {
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ col: null, dir: 'asc' })

  useEffect(() => setPage(0), [rows, query, pageSize, sort])

  const cols = useMemo(() => columnsOf(rows), [rows])
  const kinds = useMemo(() => Object.fromEntries(cols.map((c) => [c, columnKind(rows, c)])), [rows, cols])
  const filtered = useMemo(() => filterRows(rows, query), [rows, query])
  const ordered = useMemo(
    () => (sort.col ? sortRows(filtered, sort.col, sort.dir) : filtered),
    [filtered, sort],
  )

  if (!rows.length) return <p className="py-8 text-ink-soft">There are no rows to show.</p>

  const pages = Math.max(1, Math.ceil(ordered.length / pageSize))
  const start = page * pageSize
  const visible = ordered.slice(start, start + pageSize)

  const toggleSort = (col) => {
    setSort((s) => {
      if (s.col !== col) return { col, dir: 'asc' }
      if (s.dir === 'asc') return { col, dir: 'desc' }
      return { col: null, dir: 'asc' }
    })
  }

  return (
    <div className="py-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-w-[12rem] flex-1 items-center gap-2 rounded-lg border border-line-strong bg-sheet px-3 py-1.5 text-sm">
          <Icon name="search" className="h-4 w-4 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search this table"
            className="w-full bg-transparent outline-none placeholder:text-muted"
            aria-label={`Search ${label}`}
          />
        </label>
        <p className="text-sm text-ink-soft">
          {ordered.length === rows.length
            ? `${rows.length} rows`
            : `${ordered.length} of ${rows.length} rows match`}
        </p>
      </div>

      {ordered.length === 0 ? (
        <p className="py-8 text-ink-soft">No rows match that search.</p>
      ) : (
        <>
          <div className="max-h-[34rem] overflow-auto rounded-xl border border-line bg-sheet">
            <table className="w-full border-collapse text-[15px]" aria-label={label}>
              <thead>
                <tr>
                  <th scope="col" className="sticky top-0 z-10 border-b border-line-strong bg-paper px-3 py-2 text-right text-sm font-medium text-muted">
                    <span className="sr-only">Row</span>
                  </th>
                  {cols.map((c) => (
                    <th
                      key={c}
                      scope="col"
                      aria-sort={sort.col === c ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`sticky top-0 z-10 whitespace-nowrap border-b border-line-strong bg-paper px-1 py-1 text-sm font-semibold ${
                        kinds[c] === 'number' ? 'text-right' : 'text-left'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(c)}
                        className="inline-flex w-full items-center gap-1 rounded-md px-2 py-1 hover:bg-ink/5"
                      >
                        <span className="truncate">{c}</span>
                        <span className="text-xs font-medium text-muted">{kinds[c] === 'number' ? '#' : 'Aa'}</span>
                        {sort.col === c && <span className="text-marker">{sort.dir === 'asc' ? '↑' : '↓'}</span>}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row, i) => (
                  <tr key={start + i} className="border-b border-line last:border-b-0 hover:bg-marker-soft/40">
                    <td className="px-3 py-1.5 text-right text-sm text-muted">{start + i + 1}</td>
                    {cols.map((c) => {
                      const v = row[c]
                      return (
                        <td
                          key={c}
                          title={isBlank(v) ? 'Blank' : String(v)}
                          className={`max-w-[18rem] truncate px-3 py-1.5 ${kinds[c] === 'number' ? 'text-right' : 'text-left'}`}
                        >
                          {isBlank(v) ? <span className="italic text-muted">blank</span> : formatCell(v)}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-soft">
            <p>
              Rows {start + 1} to {Math.min(start + pageSize, ordered.length)} of {ordered.length}
            </p>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2">
                Rows per page
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-lg border border-line-strong bg-sheet px-2 py-1 text-ink"
                >
                  {PAGE_SIZES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page === 0} aria-label="Previous page">
                <Icon name="chevronLeft" />
              </Button>
              <span>
                Page {page + 1} of {pages}
              </span>
              <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= pages - 1} aria-label="Next page">
                <Icon name="chevronRight" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
