import { useEffect } from 'react'
import { X } from 'lucide-react'

function Drawer({ open, title, subtitle, onClose, widthClass = 'max-w-xl', children }) {
  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && onClose) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-70 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label="Close drawer"
        onClick={onClose}
        className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-[2px]"
      />
      <aside
        className={`relative flex h-full w-full ${widthClass} flex-col border-l border-edge bg-surface-1 shadow-lg animate-sheet-in`}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-edge-subtle px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-semibold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-subtle">{subtitle}</p>}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="grid size-9 shrink-0 place-items-center rounded-sm text-subtle transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <X size={18} />
            </button>
          )}
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </aside>
    </div>
  )
}

export default Drawer
