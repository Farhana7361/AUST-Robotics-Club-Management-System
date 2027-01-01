function Tabs({ tabs, activeTab, onChange, className = '' }) {
  return (
    <div
      role="tablist"
      className={`flex flex-wrap gap-1 border-b border-edge-subtle ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab
        const Icon = tab.icon
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors duration-base ease-standard ${
              isActive ? 'text-brand-400' : 'text-subtle hover:text-ink'
            }`}
          >
            {Icon && <Icon size={16} strokeWidth={1.7} aria-hidden="true" />}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="rounded-full bg-surface-3 px-2 py-0.5 font-mono text-[11px] text-muted">
                {tab.count}
              </span>
            )}
            {isActive && (
              <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-t-sm bg-brand-500" />
            )}
          </button>
        )
      })}
    </div>
  )
}

export default Tabs
