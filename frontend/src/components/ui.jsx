import { useRef } from 'react'
import Icon from './Icon.jsx'

const variants = {
  marker: 'bg-marker text-sheet border border-marker hover:bg-marker-deep',
  ink: 'bg-ink text-sheet border border-ink hover:bg-ink-soft',
  outline: 'bg-sheet text-ink border border-line-strong hover:border-ink hover:bg-paper',
  quiet: 'text-ink border border-transparent hover:bg-ink/5',
}
const sizes = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-[15px]',
  lg: 'px-5 py-2.5 text-base',
}

export function Button({ variant = 'ink', size = 'md', icon, className = '', children, ...props }) {
  return (
    <button
      type="button"
      className={`press inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {icon && <Icon name={icon} className="h-4 w-4 shrink-0" />}
      {children}
    </button>
  )
}

export function Spinner({ className = 'h-4 w-4' }) {
  return <Icon name="loader" className={`animate-spin ${className}`} />
}

function useArrowKeys(count, current, onMove) {
  const refs = useRef([])
  const onKeyDown = (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    let next = current
    if (e.key === 'ArrowRight') next = (current + 1) % count
    if (e.key === 'ArrowLeft') next = (current - 1 + count) % count
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = count - 1
    onMove(next)
    refs.current[next]?.focus()
  }
  return { refs, onKeyDown }
}

export function Segmented({ label, options, value, onChange }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value))
  const { refs, onKeyDown } = useArrowKeys(options.length, index, (i) => onChange(options[i].value))
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="inline-flex rounded-lg border border-line-strong bg-paper p-0.5"
    >
      {options.map((o, i) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            ref={(el) => (refs.current[i] = el)}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold transition ${
              active ? 'bg-sheet text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
            }`}
          >
            {o.icon && <Icon name={o.icon} className="h-4 w-4" />}
            {o.label}
            {o.count !== undefined && (
              <span className={`text-xs font-medium ${active ? 'text-muted' : 'text-muted'}`}>{o.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function Tabs({ label, tabs, value, onChange, idPrefix = 'tab' }) {
  const index = Math.max(0, tabs.findIndex((t) => t.id === value))
  const { refs, onKeyDown } = useArrowKeys(tabs.length, index, (i) => onChange(tabs[i].id))
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex gap-6 overflow-x-auto border-b border-line">
      {tabs.map((t, i) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            ref={(el) => (refs.current[i] = el)}
            id={`${idPrefix}-${t.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 pt-1 text-[15px] font-semibold transition ${
              active ? 'border-marker text-ink' : 'border-transparent text-ink-soft hover:text-ink'
            }`}
          >
            {t.label}
            {t.count !== undefined && <span className="ml-2 text-sm font-medium text-muted">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Pen({ source }) {
  const ai = source === 'ai'
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${ai ? 'text-pen-ai' : 'text-pen-rule'}`}>
      <span className={`h-2 w-2 rounded-full ${ai ? 'bg-pen-ai' : 'bg-pen-rule'}`} />
      {ai ? 'AI-assisted' : 'Standard'}
    </span>
  )
}

export function Note({ tone = 'warn', title, children, details, role = 'status' }) {
  const tones = {
    warn: 'border-marker bg-marker-soft/70',
    error: 'border-proof bg-proof/5',
    info: 'border-line-strong bg-sheet',
  }
  return (
    <div role={role} className={`flex gap-3 rounded-xl border-l-4 px-4 py-3 ${tones[tone]}`}>
      <Icon name="alert" className={`mt-0.5 h-4 w-4 shrink-0 ${tone === 'error' ? 'text-proof' : 'text-marker'}`} />
      <div className="text-[15px]">
        {title && <p className="font-semibold">{title}</p>}
        <div className="text-ink-soft">{children}</div>
        {details && (
          <details className="mt-2 text-sm text-ink-soft">
            <summary className="cursor-pointer font-semibold text-ink">Details</summary>
            <p className="mt-1 break-words">{details}</p>
          </details>
        )}
      </div>
    </div>
  )
}
