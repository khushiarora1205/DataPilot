import { useEffect, useRef } from 'react'
import Icon from './Icon.jsx'
import { Button, Pen } from './ui.jsx'

const POINTERS = [
  {
    icon: 'upload',
    title: 'Ingest from common sources',
    text: 'Bring a CSV or Excel file, a database query, or a JSON API into one working dataset.',
  },
  {
    icon: 'alert',
    title: 'See data-quality issues clearly',
    text: 'Missing values, duplicates, inconsistent formats, and type problems are identified before you rely on the result.',
  },
  {
    icon: 'check',
    title: 'Clean with a full change log',
    text: 'Routine fixes run automatically. Contextual corrections are labelled as AI-assisted, and every edit is reviewable.',
  },
  {
    icon: 'sparkles',
    title: 'Explore and interpret the result',
    text: 'Charts, distributions, and a short written summary help you understand trends, relationships, and outliers.',
  },
]

const STEPS = [
  { title: 'Connect data', text: 'Upload a file, or point to a database or API.' },
  { title: 'Assess quality', text: 'The pipeline flags blanks, duplicates, and inconsistent values.' },
  { title: 'Clean and review', text: 'Standard rules and AI-assisted edits are applied, then listed.' },
  { title: 'Analyze and export', text: 'Explore the cleaned set, then download the file and change log.' },
]

const PROOF = [
  { source: 'ai', column: 'city', old: 'NYC', next: 'New York', count: '2 cells' },
  { source: 'ai', column: 'salary', old: '60k', next: '60000', count: '1 cell' },
  { source: 'rule', column: 'age', old: null, next: '33', count: '4 blanks' },
  { source: 'rule', column: 'whole table', old: null, next: null, text: 'Removed 1 duplicate row', count: '1 row' },
]

function Pointer({ icon, title, text }) {
  return (
    <div className="card-surface rounded-xl border border-line bg-sheet p-6">
      <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-marker-soft text-marker">
        <Icon name={icon} className="h-5 w-5" />
      </div>
      <h3 className="font-display text-lg font-bold">{title}</h3>
      <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{text}</p>
    </div>
  )
}

export default function Landing({ scrollTarget, onScrollHandled, onStart }) {
  const refs = { top: useRef(null), how: useRef(null) }

  useEffect(() => {
    if (scrollTarget && refs[scrollTarget]?.current) {
      refs[scrollTarget].current.scrollIntoView({ behavior: 'smooth', block: 'start' })
      onScrollHandled?.()
    }
  }, [scrollTarget])

  return (
    <div>
      <div ref={refs.top} className="relative overflow-hidden pb-12 pt-14 md:pt-20">
        <div className="glow" aria-hidden="true" />
        <div>
          <p className="mb-4 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-marker">
            <span className="live-dot h-2 w-2 rounded-full bg-marker" />
            Autonomous data preparation
          </p>
          <h1 className="max-w-3xl text-4xl font-bold md:text-[3.4rem] md:leading-[1.08]">
            Clean messy data. Understand what it means.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
            DataPilot is an AI-assisted workspace for data cleaning and exploratory analysis. It prepares real-world
            files, queries, and API responses, shows every change, and helps you interpret the result without switching
            tools.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="marker" size="lg" onClick={onStart}>
              Start with your data
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => refs.how.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              See the workflow
            </Button>
          </div>
          <p className="mt-5 text-sm text-muted">
            Press <kbd className="rounded border border-line bg-sheet px-1.5 py-0.5 font-semibold text-ink-soft">⌘K</kbd> to jump anywhere.
          </p>
        </div>
      </div>

      <section className="border-t border-line py-14">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold md:text-3xl">A single place to prepare and read your data</h2>
          <p className="mt-3 text-ink-soft">
            Built for the gap between a raw source and a trustworthy analysis: quality issues are found, cleaned, and
            explained in one pass.
          </p>
        </div>
        <div className="stagger mt-8 grid gap-4 sm:grid-cols-2">
          {POINTERS.map((p) => (
            <Pointer key={p.title} {...p} />
          ))}
        </div>
      </section>

      <section ref={refs.how} className="border-t border-line py-14">
        <h2 className="text-2xl font-bold md:text-3xl">How it works</h2>
        <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative">
              <span className="font-display text-sm font-bold tracking-[0.14em] text-marker">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-3 text-lg font-bold">{s.title}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t border-line py-14">
        <div className="grid gap-10 md:grid-cols-[16.5rem_minmax(0,1fr)]">
          <div>
            <h2 className="text-2xl font-bold">Every edit stays visible</h2>
            <p className="mt-3 leading-relaxed text-ink-soft">
              Previous values are struck through, replacements are highlighted, and the label shows whether the fix was
              a standard rule or AI-assisted.
            </p>
            <div className="mt-5 grid gap-2">
              <Pen source="rule" />
              <Pen source="ai" />
            </div>
          </div>

          <div className="ledger-lines card-surface min-w-0 self-start overflow-hidden rounded-xl border border-line bg-sheet" aria-label="Example edits">
            {PROOF.map((s) => (
              <div key={s.column + s.count} className="flex h-10 items-center gap-4 px-4 text-[15px]">
                <span className="w-32 shrink-0">
                  <Pen source={s.source} />
                </span>
                <span className="w-28 shrink-0 truncate font-semibold">{s.column}</span>
                <span className="min-w-0 flex-1 truncate">
                  {s.text ? (
                    s.text
                  ) : (
                    <>
                      {s.old ? <span className="strike">{s.old}</span> : <span className="italic text-muted">blank</span>}{' '}
                      <span className="marked">{s.next}</span>
                    </>
                  )}
                </span>
                <span className="hidden shrink-0 text-sm text-ink-soft sm:inline">{s.count}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="my-8 flex flex-col items-start gap-6 rounded-2xl bg-hero px-8 py-12 text-hero-fg sm:flex-row sm:items-center sm:justify-between md:px-12">
        <div className="max-w-lg">
          <h2 className="text-2xl font-bold md:text-3xl">Ready to run it on your own data?</h2>
          <p className="mt-2 text-hero-fg/70">Start with a spreadsheet, then review the cleaned table and change log.</p>
        </div>
        <Button variant="marker" size="lg" onClick={onStart}>
          Open workspace
        </Button>
      </section>
    </div>
  )
}
