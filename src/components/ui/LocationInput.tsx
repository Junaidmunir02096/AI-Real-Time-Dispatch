import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Loader, MapPin } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useLocationSearch, type LocationSuggestion } from '../../hooks/useLocationSearch'

export type { LocationSuggestion }

interface LocationInputProps {
  /** Current text value (controlled) */
  value: string
  /** Called on every keystroke with the new text value */
  onChange: (value: string) => void
  /** Called when the user selects a suggestion from the dropdown */
  onSelect: (suggestion: LocationSuggestion) => void
  label?: string
  placeholder?: string
  error?: string
  id?: string
}

/**
 * A controlled text input with a real-time location autocomplete dropdown.
 * Supports keyboard navigation: ArrowDown/ArrowUp, Enter, Escape.
 * Dismisses on outside-click.
 */
export function LocationInput({
  error,
  id,
  label,
  onChange,
  onSelect,
  placeholder,
  value,
}: LocationInputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const errorId = `${inputId}-error`
  const listId = `${inputId}-list`

  const { isLoading, suggestions } = useLocationSearch(value)
  const [isDismissed, setIsDismissed] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Close dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsDismissed(true)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [])

  // Derived open state: open whenever suggestions exist and user hasn't explicitly dismissed
  const isOpen = !isDismissed && suggestions.length > 0

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => Math.min(prev + 1, suggestions.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => Math.max(prev - 1, -1))
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      const chosen = suggestions[activeIndex]
      if (chosen) handleSelect(chosen)
    } else if (event.key === 'Escape') {
      setIsDismissed(true)
      setActiveIndex(-1)
    }
  }

  const handleSelect = (suggestion: LocationSuggestion) => {
    onChange(suggestion.label)
    onSelect(suggestion)
    setIsDismissed(true)
    setActiveIndex(-1)
    inputRef.current?.focus()
  }

  const handleChange = (text: string) => {
    setIsDismissed(false)
    setActiveIndex(-1)
    onChange(text)
  }

  const describedBy = error ? errorId : undefined

  return (
    <div ref={containerRef} className="relative grid gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-text-primary">
          {label}
        </label>
      )}

      {/* Input wrapper — mirrors <Input> primitive styling */}
      <span
        className={cn(
          'flex h-11 items-center gap-3 rounded-control bg-surface-muted px-3.5 text-text-secondary ring-1 ring-transparent transition-shadow focus-within:ring-brand-primary',
          error && 'ring-status-danger',
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          autoComplete="off"
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (suggestions.length > 0) setIsDismissed(false)
          }}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          aria-autocomplete="list"
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-placeholder"
        />
        {isLoading ? (
          <Loader size={15} className="shrink-0 animate-spin text-brand-primary" />
        ) : (
          <MapPin size={15} className="shrink-0 text-text-placeholder" />
        )}
      </span>

      {error && (
        <span id={errorId} className="text-xs font-normal text-status-danger">
          {error}
        </span>
      )}

      {/* Suggestions dropdown */}
      {isOpen && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label ?? 'Location suggestions'}
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-control border border-border-default bg-surface-card p-1 shadow-xl ring-1 ring-white/5"
        >
          {suggestions.map((suggestion, index) => (
            <li key={suggestion.id} role="option" aria-selected={index === activeIndex}>
              <button
                type="button"
                id={`${listId}-option-${index}`}
                className={cn(
                  'flex w-full cursor-pointer items-start gap-2.5 rounded-sm px-3 py-2 text-left text-sm transition-colors',
                  index === activeIndex
                    ? 'bg-brand-primary/10 text-brand-primary'
                    : 'text-text-primary hover:bg-surface-muted',
                )}
                onPointerDown={(e) => {
                  e.preventDefault()
                  handleSelect(suggestion)
                }}
              >
                <MapPin size={14} className="mt-0.5 shrink-0 text-brand-primary/70" />
                <span className="line-clamp-2 leading-snug">{suggestion.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
