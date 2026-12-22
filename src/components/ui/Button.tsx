import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  isLoading?: boolean
  children: ReactNode
}

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand-primary text-white hover:bg-brand-primary-hover active:bg-brand-primary-hover focus-visible:outline-brand-primary',
  secondary: 'border border-border-default bg-surface-card text-text-primary hover:bg-surface-muted active:bg-border-default focus-visible:outline-brand-primary',
  ghost: 'bg-transparent text-text-secondary hover:bg-surface-muted hover:text-text-primary active:bg-border-default focus-visible:outline-brand-primary',
  danger: 'bg-status-danger text-white hover:bg-status-danger-hover active:bg-status-danger-hover focus-visible:outline-status-danger',
}

const sizes: Record<ButtonSize, string> = { sm: 'h-9 px-3 text-xs', md: 'h-11 px-4 text-sm', lg: 'h-12 px-5 text-sm' }

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ children, className, disabled, isLoading = false, size = 'md', type = 'button', variant = 'primary', ...props }, ref) {
  return <button ref={ref} type={type} disabled={disabled || isLoading} className={cn('inline-flex items-center justify-center gap-2 rounded-button font-semibold transition-[background-color,color,transform] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:translate-y-0', variants[variant], sizes[size], className)} {...props}>
    {isLoading && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}{children}
  </button>
})
