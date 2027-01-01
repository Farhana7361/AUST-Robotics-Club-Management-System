import { AlertCircle } from 'lucide-react'

const baseClass =
  'h-11 w-full rounded-sm border border-edge bg-surface-1 px-3 text-sm text-ink transition-colors duration-base ease-standard hover:not-disabled:border-edge-strong focus:border-brand-500 focus:bg-surface-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger'

function Select({
  id,
  label,
  description,
  error,
  required = false,
  options = [],
  placeholder,
  className = '',
  containerClassName = '',
  children,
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
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={`${baseClass} ${className}`}
        {...props}
      >
        {placeholder && (
          <option value="" className="bg-surface-2 text-subtle">
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            disabled={opt.disabled}
            className="bg-surface-2 text-ink"
          >
            {opt.label}
          </option>
        ))}
        {children}
      </select>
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

export default Select
