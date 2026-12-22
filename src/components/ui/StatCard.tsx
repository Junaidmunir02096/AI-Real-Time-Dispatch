import type { ReactNode } from 'react'
import { Card } from './Card'
import { cn } from '../../lib/cn'

interface StatCardProps { label: string; value: string; trend: string; icon: ReactNode; iconTone?: 'brand' | 'success' }

export function StatCard({ icon, iconTone = 'brand', label, trend, value }: StatCardProps) {
  return <Card className="relative h-[134px] overflow-hidden transition-colors hover:border-brand-primary/40" padding="md"><span className={cn('absolute right-5 top-[18px] grid size-[39px] place-items-center rounded-control', iconTone === 'brand' ? 'bg-brand-soft text-brand-primary' : 'bg-status-success-surface text-status-online')}>{icon}</span><p className="text-xs font-medium text-text-secondary">{label}</p><strong className="mt-2.5 block text-[32px] leading-none tracking-tight tabular-nums text-text-primary">{value}</strong><span className="absolute bottom-[17px] text-[11px] font-medium text-status-positive">{trend}</span></Card>
}
