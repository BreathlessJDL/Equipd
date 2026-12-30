import { useId, useState } from 'react'
import './BrowseActiveFilterChips.css'

function BrowseActiveFilterChips({ chips = [], onRemove, onReset, showReset = false }) {
  if (!chips.length) return null
  return (
    <ActiveFilterList
      key={chips.length > 1 ? 'group' : 'single'}
      chips={chips}
      onRemove={onRemove}
      onReset={onReset}
      showReset={showReset}
    />
  )
}

function ActiveFilterList({ chips, onRemove, onReset, showReset }) {
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const collapsible = chips.length > 1

  return (
    <div className="browse-active-filters">
      {collapsible && (
        <button
          type="button"
          className="browse-active-filters__toggle"
          aria-controls={listId}
          aria-expanded={expanded}
          onClick={() => setExpanded(open => !open)}
        >
          {chips.length} active filters
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      <ul id={listId} className="browse-active-filters__list" aria-label="Active filters" hidden={collapsible && !expanded}>
        {chips.map((chip) => (
          <li key={chip.key}>
            <button
              type="button"
              className="browse-active-filters__chip"
              onClick={() => onRemove?.(chip.removeKey, chip.removeValue)}
            >
              <span>{chip.label}</span>
              <span className="browse-active-filters__chip-remove" aria-hidden="true">
                ×
              </span>
              <span className="visually-hidden">Remove {chip.label}</span>
            </button>
          </li>
        ))}
      </ul>

      {showReset ? (
        <button type="button" className="browse-active-filters__reset" onClick={onReset}>
          Reset filters
        </button>
      ) : null}
    </div>
  )
}

export default BrowseActiveFilterChips
