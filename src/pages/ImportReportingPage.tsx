import { Download, FileUp, LoaderCircle, RefreshCw } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { InlineNotice } from '../components/ui/InlineNotice'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { StatCard } from '../components/ui/StatCard'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import type { ImportPreview } from '../types/dispatch'

const maxCsvBytes = 1024 * 1024
const dateInput = (date: Date) => date.toISOString().slice(0, 10)
const today = new Date()
const sevenDaysAgo = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000)

const downloadCsv = (csv: string, fileName: string) => {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export function ImportReportingPage() {
  const { csrfToken } = useAuth()
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null)
  const [duplicatePolicy, setDuplicatePolicy] = useState<'skip' | 'abort'>('skip')
  const [from, setFrom] = useState(dateInput(sevenDaysAgo))
  const [to, setTo] = useState(dateInput(today))
  const [period, setPeriod] = useState<'daily' | 'weekly'>('daily')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reportQuery = { from, to, period }
  const loadReport = useCallback(() => appServices.reports.getOperational({ from, to, period }), [from, period, to])
  const report = useServiceResource(`operational-report:${from}:${to}:${period}`, loadReport)
  const loadHistory = useCallback(() => appServices.imports.history(), [])
  const history = useServiceResource('import-history', loadHistory)

  const handleFile = async (selected: File | undefined) => {
    if (!selected) return
    setPreview(null)
    setNotice(null)
    if (!csrfToken) { setError('Your session security token is unavailable. Sign in again.'); return }
    if (!selected.name.toLowerCase().endsWith('.csv')) { setError('Choose a file with a .csv extension.'); return }
    if (selected.size > maxCsvBytes) { setError('CSV files must be 1 MiB or smaller.'); return }
    setBusy(true)
    setError(null)
    try {
      const csv = await selected.text()
      setFile({ name: selected.name, csv })
      setPreview(await appServices.imports.preview(csrfToken, selected.name, csv))
    } catch (reason) {
      setFile(null)
      setError(reason instanceof Error ? reason.message : 'CSV preview failed.')
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    if (!preview || !file || !csrfToken) return
    setBusy(true)
    setError(null)
    try {
      const result = await appServices.imports.confirm(csrfToken, preview.jobId, file.csv, preview.fileSha256, duplicatePolicy)
      setNotice(`Import completed: ${result.importedRows} imported, ${result.skippedRows} skipped, ${result.rejectedRows} rejected.`)
      setPreview(null)
      setFile(null)
      await Promise.all([history.reload(), report.reload()])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Import could not be completed.')
      await history.reload()
    } finally {
      setBusy(false)
    }
  }

  const downloadTemplate = async () => {
    try { downloadCsv(await appServices.imports.template(), 'dispatchiq-orders-template.csv') }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Template download failed.') }
  }
  const downloadReport = async () => {
    try { downloadCsv(await appServices.reports.exportOperational(reportQuery), `dispatchiq-operational-${from}-to-${to}.csv`) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Report export failed.') }
  }

  if (report.loading || history.loading) return <PageLoadingSkeleton rows={3} />
  if (report.error || history.error) return <ErrorState message={report.error?.message ?? history.error?.message ?? 'Reporting data is unavailable.'} onRetry={() => { void report.reload(); void history.reload() }} />

  const data = report.data
  const summary = data?.summary
  return <section aria-labelledby="imports-reporting-title">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 id="imports-reporting-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Imports & reports</h1><p className="mt-2 text-[13px] text-text-secondary">Import delivery work with validation and review database-backed operational performance.</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void downloadTemplate()}><Download size={16} aria-hidden="true" />CSV template</Button><Button variant="secondary" onClick={() => void downloadReport()}><Download size={16} aria-hidden="true" />Export report</Button></div>
    </header>

    {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}
    {error && <InlineNotice tone="danger" onDismiss={() => setError(null)}>{error}</InlineNotice>}

    <Card className="mt-5" padding="md">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-semibold text-text-secondary">From<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="h-10 rounded-control border border-border-default bg-surface-card px-3 text-sm font-normal text-text-primary" /></label>
        <label className="grid gap-1 text-xs font-semibold text-text-secondary">To<input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} className="h-10 rounded-control border border-border-default bg-surface-card px-3 text-sm font-normal text-text-primary" /></label>
        <label className="grid gap-1 text-xs font-semibold text-text-secondary">Grouping<select value={period} onChange={(event) => setPeriod(event.target.value as 'daily' | 'weekly')} className="h-10 rounded-control border border-border-default bg-surface-card px-3 text-sm font-normal text-text-primary"><option value="daily">Daily summary</option><option value="weekly">Weekly performance</option></select></label>
        <Button variant="secondary" onClick={() => void report.reload()}><RefreshCw size={15} aria-hidden="true" />Refresh</Button>
      </div>
    </Card>

    <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <StatCard label="Total orders" value={String(summary?.totalOrders ?? 0)} trend="Selected UTC window" icon={<FileUp size={18} />} />
      <StatCard label="Completed" value={String(summary?.completedDeliveries ?? 0)} trend="Successful deliveries" icon={<Download size={18} />} iconTone="success" />
      <StatCard label="Failed" value={String(summary?.failedDeliveries ?? 0)} trend="Failed deliveries" icon={<RefreshCw size={18} />} />
      <StatCard label="On-time rate" value={summary?.onTimeDeliveryPercentage === null ? '—' : `${summary?.onTimeDeliveryPercentage}%`} trend={`${summary?.onTimeEvaluatedDeliveries ?? 0} evaluated`} icon={<Download size={18} />} />
      <StatCard label="Avg duration" value={summary?.averageDeliveryDurationMinutes === null ? '—' : `${summary?.averageDeliveryDurationMinutes} min`} trend={`${summary?.exceptionCount ?? 0} exceptions`} icon={<RefreshCw size={18} />} />
    </div>

    <div className="mt-5 grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
      <Card padding="lg">
        <h2 className="font-semibold text-text-primary">Bulk order import</h2>
        <p className="mt-1 text-xs leading-5 text-text-secondary">Files are limited to 1 MiB and 5,000 rows. Previewing never creates orders; confirmation revalidates the same file.</p>
        <label className="mt-4 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-card border border-dashed border-border-default bg-surface-muted p-4 text-center focus-within:outline-2 focus-within:outline-brand-primary">
          <FileUp className="text-brand-primary" size={24} aria-hidden="true" /><span className="mt-2 text-sm font-semibold text-text-primary">{file?.name ?? 'Choose a CSV file'}</span><span className="mt-1 text-xs text-text-secondary">CSV only · maximum 1 MiB</span><input className="sr-only" type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => void handleFile(event.target.files?.[0])} />
        </label>
        {busy && <p className="mt-3 flex items-center text-xs text-text-secondary" role="status"><LoaderCircle className="mr-2 animate-spin" size={14} aria-hidden="true" />Processing import…</p>}
        {preview && <div className="mt-4 rounded-control border border-border-default p-3">
          <p className="text-sm font-semibold text-text-primary">{preview.validRows} ready · {preview.duplicateRows} duplicates · {preview.invalidRows} invalid</p>
          {preview.errors.length > 0 && <div className="mt-3"><h3 className="text-xs font-semibold text-status-danger">Row validation errors</h3><ul className="mt-1 max-h-32 space-y-1 overflow-y-auto text-xs text-status-danger">{preview.errors.map((item) => <li key={item.line}>Row {item.line}: {item.errors.join(' ')}</li>)}</ul></div>}
          {preview.duplicates.length > 0 && <div className="mt-3"><h3 className="text-xs font-semibold text-status-warning">Duplicate rows</h3><ul className="mt-1 max-h-28 space-y-1 overflow-y-auto text-xs text-text-secondary">{preview.duplicates.map((item) => <li key={`${item.line}-${item.reason}`}>Row {item.line}: {item.referenceCode} ({item.reason === 'existing_order' ? 'already exists' : 'repeated in file'})</li>)}</ul></div>}
          {preview.preview.length > 0 && <div className="mt-3 overflow-x-auto"><table className="min-w-full text-left text-xs"><thead><tr className="border-b border-border-default text-text-secondary"><th className="px-2 py-2" scope="col">Row</th><th className="px-2 py-2" scope="col">Reference</th><th className="px-2 py-2" scope="col">Customer</th><th className="px-2 py-2" scope="col">Pickup</th><th className="px-2 py-2" scope="col">Drop-off</th><th className="px-2 py-2" scope="col">State</th></tr></thead><tbody>{preview.preview.map((row) => <tr className="border-b border-border-subtle last:border-0" key={String(row.line)}><td className="px-2 py-2">{String(row.line)}</td><td className="px-2 py-2 font-medium text-text-primary">{String(row.referenceCode)}</td><td className="px-2 py-2">{String(row.customerName)}</td><td className="px-2 py-2">{String(row.pickupLabel)}</td><td className="px-2 py-2">{String(row.dropoffLabel)}</td><td className="px-2 py-2">{row.duplicate ? 'Duplicate' : 'Ready'}</td></tr>)}</tbody></table></div>}
          <div className="mt-3 flex flex-wrap items-end gap-3"><label className="grid gap-1 text-xs font-semibold text-text-secondary">Duplicate handling<select className="h-9 rounded-control border border-border-default px-2 font-normal text-text-primary" value={duplicatePolicy} onChange={(event) => setDuplicatePolicy(event.target.value as 'skip' | 'abort')}><option value="skip">Skip duplicates; import remaining</option><option value="abort">Abort if any duplicate exists</option></select></label><Button size="sm" isLoading={busy} onClick={() => void confirm()} disabled={preview.validRows === 0}>Confirm import</Button></div>
        </div>}
      </Card>

      <Card padding="lg">
        <div className="flex items-center justify-between"><div><h2 className="font-semibold text-text-primary">Import history</h2><p className="mt-1 text-xs text-text-secondary">Recent workspace jobs and final outcomes.</p></div><Button variant="ghost" size="sm" aria-label="Refresh import history" onClick={() => void history.reload()}><RefreshCw size={15} aria-hidden="true" /></Button></div>
        {history.data?.length ? <ul className="mt-4 max-h-[430px] divide-y divide-border-subtle overflow-y-auto">{history.data.map((item) => <li className="py-3 first:pt-0" key={item.id}><div className="flex justify-between gap-3"><span className="truncate text-sm font-semibold text-text-primary">{item.fileName}</span><span className="text-xs uppercase text-text-secondary">{item.status}</span></div><p className="mt-1 text-xs text-text-secondary">{item.importedRows} imported · {item.skippedRows} skipped · {item.rejectedRows} rejected</p><p className="mt-1 text-[11px] text-text-secondary">{new Date(item.createdAt).toLocaleString()}</p></li>)}</ul> : <p className="mt-8 text-center text-sm text-text-secondary">No imports yet.</p>}
      </Card>
    </div>

    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <Card padding="lg"><h2 className="font-semibold text-text-primary">{period === 'daily' ? 'Daily delivery summary' : 'Weekly delivery performance'}</h2><div className="mt-3 overflow-x-auto"><table className="min-w-full text-left text-xs"><thead><tr className="border-b border-border-default text-text-secondary"><th className="px-2 py-2" scope="col">Period</th><th className="px-2 py-2" scope="col">Orders</th><th className="px-2 py-2" scope="col">Completed</th><th className="px-2 py-2" scope="col">Failed</th><th className="px-2 py-2" scope="col">On time</th><th className="px-2 py-2" scope="col">Avg duration</th></tr></thead><tbody>{data?.periodPerformance.map((item) => <tr className="border-b border-border-subtle last:border-0" key={item.periodStart}><td className="px-2 py-2 font-medium text-text-primary">{item.periodStart}</td><td className="px-2 py-2">{item.totalOrders}</td><td className="px-2 py-2">{item.completedDeliveries}</td><td className="px-2 py-2">{item.failedDeliveries}</td><td className="px-2 py-2">{item.onTimeDeliveryPercentage === null ? '—' : `${item.onTimeDeliveryPercentage}%`}</td><td className="px-2 py-2">{item.averageDeliveryDurationMinutes === null ? '—' : `${item.averageDeliveryDurationMinutes} min`}</td></tr>)}</tbody></table>{!data?.periodPerformance.length && <p className="py-6 text-center text-sm text-text-secondary">No orders in this period.</p>}</div></Card>
      <Card padding="lg"><h2 className="font-semibold text-text-primary">Driver performance</h2><div className="mt-3 overflow-x-auto"><table className="min-w-full text-left text-xs"><thead><tr className="border-b border-border-default text-text-secondary"><th className="px-2 py-2" scope="col">Driver</th><th className="px-2 py-2" scope="col">Assigned</th><th className="px-2 py-2" scope="col">Completed</th><th className="px-2 py-2" scope="col">Failed</th><th className="px-2 py-2" scope="col">Rejected</th><th className="px-2 py-2" scope="col">Completion</th></tr></thead><tbody>{data?.driverPerformance.map((item) => <tr className="border-b border-border-subtle last:border-0" key={item.driverId}><td className="px-2 py-2"><span className="font-medium text-text-primary">{item.name}</span><span className="block text-[10px] text-text-secondary">{item.referenceCode}</span></td><td className="px-2 py-2">{item.assigned}</td><td className="px-2 py-2">{item.completed}</td><td className="px-2 py-2">{item.failed}</td><td className="px-2 py-2">{item.rejected}</td><td className="px-2 py-2">{item.completionRate === null ? '—' : `${item.completionRate}%`}</td></tr>)}</tbody></table>{!data?.driverPerformance.length && <p className="py-6 text-center text-sm text-text-secondary">No assigned drivers in this period.</p>}</div></Card>
    </div>

    <div className="mt-5 grid gap-5 md:grid-cols-2">
      <Card padding="lg"><h2 className="font-semibold text-text-primary">Dispatch assignment statistics</h2><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-text-secondary">Recommendations</dt><dd className="font-semibold text-text-primary">{data?.dispatchStatistics.recommendations ?? 0}</dd></div><div><dt className="text-xs text-text-secondary">Approvals</dt><dd className="font-semibold text-text-primary">{data?.dispatchStatistics.approvals ?? 0}</dd></div><div><dt className="text-xs text-text-secondary">Assignments</dt><dd className="font-semibold text-text-primary">{data?.dispatchStatistics.assignments ?? 0}</dd></div><div><dt className="text-xs text-text-secondary">Rejected assignments</dt><dd className="font-semibold text-text-primary">{data?.dispatchStatistics.rejectedAssignments ?? 0}</dd></div><div><dt className="text-xs text-text-secondary">Overrides</dt><dd className="font-semibold text-text-primary">{data?.dispatchStatistics.overrides ?? 0}</dd></div><div><dt className="text-xs text-text-secondary">Avg pickup ETA</dt><dd className="font-semibold text-text-primary">{data?.dispatchStatistics.averagePickupEtaMinutes === null ? '—' : `${data?.dispatchStatistics.averagePickupEtaMinutes} min`}</dd></div></dl></Card>
      <Card padding="lg"><h2 className="font-semibold text-text-primary">Delay and exception report</h2><dl className="mt-4 grid grid-cols-3 gap-3 text-sm"><div><dt className="text-xs text-text-secondary">Delayed</dt><dd className="font-semibold text-text-primary">{data?.delayAndExceptions.delayedDeliveries ?? 0}</dd></div><div><dt className="text-xs text-text-secondary">Avg delay</dt><dd className="font-semibold text-text-primary">{data?.delayAndExceptions.averageDelayMinutes === null ? '—' : `${data?.delayAndExceptions.averageDelayMinutes} min`}</dd></div><div><dt className="text-xs text-text-secondary">Exceptions</dt><dd className="font-semibold text-text-primary">{data?.delayAndExceptions.exceptionCount ?? 0}</dd></div></dl>{data?.delayAndExceptions.reasons.length ? <ul className="mt-4 space-y-2 text-xs text-text-secondary">{data.delayAndExceptions.reasons.map((item) => <li className="flex justify-between gap-3" key={item.reason}><span>{item.reason.replaceAll('_', ' ')}</span><strong className="text-text-primary">{item.count}</strong></li>)}</ul> : <p className="mt-4 text-xs text-text-secondary">No delivery exceptions in this period.</p>}</Card>
    </div>
  </section>
}
