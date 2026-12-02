import { useMemo, useState } from 'react'
import ChangeLog, { STEP_TITLES } from './ChangeLog.jsx'
import CompareView from './CompareView.jsx'
import DataTable from './DataTable.jsx'
import { Button, Note, Tabs } from './ui.jsx'
import { columnsOf, downloadText, fileStem, toCsv } from '../lib/data.js'

export default function ResultView({ result, onExplore }) {
  const [tab, setTab] = useState('changes')
  const { raw, cleaned, log, notices, sourceName } = result

  const tabs = [
    { id: 'changes', label: 'Changes', count: log.length },
    { id: 'diff', label: 'Before / after' },
    { id: 'cleaned', label: 'Cleaned data', count: cleaned.length },
    { id: 'raw', label: 'Raw data', count: raw.length },
  ]

  const stem = useMemo(() => fileStem(sourceName), [sourceName])

  const downloadCleaned = () => {
    const cols = columnsOf(cleaned)
    downloadText(`cleaned_${stem}.csv`, toCsv(cleaned, cols))
  }

  const downloadLog = () => {
    const rows = log.map((e) => ({
      type: e.source === 'ai' ? 'AI-assisted' : 'Standard',
      step: STEP_TITLES[e.step] ?? e.step,
      column: e.column,
      old_value: e.old ?? '',
      new_value: e.new ?? '',
      description: e.action,
      count: e.count ?? '',
      reason: e.reason ?? '',
    }))
    downloadText(`change_log_${stem}.csv`, toCsv(rows, Object.keys(rows[0] ?? { type: '' })))
  }

  return (
    <section aria-label="Results" className="pt-8">
      {notices.length > 0 && (
        <div className="mt-6 grid gap-3">
          {notices.map((text) => (
            <Note key={text} tone="warn" title="Heads up">
              {text}
            </Note>
          ))}
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Results</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="ink" icon="download" onClick={downloadCleaned}>
            Download cleaned CSV
          </Button>
          <Button variant="outline" icon="download" onClick={downloadLog} disabled={!log.length}>
            Download change log
          </Button>
          <Button variant="outline" icon="download" onClick={() => downloadText(`cleaned_${stem}.json`, JSON.stringify(cleaned, null, 2), 'application/json')}>
            Download JSON
          </Button>
          <Button variant="marker" icon="sparkles" onClick={onExplore}>
            Explore this data
          </Button>
        </div>
      </div>

      <div className="mt-5">
        <Tabs label="Result views" tabs={tabs} value={tab} onChange={setTab} idPrefix="result" />
        <div id="result-panel" role="tabpanel" aria-labelledby={`result-${tab}`}>
          {tab === 'changes' && <ChangeLog log={log} />}
          {tab === 'diff' && <CompareView raw={raw} cleaned={cleaned} />}
          {tab === 'cleaned' && <DataTable rows={cleaned} label="Cleaned data" />}
          {tab === 'raw' && <DataTable rows={raw} label="Raw data" />}
        </div>
      </div>
    </section>
  )
}
