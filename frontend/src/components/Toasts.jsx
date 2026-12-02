export default function Toasts({ items, onDismiss }) {
  if (!items.length) return null
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-40 grid w-[min(22rem,calc(100vw-2.5rem))] gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-sheet px-4 py-3 shadow-lg"
        >
          <p className="flex-1 text-sm font-semibold">{t.message}</p>
          <button type="button" className="text-sm text-muted hover:text-ink" onClick={() => onDismiss(t.id)} aria-label="Dismiss">
            Close
          </button>
        </div>
      ))}
    </div>
  )
}
