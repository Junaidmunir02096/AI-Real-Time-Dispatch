import { useEffect, useId, useRef, useState, type ComponentType } from 'react'
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface FilterDropdownOption<T extends string = string> {
  value: T
  label: string
  dotClass?: string
}

interface FilterDropdownProps<T extends string = string> {
  value: T
  onChange: (value: T) => void
  options: readonly FilterDropdownOption<T>[]
  icon?: ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
  label?: string
  menuTitle?: string
  className?: string
}

export function FilterDropdown<T extends string = string>({
  value,
  onChange,
  options,
  icon: Icon = SlidersHorizontal,
  label = 'Filter by status',
  menuTitle = 'FILTER BY STATUS',
  className,
}: FilterDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listboxId = useId()

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0]

  useEffect(() => {
    if (!isOpen) return

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null
      if (
        menuRef.current &&
        target &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const toggleDropdown = () => {
    setIsOpen((prev) => {
      const next = !prev
      if (next) {
        const index = options.findIndex((opt) => opt.value === value)
        setHighlightedIndex(index >= 0 ? index : 0)
      }
      return next
    })
  }

  const handleSelect = (optionValue: T) => {
    onChange(optionValue)
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!isOpen) {
        setIsOpen(true)
        const index = options.findIndex((opt) => opt.value === value)
        setHighlightedIndex(index >= 0 ? index : 0)
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (highlightedIndex >= 0 && options[highlightedIndex]) {
          handleSelect(options[highlightedIndex].value)
        }
      }
    }
  }

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlightedIndex((prev) => (prev + 1) % options.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (highlightedIndex >= 0 && options[highlightedIndex]) {
        handleSelect(options[highlightedIndex].value)
      }
    } else if (event.key === 'Tab') {
      setIsOpen(false)
    }
  }

  return (
    <div className={cn('relative inline-block text-left', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={label}
        onClick={toggleDropdown}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'group flex h-[42px] cursor-pointer items-center justify-between gap-2.5 rounded-control border bg-surface-card px-3.5 text-xs font-medium text-text-primary shadow-xs transition-all duration-150 select-none outline-none',
          'hover:border-border-default/80 hover:bg-surface-canvas/60 active:scale-[0.99]',
          'focus-visible:ring-2 focus-visible:ring-brand-primary/20 focus-visible:border-brand-primary',
          isOpen
            ? 'border-brand-primary ring-2 ring-brand-primary/10 bg-surface-canvas/40'
            : 'border-border-default'
        )}
      >
        <span className="flex items-center gap-2">
          <Icon
            size={15}
            className={cn(
              'shrink-0 transition-colors duration-150',
              isOpen ? 'text-brand-primary' : 'text-text-secondary group-hover:text-text-primary'
            )}
            aria-hidden="true"
          />
          {selectedOption?.dotClass && (
            <span className={cn('size-1.5 shrink-0 rounded-full', selectedOption.dotClass)} aria-hidden="true" />
          )}
          <span className="font-medium text-text-primary">{selectedOption?.label}</span>
        </span>
        <ChevronDown
          size={14}
          className={cn(
            'shrink-0 text-text-placeholder transition-transform duration-200',
            isOpen && 'rotate-180 text-brand-primary'
          )}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          ref={menuRef}
          id={listboxId}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          onKeyDown={handleMenuKeyDown}
          className="absolute left-0 top-[calc(100%+6px)] z-50 min-w-[200px] origin-top-left overflow-hidden rounded-control border border-border-default bg-surface-card py-1.5 shadow-lg shadow-black/40 outline-none animate-in fade-in-0 zoom-in-95 duration-150"
        >
          {menuTitle && (
            <div className="border-b border-border-subtle/60 px-3 pb-1.5 pt-1 text-[10px] font-semibold tracking-wider text-text-placeholder uppercase select-none">
              {menuTitle}
            </div>
          )}
          <div className="py-1">
            {options.map((option, index) => {
              const isSelected = option.value === value
              const isHighlighted = index === highlightedIndex

              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(option.value)}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  className={cn(
                    'group/item flex w-full cursor-pointer items-center justify-between px-3 py-2 text-xs transition-colors duration-100 select-none outline-none text-left',
                    isHighlighted && 'bg-surface-muted',
                    isSelected
                      ? 'bg-brand-soft/60 font-semibold text-brand-primary'
                      : 'text-text-primary hover:text-text-primary'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    {option.dotClass ? (
                      <span
                        className={cn(
                          'size-2 shrink-0 rounded-full transition-transform group-hover/item:scale-110',
                          option.dotClass
                        )}
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="size-2 shrink-0 rounded-full bg-text-placeholder/40" aria-hidden="true" />
                    )}
                    <span>{option.label}</span>
                  </span>

                  {isSelected && (
                    <Check size={14} className="shrink-0 text-brand-primary" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
