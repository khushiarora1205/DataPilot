import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'

export default function CommandPalette({ open, onClose, actions }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? actions.filter((a) => `${a.label} ${a.hint ?? ''}`.toLowerCase().includes(q))
      : actions
    return list.filter((a) => a.hidden !== true)
  }, [actions, query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const t = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(t)
  }, [open])

  useEffect(() => {
    setActive(0)
  }, [query])

  if (!open) return null

  const run = (action) => {
    if (!action || action.disabled) return
    onClose()
    action.run()
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(shown.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      run(shown[active])
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-sheet shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <Icon name="search" className="h-4 w-4 text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, run a command…"
            className="w-full bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
          <kbd className="hidden rounded-md border border-line bg-paper px-1.5 py-0.5 text-[11px] font-semibold text-muted sm:inline">
            esc
          </kbd>
        </div>
        <ul className="max-h-80 overflow-auto p-2">
          {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-soft">No matching commands.</li>}
          {shown.map((a, i) => (
            <li key={a.id}>
              <button
                type="button"
                disabled={a.disabled}
                onMouseEnter={() => setActive(i)}
                onClick={() => run(a)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-[15px] disabled:opacity-40 ${
                  i === active ? 'bg-marker-soft text-ink' : 'text-ink-soft hover:bg-paper'
                }`}
              >
                <span className="flex items-center gap-3">
                  {a.icon && <Icon name={a.icon} className="h-4 w-4" />}
                  <span className="font-semibold text-ink">{a.label}</span>
                </span>
                {a.hint && <span className="text-sm text-muted">{a.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-4 py-2 text-xs text-muted">
          Tip: press <span className="font-semibold text-ink-soft">⌘K</span> or <span className="font-semibold text-ink-soft">Ctrl+K</span> anytime.
        </p>
      </div>
    </div>
  )
}
