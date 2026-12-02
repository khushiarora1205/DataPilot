import { useEffect, useState } from 'react'
import { Button, Spinner } from './ui.jsx'

const steps = [
  'Tidy spaces and empty values',
  'Convert numbers that are stored as text',
  'Remove duplicate rows',
  'Correct spelling and formats',
  'Fill in blank values',
]

export default function Running({ startedAt, onCancel }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const seconds = Math.max(0, Math.round((now - startedAt) / 1000))
  const current = Math.min(steps.length - 1, Math.floor(seconds / 4))
  const pct = Math.min(92, 12 + seconds * 6)

  return (
    <section aria-live="polite" className="mt-8 rounded-xl border border-line bg-sheet p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <Spinner className="h-5 w-5 text-marker" />
        <h2 className="text-2xl font-bold">Preparing your dataset</h2>
        <span className="text-ink-soft">{seconds}s</span>
      </div>
      <p className="mt-3 max-w-prose text-ink-soft">
        Quality checks and cleaning usually take a few seconds. Larger files can take longer.
      </p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
        <div className="bar-fill h-1.5 rounded-full bg-marker" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-5 max-w-xl divide-y divide-line rounded-lg border border-line">
        {steps.map((text, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'todo'
          return (
            <li key={text} data-state={state} className="pipeline-step flex gap-4 px-4 py-2.5">
              <span className="w-4 text-right font-semibold text-muted">{i < current ? '✓' : i + 1}</span>
              <span className={i === current ? 'font-semibold' : ''}>{text}</span>
            </li>
          )
        })}
      </ol>
      <div className="mt-5">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </section>
  )
}
