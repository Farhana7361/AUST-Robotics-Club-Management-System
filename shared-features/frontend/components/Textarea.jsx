import { AlertCircle } from 'lucide-react'

const baseClass =
  'min-h-24 w-full rounded-sm border border-edge bg-surface-1 px-3.5 py-2.5 text-sm text-ink transition-colors duration-base ease-standard placeholder:text-faint hover:not-disabled:border-edge-strong focus:border-brand-500 focus:bg-surface-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger'

function Textarea({
  id,
  label,
  description,
  error,
  required = false,
  className = '',
  containerClassName = '',
  ...props
}) {
  const errorId = error && id ? `${id}-error` : undefined
  const descId = description && id ? `${id}-desc` : undefined
  const describedBy = [descId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-muted">
          {label}
          {required && <span className="ml-1 text-danger" aria-hidden="true">*</span>}
        </label>
      )}
      <textarea
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={`${baseClass} ${className}`}
        {...props}
      />
      {description && !error && (
        <p id={descId} className="text-xs text-subtle">
          {description}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-center gap-1.5 text-xs text-danger">
          <AlertCircle size={13} strokeWidth={2} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}

export default Textarea
