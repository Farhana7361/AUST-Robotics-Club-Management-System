function Timeline({ items = [], emptyMessage = 'No activity yet.' }) {
  if (!items.length) {
    return <p className="text-sm text-subtle">{emptyMessage}</p>
  }

  return (
    <ol className="relative flex flex-col gap-5 border-l border-edge pl-5">
      {items.map((item, idx) => (
        <li key={item.id ?? idx} className="relative">
          <span
            aria-hidden="true"
            className="absolute -left-[25px] top-1.5 size-2.5 rounded-full border border-surface-1 bg-brand-500"
          />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-ink">{item.title}</p>
            {item.timestamp && (
              <time className="font-mono text-xs text-faint">{item.timestamp}</time>
            )}
          </div>
          {item.description && <p className="mt-1 text-xs leading-relaxed text-muted">{item.description}</p>}
          {item.meta && <div className="mt-1.5">{item.meta}</div>}
        </li>
      ))}
    </ol>
  )
}

export default Timeline
