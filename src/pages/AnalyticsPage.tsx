import { useCallback, useState } from 'react'
import { Check, Clock3, PackageCheck, UsersRound } from 'lucide-react'
import { DeliveryPerformanceChart } from '../components/analytics/DeliveryPerformanceChart'
import { DriverUtilizationChart } from '../components/analytics/DriverUtilizationChart'
import { StatCard } from '../components/ui/StatCard'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import type { AnalyticsRange } from '../types/dispatch'

const ranges: readonly { id: AnalyticsRange; label: string }[] = [{ id: '7d', label: 'Last 7 days' }, { id: '30d', label: 'Last 30 days' }]

export function AnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>('7d')
  const loadReport = useCallback(() => appServices.analytics.getReport(range), [range])
  const report = useServiceResource(`analytics:${range}`, loadReport)
  if (report.loading || report.data?.range !== range) return <PageLoadingSkeleton rows={2} />
  if (report.error || !report.data) return <ErrorState message={report.error?.message ?? 'Analytics data is unavailable.'} />
  const { driverUtilization, performance, summary } = report.data
  return <section aria-labelledby="analytics-title"><header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4"><div><h1 id="analytics-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Analytics</h1><p className="mt-2 text-[13px] text-text-secondary">Historical performance trends from deterministic simulated data.</p></div><div className="inline-flex rounded-control border border-border-default bg-white p-1" aria-label="Analytics date range">{ranges.map((option) => <button key={option.id} type="button" onClick={() => setRange(option.id)} className={`h-8 rounded-[7px] px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${range === option.id ? 'bg-brand-primary text-white shadow-sm' : 'text-text-secondary hover:bg-surface-muted'}`}>{option.label}</button>)}</div></header><div className="grid gap-[17px] sm:grid-cols-2 xl:grid-cols-4"><StatCard label="On-Time Rate" value={summary.onTimeRate} trend="+1.6% vs prior period" icon={<Check size={18} />} /><StatCard label="Avg. Delivery ETA" value={summary.averageEta} trend="-2 min vs prior period" icon={<Clock3 size={18} />} iconTone="success" /><StatCard label="Driver Utilization" value={summary.utilization} trend="+4.2% vs prior period" icon={<UsersRound size={18} />} iconTone="success" /><StatCard label="Completed Deliveries" value={summary.completedDeliveries} trend="Historical mock total" icon={<PackageCheck size={18} />} /></div><div className="mt-[18px] grid gap-[18px] xl:grid-cols-2"><DeliveryPerformanceChart data={performance} /><DriverUtilizationChart data={driverUtilization} /></div></section>
}
