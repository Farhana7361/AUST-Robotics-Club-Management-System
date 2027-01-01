const VARIANTS = {
  standard: 'border-edge-subtle bg-surface-1',
  elevated: 'border-edge bg-surface-2 shadow-sm',
  interactive:
    'border-edge-subtle bg-surface-1 transition-all duration-base ease-standard hover:-translate-y-0.5 hover:border-edge-strong hover:bg-surface-2',
  warning: 'border-warning/30 bg-warning/5',
  danger: 'border-danger/30 bg-danger/5',
}

function Card({ variant = 'standard', padding = 'p-5', className = '', children, ...props }) {
  return (
    <div
      className={`rounded-md border ${VARIANTS[variant] || VARIANTS.standard} ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}

export default Card
