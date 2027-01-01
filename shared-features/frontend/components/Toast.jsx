import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

const VARIANT_STYLES = {
  success: {
    border: 'border-brand-500/40',
    bg: 'bg-surface-2',
    icon: CheckCircle2,
    iconColor: 'text-brand-400',
  },
  error: {
    border: 'border-danger/45',
    bg: 'bg-surface-2',
    icon: AlertCircle,
    iconColor: 'text-danger',
  },
  warning: {
    border: 'border-warning/45',
    bg: 'bg-surface-2',
    icon: AlertCircle,
    iconColor: 'text-warning',
  },
  info: {
    border: 'border-info/45',
    bg: 'bg-surface-2',
    icon: Info,
    iconColor: 'text-info',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const idCounter = useRef(1)

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const show = useCallback(
    ({ title, message, variant = 'info', durationMs = 4000 }) => {
      const id = idCounter.current++
      setToasts((prev) => [...prev.slice(-4), { id, title, message, variant }])
      if (durationMs > 0) {
        window.setTimeout(() => dismiss(id), durationMs)
      }
      return id
    },
    [dismiss],
  )

  const api = useMemo(
    () => ({
      show,
      dismiss,
      success: (message, title) => show({ message, title, variant: 'success' }),
      error: (message, title) => show({ message, title, variant: 'error', durationMs: 6000 }),
      warning: (message, title) => show({ message, title, variant: 'warning' }),
      info: (message, title) => show({ message, title, variant: 'info' }),
    }),
    [show, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
      >
        {toasts.map((toast) => {
          const style = VARIANT_STYLES[toast.variant] || VARIANT_STYLES.info
          const Icon = style.icon
          return (
            <div
              key={toast.id}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex animate-sheet-in items-start gap-3 rounded-md border ${style.border} ${style.bg} px-4 py-3 shadow-md`}
            >
              <Icon size={18} strokeWidth={1.8} className={`mt-0.5 shrink-0 ${style.iconColor}`} />
              <div className="min-w-0 flex-1">
                {toast.title && <p className="text-sm font-medium text-ink">{toast.title}</p>}
                <p className="text-xs leading-relaxed text-muted">{toast.message}</p>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
                className="rounded-sm p-1 text-subtle transition-colors hover:text-ink"
              >
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return ctx
}
