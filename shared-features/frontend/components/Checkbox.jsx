function Checkbox({ id, label, description, className = '', ...props }) {
  return (
    <label
      htmlFor={id}
      className={`flex cursor-pointer items-start gap-2.5 text-sm text-muted select-none ${
        props.disabled ? 'cursor-not-allowed opacity-60' : ''
      } ${className}`}
    >
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-4 rounded border border-edge bg-surface-1 accent-brand-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
        {...props}
      />
      <span className="flex flex-col gap-0.5">
        {label && <span className="font-medium text-ink">{label}</span>}
        {description && <span className="text-xs text-subtle">{description}</span>}
      </span>
    </label>
  )
}

export default Checkbox
