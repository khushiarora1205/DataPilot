import { useEffect, useState } from 'react'
import { Button } from './ui.jsx'
import Icon from './Icon.jsx'

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-ink)" />
      <path
        d="M8 20V12l5 4 5-8 6 12"
        fill="none"
        stroke="#5EEAD4"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const NAV = [
  { id: 'home', label: 'Overview' },
  { id: 'how', label: 'Workflow' },
  { id: 'clean', label: 'Clean' },
  { id: 'explore', label: 'Explore' },
]

export default function Header({ active, onNav, offline, onRecheck, theme, onToggleTheme, onCommand }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`sticky top-0 z-20 border-b bg-sheet/90 backdrop-blur-md transition-shadow ${
        scrolled ? 'header-elevated border-line' : 'border-line'
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-x-6 px-5 py-3">
        <button
          type="button"
          onClick={() => onNav('home')}
          className="flex items-center gap-2.5 rounded-lg py-1 pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marker"
        >
          <Logo />
          <span className="text-left">
            <span className="block font-display text-[17px] font-bold tracking-tight leading-none">DataPilot</span>
            <span className="mt-0.5 hidden text-[11px] font-medium uppercase tracking-[0.14em] text-muted sm:block">
              Cleaning & analysis
            </span>
          </span>
        </button>

        <nav aria-label="Main" className="hidden flex-1 items-center justify-center gap-1 md:flex">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={active === item.id ? 'page' : undefined}
              onClick={() => onNav(item.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[15px] font-semibold transition ${
                active === item.id ? 'bg-ink text-sheet' : 'text-ink-soft hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {offline && (
            <button
              type="button"
              onClick={onRecheck}
              className="inline-flex items-center gap-2 rounded-lg border border-proof/40 bg-proof/5 px-3 py-1 text-sm font-semibold whitespace-nowrap text-proof hover:bg-proof/10"
            >
              <span className="h-2 w-2 rounded-full bg-proof" />
              <span className="hidden lg:inline">Backend offline. Retry</span>
              <span className="lg:hidden">Offline</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCommand}
            className="hidden items-center gap-2 rounded-lg border border-line-strong px-2.5 py-1.5 text-sm text-muted hover:border-ink hover:text-ink md:inline-flex"
            aria-label="Open command palette"
          >
            <Icon name="search" className="h-4 w-4" />
            <kbd className="rounded bg-paper px-1.5 py-0.5 text-[11px] font-semibold">⌘K</kbd>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line-strong text-ink-soft hover:border-ink hover:text-ink"
            aria-label={theme === 'dark' ? 'Switch to light appearance' : 'Switch to dark appearance'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="h-4 w-4" />
          </button>
          <div className="hidden sm:block">
            <Button variant="marker" size="sm" onClick={() => onNav('clean')}>
              Open workspace
            </Button>
          </div>
        </div>
      </div>

      <nav aria-label="Main" className="flex gap-1 overflow-x-auto border-t border-line px-5 py-1.5 md:hidden">
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={active === item.id ? 'page' : undefined}
            onClick={() => onNav(item.id)}
            className={`shrink-0 rounded-lg px-3 py-1 text-sm font-semibold transition ${
              active === item.id ? 'bg-ink text-sheet' : 'text-ink-soft hover:bg-ink/5 hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  )
}
