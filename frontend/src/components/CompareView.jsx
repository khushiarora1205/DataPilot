import { useMemo, useState } from 'react'
import { cellChanges, formatCell, isBlank } from '../lib/data.js'

export default function CompareView({ raw, cleaned }) {
  const [query, setQuery] = useState('')
  const { rows, capped } = useMemo(() => cellChanges(raw, cleaned), [raw, cleaned])
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        String(r.column).toLowerCase().includes(q) ||
        String(r.old ?? '').toLowerCase().includes(q) ||
        String(r.next ?? '').toLowerCase().includes(q),
    )
  }, [rows, query])

  if (!rows.length) {
    return <p className="py-8 text-ink-soft">No cell-level differences were found between the raw and cleaned tables.</p>
  }

  return (
    <div className="py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">
          {shown.length} {shown.length === 1 ? 'difference' : 'differences'}
          {capped && ' (showing the first 400)'}
        </p>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Filter
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Column or value"
            className="rounded-lg border border-line-strong bg-sheet px-3 py-1.5 font-normal"
          />
        </label>
      </div>
      <div className="max-h-[34rem] overflow-auto rounded-xl border border-line bg-sheet">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr>
              {['Row', 'Column', 'Before', 'After'].map((h) => (
                <th key={h} className="sticky top-0 bg-paper px-3 py-2 text-left text-sm font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={`${r.row}-${r.column}-${i}`} className="border-t border-line">
                <td className="px-3 py-2 text-sm text-muted">{r.row}</td>
                <td className="px-3 py-2 font-semibold">{r.column}</td>
                <td className="px-3 py-2">
                  {r.kind === 'removed' ? (
                    <span className="italic text-muted">removed</span>
                  ) : isBlank(r.old) ? (
                    <span className="italic text-muted">blank</span>
                  ) : (
                    <span className="strike">{formatCell(r.old)}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {r.next == null ? (
                    <span className="italic text-muted">—</span>
                  ) : isBlank(r.next) ? (
                    <span className="italic text-muted">blank</span>
                  ) : (
                    <span className="marked">{formatCell(r.next)}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
