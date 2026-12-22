import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface CardProps extends HTMLAttributes<HTMLElement> { children: ReactNode; padding?: 'none' | 'sm' | 'md' | 'lg' }
const paddingClasses = { none: '', sm: 'p-4', md: 'p-5', lg: 'p-6' }

export function Card({ children, className, padding = 'md', ...props }: CardProps) {
  return <section className={cn('rounded-card border border-border-default bg-surface-card', paddingClasses[padding], className)} {...props}>{children}</section>
}
