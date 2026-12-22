import { useCallback, useMemo, useState } from 'react'
import { Check, Clock3, Download, PackageCheck, UsersRound } from 'lucide-react'
import { DeliveryPerformanceChart } from '../components/analytics/DeliveryPerformanceChart'
import { DriverUtilizationChart } from '../components/analytics/DriverUtilizationChart'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { StatCard } from '../components/ui/StatCard'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import type { AnalyticsRange, DriverUtilizationPoint, OperationalReport, PerformanceTrendPoint } from '../types/dispatch'

const ranges: readonly { id: AnalyticsRange; label: string }[] = [{ id: '7d', label: 'Last 7 days' }, { id: '30d', label: 'Last 30 days' }]

const dateRangeFor = (range: AnalyticsRange) => {
  const to = new Date()
  const from = new Date(to)
  from.setUTCDate(from.getUTCDate() - (range === '7d' ? 6 : 29))
  const format = (date: Date) => date.toISOString().slice(0, 10)
  return { from: format(from), to: format(to), period: 'daily' as const }
}

const toChartData = (report: OperationalReport) => ({
  performance: report.periodPerformance.map<PerformanceTrendPoint>((period) => ({
    day: period.periodStart,
    deliveries: period.completedDeliveries,
    etaMinutes: period.averageDeliveryDurationMinutes ?? 0,
    onTimeRate: period.onTimeDeliveryPercentage ?? 0,
  })),
  driverUtilization: report.driverPerformance.map<DriverUtilizationPoint>((driver) => ({
    deliveries: driver.completed,
    name: driver.name,
    utilization: driver.completionRate ?? 0,
  })),
})

export function AnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>('7d')
  const [exportError, setExportError] = useState<string | null>(null)
  const query = useMemo(() => dateRangeFor(range), [range])
  const loadReport = useCallback(() => appServices.reports.getOperational(query), [query])
  const report = useServiceResource(`analytics:${range}`, loadReport)
  if (report.loading) return <PageLoadingSkeleton rows={2} />
  if (report.error || !report.data) return <ErrorState message={report.error?.message ?? 'Analytics data is unavailable.'} />
  const { performance, driverUtilization } = toChartData(report.data)
  const summary = report.data.summary
  const downloadReport = async () => {
    setExportError(null)
    try {
      const csv = await appServices.reports.exportOperational(query)
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `dispatchiq-operational-report-${query.from}-to-${query.to}.csv`
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'The report export failed.')
    }
  }
  return <section aria-labelledby="analytics-title"><header className="flex min-h-[84px] flex-wrap items-start justify-between gap-4"><div><h1 id="analytics-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Analytics</h1><p className="mt-2 text-[13px] text-text-secondary">Operational performance from authorized PostgreSQL records.</p></div><div className="flex flex-wrap items-center gap-3"><div className="inline-flex rounded-control border border-border-default bg-surface-card p-1" aria-label="Analytics date range">{ranges.map((option) => <button key={option.id} type="button" onClick={() => setRange(option.id)} className={`h-8 rounded-[7px] px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${range === option.id ? 'bg-brand-primary text-white shadow-sm' : 'text-text-secondary hover:bg-surface-muted'}`}>{option.label}</button>)}</div><Button variant="secondary" onClick={() => void downloadReport()}><Download size={15} aria-hidden="true" /> Export CSV</Button></div></header>{exportError && <p role="alert" className="mb-4 text-sm text-status-danger">{exportError}</p>}<div className="grid gap-[17px] sm:grid-cols-2 xl:grid-cols-4"><StatCard label="On-Time Rate" value={summary.onTimeDeliveryPercentage === null ? '—' : `${summary.onTimeDeliveryPercentage}%`} trend={`${summary.onTimeEvaluatedDeliveries} evaluated deliveries`} icon={<Check size={18} />} /><StatCard label="Avg. Delivery Duration" value={summary.averageDeliveryDurationMinutes === null ? '—' : `${summary.averageDeliveryDurationMinutes} min`} trend={`${summary.completedDeliveries} completed deliveries`} icon={<Clock3 size={18} />} iconTone="success" /><StatCard label="Driver Completion" value={report.data.driverPerformance.length ? `${Math.round(report.data.driverPerformance.reduce((sum, driver) => sum + (driver.completionRate ?? 0), 0) / report.data.driverPerformance.length)}%` : '—'} trend={`${report.data.driverPerformance.length} drivers with assignments`} icon={<UsersRound size={18} />} iconTone="success" /><StatCard label="Total Orders" value={String(summary.totalOrders)} trend={`${summary.failedDeliveries} failed · ${summary.exceptionCount} exceptions`} icon={<PackageCheck size={18} />} /></div>{summary.totalOrders === 0 ? <Card className="mt-[18px]" padding="md"><p className="text-sm font-semibold text-text-primary">No operational data for this period.</p><p className="mt-1 text-xs text-text-secondary">Choose a wider range or create operational orders before exporting a report.</p></Card> : <><div className="mt-[18px] grid gap-[18px] xl:grid-cols-2"><DeliveryPerformanceChart data={performance} /><DriverUtilizationChart data={driverUtilization} /></div><div className="mt-[18px] grid gap-[18px] xl:grid-cols-2"><Card padding="md"><h2 className="text-[17px] font-bold text-text-primary">Dispatch Statistics</h2><dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">{Object.entries(report.data.dispatchStatistics).map(([label, value]) => <div key={label}><dt className="text-xs capitalize text-text-secondary">{label.replaceAll(/([A-Z])/g, ' $1')}</dt><dd className="mt-1 font-semibold text-text-primary">{value ?? '—'}</dd></div>)}</dl></Card><Card padding="md"><h2 className="text-[17px] font-bold text-text-primary">Delay and Exceptions</h2><p className="mt-3 text-sm text-text-secondary">{report.data.delayAndExceptions.delayedDeliveries} delayed deliveries · {report.data.delayAndExceptions.averageDelayMinutes ?? '—'} average delay minutes</p>{report.data.delayAndExceptions.reasons.length > 0 && <ul className="mt-3 space-y-2 text-xs text-text-secondary">{report.data.delayAndExceptions.reasons.map((reason) => <li key={reason.reason} className="flex justify-between gap-3"><span>{reason.reason}</span><strong className="text-text-primary">{reason.count}</strong></li>)}</ul>}</Card></div></>}</section>
}
