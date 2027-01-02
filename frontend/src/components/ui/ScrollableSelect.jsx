import { useEffect, useId, useRef, useState } from 'react'

export default function ScrollableSelect({
  id,
  label,
  value,
  placeholder = 'Select…',
  options = [],
  disabled = false,
  onChange,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const selectedOption = options.find((opt) => String(opt.value) === String(value))

  return (
    <div className="scrollable-select" ref={containerRef}>
      {label && (
        <label htmlFor={id} className="field-label" style={{ textAlign: 'left' }}>
          {label}
        </label>
      )}
      <button
        id={id}
        type="button"
        className={`scrollable-select-trigger ${open ? 'is-open' : ''}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => !disabled && setOpen((prev) => !prev)}
      >
        <span className={selectedOption ? '' : 'scrollable-select-placeholder'}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && !disabled && (
        <ul
          id={listId}
          role="listbox"
          className="scrollable-select-menu"
          aria-label={label || placeholder}
        >
          {options.length === 0 ? (
            <li className="scrollable-select-empty">No options available</li>
          ) : (
            options.map((opt) => {
              const isSelected = String(opt.value) === String(value)
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  className={`scrollable-select-option ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => {
                    onChange(opt.value)
                    setOpen(false)
                  }}
                >
                  {opt.label}
                </li>
              )
            })
          )}
        </ul>
      )}
    </div>
  )
}
