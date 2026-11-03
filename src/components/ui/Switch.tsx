import { cn } from '../../lib/cn'

interface SwitchProps {
  checked: boolean
  className?: string
  label: string
  onCheckedChange: (checked: boolean) => void
}

export function Switch({ checked, className, label, onCheckedChange }: SwitchProps) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onCheckedChange(!checked)} className={cn('relative h-6 w-11 rounded-full transition-colors duration-200 ease-in-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary', checked ? 'bg-brand-primary' : 'bg-text-placeholder', className)}><span className={cn('absolute top-1 left-1 size-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-in-out', checked && 'translate-x-5')} /></button>
}
