import { ChevronLeft, ChevronRight } from 'lucide-react'
import Button from './Button.jsx'

function Pagination({ page, totalPages, total, onPageChange, className = '' }) {
  if (!totalPages || totalPages <= 1) return null

  return (
    <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 text-sm ${className}`}>
      <p className="font-mono text-xs text-subtle">
        Page <span className="text-ink">{page}</span> of <span className="text-ink">{totalPages}</span>
        {total !== undefined && (
          <span className="ml-2">({total} total)</span>
        )}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={15} />
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight size={15} />
        </Button>
      </div>
    </div>
  )
}

export default Pagination
