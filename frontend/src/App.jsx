import { useCallback, useEffect, useRef, useState } from 'react'
import { cleanApi, cleanDatabase, cleanFile, explainData, explainError, getHealth } from './api.js'
import CommandPalette from './components/CommandPalette.jsx'
import Explore from './components/Explore.jsx'
import Header from './components/Header.jsx'
import Landing from './components/Landing.jsx'
import ResultView from './components/ResultView.jsx'
import Running from './components/Running.jsx'
import SourceForm from './components/SourceForm.jsx'
import Toasts from './components/Toasts.jsx'
import { Button, Note } from './components/ui.jsx'
import { normalizeResult } from './lib/data.js'
import { makeSampleFile } from './lib/sample.js'
import { loadResult, saveResult } from './lib/session.js'
import { applyTheme, readTheme } from './lib/theme.js'

const hostOf = (url) => {
  try {
    return new URL(url).hostname
  } catch {
    return 'API'
  }
}

export default function App() {
  const [view, setView] = useState('home')
  const [activeNav, setActiveNav] = useState('home')
  const [scrollTarget, setScrollTarget] = useState(null)
  const [offline, setOffline] = useState(false)
  const [run, setRun] = useState({ status: 'idle' }) // idle | running | error
  const [result, setResult] = useState(() => loadResult())
  const [sourceOpen, setSourceOpen] = useState(() => !loadResult())
  const [insights, setInsights] = useState({ status: 'idle', text: '', error: null })
  const [theme, setTheme] = useState(() => readTheme())
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [toasts, setToasts] = useState([])
  const runAbort = useRef(null)
  const insightAbort = useRef(null)
  const toastId = useRef(0)

  const pushToast = (message) => {
    const id = ++toastId.current
    setToasts((list) => [...list, { id, message }])
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4200)
  }

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark'
      applyTheme(next)
      return next
    })
  }, [])

  const checkHealth = useCallback(async () => {
    try {
      await getHealth()
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }, [])

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    saveResult(result)
  }, [result])

  useEffect(() => {
    checkHealth()
    const id = setInterval(checkHealth, 15000)
    return () => clearInterval(id)
  }, [checkHealth])

  useEffect(() => {
    const onKey = (e) => {
      const meta = e.metaKey || e.ctrlKey
      if (meta && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleRun = async (source) => {
    const controller = new AbortController()
    runAbort.current = controller
    setRun({ status: 'running', startedAt: Date.now() })
    try {
      let payload
      let name
      if (source.kind === 'file') {
        payload = await cleanFile(source.file, { signal: controller.signal })
        name = source.file.name
      } else if (source.kind === 'db') {
        payload = await cleanDatabase(source.dbUrl, source.query, { signal: controller.signal })
        name = 'Database query'
      } else {
        payload = await cleanApi(source.apiUrl, { signal: controller.signal })
        name = hostOf(source.apiUrl)
      }
      const next = normalizeResult(payload, name)
      setResult(next)
      setInsights({ status: 'idle', text: '', error: null })
      setRun({ status: 'idle' })
      setSourceOpen(false)
      setView('clean')
      setActiveNav('clean')
      pushToast(`Ready: ${next.log.length} ${next.log.length === 1 ? 'edit' : 'edits'} listed.`)
      checkHealth()
    } catch (err) {
      if (err.kind === 'cancelled') {
        setRun({ status: 'idle', notice: 'Cancelled.' })
      } else {
        setRun({
          status: 'error',
          error: explainError(err, 'Something went wrong while cleaning this data. Try again, or try a different file.'),
        })
        if (err.kind === 'network') checkHealth()
      }
    }
  }

  const handleExplain = async () => {
    if (!result) return
    const controller = new AbortController()
    insightAbort.current = controller
    setInsights((s) => ({ ...s, status: 'loading', error: null }))
    try {
      const data = await explainData(result.cleaned, { signal: controller.signal })
      setInsights({ status: 'done', text: data.insights, error: null })
    } catch (err) {
      if (err.kind === 'cancelled') setInsights((s) => ({ ...s, status: s.text ? 'done' : 'idle' }))
      else {
        setInsights((s) => ({
          ...s,
          status: 'error',
          error: explainError(err, 'Something went wrong while writing the summary. Try again in a minute.'),
        }))
      }
    }
  }

  const running = run.status === 'running'
  const showSource = !result || sourceOpen

  const handleNav = (id) => {
    if (id === 'clean' || id === 'explore') {
      setView(id)
      setActiveNav(id)
    } else {
      setView('home')
      setActiveNav(id)
      setScrollTarget(id === 'home' ? 'top' : id)
    }
  }

  const actions = [
      { id: 'home', label: 'Overview', hint: 'Landing', icon: 'sparkles', run: () => handleNav('home') },
      { id: 'how', label: 'Workflow', hint: 'How it works', icon: 'check', run: () => handleNav('how') },
      { id: 'clean', label: 'Open workspace', hint: 'Clean', icon: 'upload', run: () => handleNav('clean') },
      { id: 'explore', label: 'Explore dataset', hint: result ? result.sourceName : 'Needs data', icon: 'sparkles', disabled: !result, run: () => handleNav('explore') },
      { id: 'sample', label: 'Run sample dataset', hint: 'CSV', icon: 'file', disabled: running, run: () => handleRun({ kind: 'file', file: makeSampleFile() }) },
      { id: 'theme', label: theme === 'dark' ? 'Switch to light appearance' : 'Switch to dark appearance', icon: theme === 'dark' ? 'sun' : 'moon', run: toggleTheme },
      {
        id: 'clear',
        label: 'Clear current dataset',
        icon: 'x',
        disabled: !result,
        run: () => {
          setResult(null)
          setInsights({ status: 'idle', text: '', error: null })
          setSourceOpen(true)
          handleNav('clean')
        },
      },
    ]

  return (
    <div className="min-h-screen">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header
        active={activeNav}
        onNav={handleNav}
        offline={offline}
        onRecheck={checkHealth}
        theme={theme}
        onToggleTheme={toggleTheme}
        onCommand={() => setPaletteOpen(true)}
      />

      <main id="main" className="mx-auto max-w-6xl px-5 pb-24">
        <div className={view === 'home' ? '' : 'hidden'}>
          <Landing
            scrollTarget={scrollTarget}
            onScrollHandled={() => setScrollTarget(null)}
            onStart={() => {
              setView('clean')
              setActiveNav('clean')
            }}
          />
        </div>

        {/* The Clean view stays mounted (just hidden) so the chosen file and form fields survive a visit to Explore */}
        <div className={view === 'clean' ? '' : 'hidden'}>
          {!result && (
            <div className="pb-4 pt-10">
              <p className="mb-2 text-sm font-semibold uppercase tracking-[0.14em] text-marker">Workspace</p>
              <h1 className="text-3xl font-bold md:text-4xl">Ingest and clean</h1>
              <p className="mt-2 max-w-prose text-ink-soft">
                Choose a file, a database query, or an API. DataPilot prepares the dataset and lists every edit before
                you use the result.
              </p>
            </div>
          )}

          {result && !sourceOpen && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-10">
              <div className="min-w-0">
                <p className="text-sm font-semibold uppercase tracking-[0.12em] text-marker">Cleaned dataset</p>
                <h1 className="mt-1 break-words text-3xl font-bold md:text-4xl">{result.sourceName}</h1>
              </div>
              <Button variant="outline" onClick={() => setSourceOpen(true)}>
                Clean another source
              </Button>
            </div>
          )}

          <div className={showSource ? (result ? 'pt-8' : '') : 'hidden'}>
            <SourceForm
              onRun={handleRun}
              onCancel={() => runAbort.current?.abort()}
              running={running}
              hidden={!showSource}
            />
            {result && (
              <div className="mt-3">
                <Button variant="quiet" size="sm" onClick={() => setSourceOpen(false)}>
                  Back to results
                </Button>
              </div>
            )}
          </div>

          {run.notice && !running && (
            <div className="mt-6">
              <Note tone="info" title="Stopped">{run.notice}</Note>
            </div>
          )}

          {run.status === 'error' && (
            <div className="mt-6">
              <Note tone="error" role="alert" title="The data couldn't be cleaned" details={run.error.details}>
                {run.error.message}
              </Note>
            </div>
          )}

          {running && <Running startedAt={run.startedAt} onCancel={() => runAbort.current?.abort()} />}

          {!running && result && !sourceOpen && (
            <ResultView
              result={result}
              onExplore={() => {
                setView('explore')
                setActiveNav('explore')
              }}
            />
          )}
        </div>

        {view === 'explore' && (
          <Explore
            result={result}
            insights={insights}
            onExplain={handleExplain}
            onCancelExplain={() => insightAbort.current?.abort()}
            onGoClean={() => {
              setView('clean')
              setActiveNav('clean')
            }}
          />
        )}
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-6 text-sm text-muted">
          <span className="font-semibold text-ink-soft">DataPilot</span>
          <span>Automated data cleaning and exploratory analysis</span>
        </div>
      </footer>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={actions} />
      <Toasts items={toasts} onDismiss={(id) => setToasts((list) => list.filter((t) => t.id !== id))} />
    </div>
  )
}
