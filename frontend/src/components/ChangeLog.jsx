import { useMemo, useState } from 'react'
import { Pen, Segmented } from './ui.jsx'

const STEPS = [
  { id: 'tidy_text', title: 'Tidied text', unit: ['cell', 'cells'] },
  { id: 'fix_types', title: 'Converted text to numbers', unit: ['value', 'values'] },
  { id: 'remove_duplicates', title: 'Removed duplicates', unit: ['row', 'rows'] },
  { id: 'fix_values', title: 'Corrected spelling and formats', unit: ['cell', 'cells'] },
  { id: 'fill_blanks', title: 'Handled blanks', unit: ['blank', 'blanks'] },
  { id: 'standardize_dates', title: 'Standardized dates', unit: ['date', 'dates'] },
]

export const STEP_TITLES = Object.fromEntries(STEPS.map((s) => [s.id, s.title]))

function plural(n, [one, many]) {
  return `${n} ${n === 1 ? one : many}`
}

// The backend's own sentence is the fallback. For two steps it repeats the heading and the count, so say something new.
const PLAIN = {
  fix_types: 'Now stored as numbers',
  remove_duplicates: 'Identical rows, only the first copy was kept',
}

function Edit({ entry }) {
  const hasPair = entry.old !== undefined && entry.new !== undefined
  const fills = entry.step === 'fill_blanks' && entry.new !== undefined
  const plain = PLAIN[entry.step] ?? entry.action
  return (
    <>
      {/* The strike and highlight are visual only, so screen readers get the plain sentence instead */}
      <span className="sr-only">{entry.action}</span>
      <span aria-hidden="true">
        {hasPair ? (
          <>
            <span className="strike">{entry.old}</span> <span className="marked">{entry.new}</span>
          </>
        ) : fills ? (
          <>
            <span className="italic text-muted">blank</span> <span className="marked">{entry.new}</span>
          </>
        ) : (
          plain
        )}
      </span>
    </>
  )
}

export default function ChangeLog({ log }) {
  const [filter, setFilter] = useState('all')

  const counts = useMemo(() => {
    const ai = log.filter((e) => e.source === 'ai').length
    return { all: log.length, rule: log.length - ai, ai }
  }, [log])

  const groups = useMemo(() => {
    const visible = log.filter((e) => filter === 'all' || e.source === filter)
    const known = new Set(STEPS.map((s) => s.id))
    const ordered = STEPS.map((s) => ({ ...s, entries: visible.filter((e) => e.step === s.id) }))
    const other = visible.filter((e) => !known.has(e.step))
    if (other.length) ordered.push({ id: 'other', title: 'Other edits', unit: ['item', 'items'], entries: other })
    return ordered.filter((g) => g.entries.length)
  }, [log, filter])

  if (!log.length) {
    return (
      <p className="max-w-prose py-8 text-ink-soft">
        No edits were needed. Your data was already tidy.
      </p>
    )
  }

  return (
    <div className="py-6">
      <Segmented
        label="Show edits by"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All', count: counts.all },
          { value: 'rule', label: 'Standard', count: counts.rule },
          { value: 'ai', label: 'AI-assisted', count: counts.ai },
        ]}
      />

      {groups.length === 0 && <p className="mt-6 text-ink-soft">No edits from this source.</p>}

      <div className="mt-6 grid gap-8">
        {groups.map((group) => (
          <section key={group.id} aria-label={group.title}>
            <h3 className="text-xl font-bold">{group.title}</h3>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {group.entries.map((entry, i) => (
                <li
                  key={`${entry.column}-${i}`}
                  className="grid gap-x-4 gap-y-1 py-3 md:grid-cols-[8rem_9rem_minmax(0,1fr)_6rem]"
                >
                  <div>
                    <Pen source={entry.source} />
                  </div>
                  <div className="min-w-0 truncate font-semibold">
                    {entry.column === '(all columns)' ? <span className="font-normal italic text-ink-soft">whole table</span> : entry.column}
                  </div>
                  <div className="min-w-0">
                    <p className="break-words">
                      <Edit entry={entry} />
                    </p>
                    {entry.reason && <p className="mt-0.5 text-sm italic text-ink-soft">{entry.reason}</p>}
                  </div>
                  <div className="text-sm text-ink-soft md:text-right">
                    {entry.count !== undefined ? plural(entry.count, group.unit) : ''}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
