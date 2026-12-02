import { useState } from 'react'
import Icon from './Icon.jsx'
import { Button, Segmented, Spinner } from './ui.jsx'
import { formatBytes } from '../lib/data.js'
import { makeSampleFile } from '../lib/sample.js'

const inputClass =
  'w-full rounded-lg border border-line-strong bg-sheet px-3 py-2 text-[15px] placeholder:text-muted hover:border-ink focus:border-marker'

const sources = [
  { value: 'file', label: 'File', icon: 'file' },
  { value: 'db', label: 'Database', icon: 'database' },
  { value: 'api', label: 'API', icon: 'globe' },
]

function Label({ htmlFor, children }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold">
      {children}
    </label>
  )
}

export default function SourceForm({ onRun, onCancel, running, hidden }) {
  const [kind, setKind] = useState('file')
  const [file, setFile] = useState(null)
  const [fileError, setFileError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [dbUrl, setDbUrl] = useState('')
  const [showDbUrl, setShowDbUrl] = useState(false)
  const [query, setQuery] = useState('SELECT * FROM my_table;')
  const [apiUrl, setApiUrl] = useState('')

  const acceptFile = (f) => {
    if (!f) return
    if (!/\.(csv|xlsx)$/i.test(f.name)) {
      setFile(null)
      setFileError('That file type is not supported. Use a .csv or .xlsx file.')
      return
    }
    setFileError('')
    setFile(f)
  }

  const canRun =
    (kind === 'file' && !!file) ||
    (kind === 'db' && dbUrl.trim() !== '' && query.trim() !== '') ||
    (kind === 'api' && /^https?:\/\/\S+/i.test(apiUrl.trim()))

  const submit = (e) => {
    e.preventDefault()
    if (!canRun || running) return
    onRun({ kind, file, dbUrl: dbUrl.trim(), query: query.trim(), apiUrl: apiUrl.trim() })
  }

  return (
    <form
      onSubmit={submit}
      aria-label="Choose your data"
      className={`overflow-hidden rounded-xl border border-line bg-sheet shadow-sm ${hidden ? 'hidden' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper/60 px-4 py-3">
        <Segmented label="Where is your data?" options={sources} value={kind} onChange={setKind} />
        {kind === 'file' && !file && (
          <Button variant="quiet" size="sm" onClick={() => acceptFile(makeSampleFile())}>
            Try sample data
          </Button>
        )}
      </div>

      <div className="p-4">
        {kind === 'file' && (
          <div>
            {file ? (
              <div className="flex items-center gap-4 rounded-xl border border-line bg-paper px-4 py-3">
                <Icon name="file" className="h-6 w-6 shrink-0 text-ink-soft" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{file.name}</p>
                  <p className="text-sm text-ink-soft">{formatBytes(file.size)}</p>
                </div>
                <Button variant="quiet" size="sm" icon="x" onClick={() => setFile(null)} aria-label={`Remove ${file.name}`}>
                  Remove
                </Button>
              </div>
            ) : (
              <label
                htmlFor="file-input"
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  acceptFile(e.dataTransfer.files?.[0])
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-12 text-center transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-marker ${
                  dragging ? 'border-marker bg-marker-soft/70' : 'border-line-strong hover:border-marker hover:bg-paper'
                }`}
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-marker-soft text-marker">
                  <Icon name="upload" className="h-5 w-5" />
                </span>
                <span className="font-semibold">Drop a CSV or Excel file here</span>
                <span className="text-sm text-ink-soft">or click to choose one from your computer</span>
                <input
                  id="file-input"
                  type="file"
                  accept=".csv,.xlsx"
                  className="sr-only"
                  onChange={(e) => {
                    acceptFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            )}
            {fileError && (
              <p role="alert" className="mt-2 text-sm font-semibold text-proof">
                {fileError}
              </p>
            )}
          </div>
        )}

        {kind === 'db' && (
          <div className="grid gap-4">
            <div>
              <Label htmlFor="db-url">Connection URL</Label>
              <div className="flex gap-2">
                <input
                  id="db-url"
                  type={showDbUrl ? 'text' : 'password'}
                  value={dbUrl}
                  onChange={(e) => setDbUrl(e.target.value)}
                  placeholder="postgresql://user:password@localhost:5432/mydb"
                  autoComplete="off"
                  spellCheck={false}
                  className={inputClass}
                />
                <Button variant="outline" onClick={() => setShowDbUrl((v) => !v)} aria-pressed={showDbUrl}>
                  {showDbUrl ? 'Hide' : 'Show'}
                </Button>
              </div>
            </div>
            <div>
              <Label htmlFor="db-query">SQL query</Label>
              <textarea
                id="db-query"
                rows={3}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                spellCheck={false}
                className={`${inputClass} resize-y font-mono text-sm`}
              />
            </div>
            <p className="flex items-start gap-2 text-sm text-ink-soft">
              <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0" />
              Use a read-only database user. Your connection details are not stored.
            </p>
          </div>
        )}

        {kind === 'api' && (
          <div className="grid gap-3">
            <div>
              <Label htmlFor="api-url">API address</Label>
              <input
                id="api-url"
                type="url"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="https://api.example.com/products"
                spellCheck={false}
                className={inputClass}
              />
            </div>
            <p className="text-sm text-ink-soft">
              The API should return JSON: either a list of records, or an object that contains one.
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
        <Button type="submit" variant="marker" size="lg" disabled={!canRun || running}>
          {running ? (
            <>
              <Spinner /> Cleaning
            </>
          ) : kind === 'file' ? (
            'Run cleaning'
          ) : (
            'Fetch and clean'
          )}
        </Button>
        {running && (
          <Button variant="outline" size="lg" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
