import { Inbox } from 'lucide-react'

function EmptyState({ icon, title = 'No items found', description, action }) {
  const Icon = icon || Inbox
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-edge bg-surface-1 px-6 py-12 text-center">
      <div className="mb-3 grid size-11 place-items-center rounded-full border border-edge-subtle bg-surface-2 text-subtle">
        <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
      </div>
      <h3 className="text-base font-medium text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm text-subtle">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export default EmptyState
