import { AlertTriangle, RotateCcw } from 'lucide-react'
import Button from './Button.jsx'

function ErrorState({ title = 'Something went wrong', message, onRetry }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-md border border-danger/35 bg-danger/5 px-6 py-10 text-center"
    >
      <div className="mb-3 grid size-11 place-items-center rounded-full border border-danger/30 bg-danger/10 text-danger">
        <AlertTriangle size={20} strokeWidth={1.7} aria-hidden="true" />
      </div>
      <h3 className="text-base font-medium text-ink">{title}</h3>
      {message && <p className="mt-1.5 max-w-md text-sm text-muted">{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          <RotateCcw size={15} />
          Try again
        </Button>
      )}
    </div>
  )
}

export default ErrorState
