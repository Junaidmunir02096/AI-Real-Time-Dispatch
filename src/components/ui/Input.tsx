import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> { label?: string; error?: string; startAdornment?: ReactNode; endAdornment?: ReactNode; density?: 'compact' | 'regular' }

export function Input({ className, density = 'regular', endAdornment, error, id, label, startAdornment, ...props }: InputProps) {
  const generatedId = useId()
  const inputId = id ?? props.name ?? generatedId
  const errorId = `${inputId}-error`
  const describedBy = [props['aria-describedby'], error ? errorId : undefined].filter(Boolean).join(' ') || undefined
  return <label className="grid gap-1.5 text-sm font-medium text-text-primary" htmlFor={inputId}>
    {label && <span>{label}</span>}
    <span className={cn('flex items-center gap-3 rounded-control bg-surface-muted px-3.5 text-text-secondary ring-1 ring-transparent transition-shadow focus-within:ring-brand-primary', density === 'compact' ? 'h-[42px]' : 'h-11', error && 'ring-status-danger')}>
      {startAdornment}{<input id={inputId} {...props} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={cn('min-w-0 flex-1 border-0 bg-transparent text-sm text-text-primary outline-none placeholder:text-text-placeholder', className)} />}{endAdornment}
    </span>
    {error && <span id={errorId} className="text-xs font-normal text-status-danger">{error}</span>}
  </label>
}
