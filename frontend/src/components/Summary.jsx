import { columnsOf, countBlanks, formatNumber, qualityScore } from '../lib/data.js'

function Figure({ label, before, after, note }) {
  const changed = before !== undefined && before !== after
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-3 font-display">
        {changed && <span className="redline text-2xl font-semibold">{formatNumber(before, 0)}</span>}
        <span className={`text-4xl font-bold leading-none ${changed ? 'marked' : ''}`}>{formatNumber(after, 0)}</span>
      </dd>
      {note && <p className="mt-1.5 text-sm text-ink-soft">{note}</p>}
    </div>
  )
}

function Score({ value }) {
  const label = value >= 85 ? 'Strong' : value >= 70 ? 'Good' : 'Needs attention'
  return (
    <div className="flex items-center gap-4">
      <div className="ring-meter grid place-items-center" style={{ '--p': value }} aria-hidden="true">
        <div className="grid h-[4.25rem] w-[4.25rem] place-items-center rounded-full bg-sheet">
          <span className="font-display text-2xl font-bold leading-none">{value}</span>
        </div>
      </div>
      <div>
        <p className="text-sm text-ink-soft">Data health</p>
        <p className="font-display text-xl font-bold">{label}</p>
        <p className="mt-0.5 max-w-[12rem] text-sm text-ink-soft">Completeness after cleaning, with a light penalty for remaining outliers.</p>
      </div>
    </div>
  )
}

// Old numbers are struck through and new ones highlighted, the same marks used in the change log.
export default function Summary({ result }) {
  const { raw, cleaned, log } = result
  const cols = columnsOf(cleaned.length ? cleaned : raw)
  const blanksBefore = countBlanks(raw, columnsOf(raw)).total
  const blanksAfter = countBlanks(cleaned, cols).total
  const byAi = log.filter((e) => e.source === 'ai').length
  const byRules = log.length - byAi
  const health = qualityScore(raw, cleaned, log)

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <dl className="grid grid-cols-2 gap-x-8 gap-y-6 rounded-xl border border-line bg-sheet px-6 py-6 shadow-sm md:grid-cols-4">
        <Figure label="Rows" before={raw.length} after={cleaned.length} note={raw.length === cleaned.length ? 'None removed' : 'Duplicates removed'} />
        <Figure label="Blank values" before={blanksBefore} after={blanksAfter} note={blanksAfter ? 'Some left blank on purpose' : 'All filled'} />
        <Figure label="Columns" after={cols.length} note="Same as the original" />
        <Figure label="Edits listed" after={log.length} note={`${byRules} standard, ${byAi} AI-assisted`} />
      </dl>
      <div className="rounded-xl border border-line bg-sheet px-5 py-5 shadow-sm">
        <Score value={health.score} />
      </div>
    </div>
  )
}
