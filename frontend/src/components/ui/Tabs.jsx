export default function Tabs({ items = [], activeId, onChange, label = 'Tabs', className = '' }) {
  return (
    <div className={`ui-tabs ${className}`.trim()} role="tablist" aria-label={label}>
      {items.map((item) => {
        const isActive = item.id === activeId
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`ui-tab ${isActive ? 'is-active' : ''}`}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
