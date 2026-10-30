import { Download, FileUp, LoaderCircle, RefreshCw } from 'lucide-react'
import { useCallback, useState } from 'react'
import { appServices } from '../services'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { InlineNotice } from '../components/ui/InlineNotice'
import { PageLoadingSkeleton, ErrorState } from '../components/ui/States'
import { StatCard } from '../components/ui/StatCard'
import { useServiceResource } from '../hooks/useServiceResource'
import type { ImportPreview } from '../types/dispatch'

export function ImportReportingPage() {
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null)
  const [duplicatePolicy, setDuplicatePolicy] = useState<'skip' | 'abort'>('skip')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loadReport = useCallback(() => appServices.reports.getOperational(), [])
  const report = useServiceResource('operational-report', loadReport)
  const loadHistory = useCallback(() => appServices.imports.history(), [])
  const history = useServiceResource('import-history', loadHistory)

  const handleFile = async (selected: File | undefined) => {
    if (!selected) return
    if (selected.size > 5 * 1024 * 1024) { setError('CSV files must be 5 MB or smaller.'); return }
    setBusy(true); setError(null)
    try { const csv = await selected.text(); setFile({ name: selected.name, csv }); setPreview(await appServices.imports.preview(selected.name, csv)) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'CSV preview failed.') }
    finally { setBusy(false) }
  }
  const confirm = async () => {
    if (!preview || !file) return
    setBusy(true); setError(null)
    try { const result = await appServices.imports.confirm(preview.jobId, file.csv, preview.fileSha256, duplicatePolicy); setNotice(`Import completed: ${result.importedRows} imported, ${result.skippedRows} skipped, ${result.rejectedRows} rejected.`); setPreview(null); setFile(null); void history.reload(); void report.reload() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Import could not be completed.') }
    finally { setBusy(false) }
  }
  const downloadTemplate = async () => { const csv = await appServices.imports.template(); const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = 'dispatchiq-orders-template.csv'; link.click(); URL.revokeObjectURL(link.href) }
  const downloadReport = async () => { const csv = await appServices.reports.exportOperational(); const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = 'dispatchiq-operational-report.csv'; link.click(); URL.revokeObjectURL(link.href) }
  if (report.loading || history.loading) return <PageLoadingSkeleton rows={3} />
  if (report.error || history.error) return <ErrorState message={report.error?.message ?? history.error?.message ?? 'Reporting data is unavailable.'} onRetry={() => { void report.reload(); void history.reload() }} />
  const summary = report.data?.summary
  return <section aria-labelledby="imports-reporting-title"><header className="flex flex-wrap items-start justify-between gap-4"><div><h1 id="imports-reporting-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Imports & reports</h1><p className="mt-2 text-[13px] text-text-secondary">Load delivery work safely and review operational performance.</p></div><div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => void downloadTemplate()}><Download size={16} aria-hidden="true" />Download CSV template</Button><Button variant="secondary" onClick={() => void downloadReport()}><Download size={16} aria-hidden="true" />Export report</Button></div></header>
    {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}{error && <InlineNotice tone="danger" onDismiss={() => setError(null)}>{error}</InlineNotice>}
    <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><StatCard label="Total orders" value={String(summary?.totalOrders ?? 0)} trend="Current window" icon={<FileUp size={18} />} /><StatCard label="Completed" value={String(summary?.completedDeliveries ?? 0)} trend="Current window" icon={<Download size={18} />} iconTone="success" /><StatCard label="Failed" value={String(summary?.failedDeliveries ?? 0)} trend="Current window" icon={<RefreshCw size={18} />} /><StatCard label="On-time rate" value={summary?.onTimeDeliveryPercentage === null ? '—' : `${summary?.onTimeDeliveryPercentage}%`} trend="Delivered with promise" icon={<Download size={18} />} /><StatCard label="Exceptions" value={String(summary?.exceptionCount ?? 0)} trend="Recorded incidents" icon={<RefreshCw size={18} />} /></div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.15fr_0.85fr]"><Card padding="lg"><h2 className="font-semibold text-text-primary">Bulk order import</h2><p className="mt-1 text-xs leading-5 text-text-secondary">CSV is validated before any order is created. Required columns are shown in the template.</p><label className="mt-4 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-card border border-dashed border-border-default bg-surface-muted p-4 text-center"><FileUp className="text-brand-primary" size={24} aria-hidden="true" /><span className="mt-2 text-sm font-semibold text-text-primary">{file?.name ?? 'Choose a CSV file'}</span><span className="mt-1 text-xs text-text-secondary">Maximum 5 MB</span><input className="sr-only" type="file" accept=".csv,text/csv" onChange={(event) => void handleFile(event.target.files?.[0])} /></label>{busy && <p className="mt-3 flex items-center text-xs text-text-secondary"><LoaderCircle className="mr-2 animate-spin" size={14} aria-hidden="true" />Validating import…</p>}{preview && <div className="mt-4 rounded-control border border-border-default p-3"><p className="text-sm font-semibold text-text-primary">{preview.validRows} valid · {preview.invalidRows} rejected</p>{preview.errors.length > 0 && <ul className="mt-2 space-y-1 text-xs text-status-danger">{preview.errors.slice(0, 5).map((item) => <li key={item.line}>Row {item.line}: {item.errors.join(' ')}</li>)}</ul>}<div className="mt-3 flex flex-wrap items-center gap-3"><label className="text-xs text-text-secondary">Duplicates<select className="ml-2 rounded-control border border-border-default px-2 py-1.5" value={duplicatePolicy} onChange={(event) => setDuplicatePolicy(event.target.value as 'skip' | 'abort')}><option value="skip">Skip existing</option><option value="abort">Abort import</option></select></label><Button size="sm" onClick={() => void confirm()} disabled={busy || preview.validRows === 0}>Import valid rows</Button></div></div>}</Card>
      <Card padding="lg"><div className="flex items-center justify-between"><div><h2 className="font-semibold text-text-primary">Import history</h2><p className="mt-1 text-xs text-text-secondary">Recent job outcomes for this workspace.</p></div><Button variant="ghost" size="sm" aria-label="Refresh import history" onClick={() => void history.reload()}><RefreshCw size={15} aria-hidden="true" /></Button></div>{history.data?.length ? <ul className="mt-4 divide-y divide-border-subtle">{history.data.map((item) => <li className="py-3 first:pt-0" key={item.id}><div className="flex justify-between gap-3"><span className="truncate text-sm font-semibold text-text-primary">{item.fileName}</span><span className="text-xs uppercase text-text-secondary">{item.status}</span></div><p className="mt-1 text-xs text-text-secondary">{item.importedRows} imported · {item.skippedRows} skipped · {item.rejectedRows} rejected</p></li>)}</ul> : <p className="mt-8 text-center text-sm text-text-secondary">No imports yet.</p>}</Card></div>
  </section>
}
