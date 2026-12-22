import { AlertOctagon, Bot, CheckCircle2, Clock3, Pause, Play, ShieldAlert } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Modal } from '../components/ui/Modal'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { InlineNotice } from '../components/ui/InlineNotice'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices, activeDataSource } from '../services'
import { useAuth } from '../auth/useAuth'
import type { AutomationMode, AutomationPolicy } from '../types/dispatch'

const modeLabels: Record<AutomationMode, string> = { disabled: 'Disabled', recommend: 'Recommend', auto: 'Auto' }
const modeHelp: Record<AutomationMode, string> = { disabled: 'No event handler runs.', recommend: 'Creates a reviewable recommendation; a person must approve high-impact work.', auto: 'Runs only the guarded low-risk assignment path; ambiguous orders escalate to a dispatcher.' }

export function AutomationCenterPage() {
  const loadCenter = useCallback(() => appServices.automations.getCenter(), [])
  const center = useServiceResource('automation-center', loadCenter)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmEmergencyStop, setConfirmEmergencyStop] = useState(false)
  const { csrfToken } = useAuth()

  const requireCsrfToken = () => {
    if (csrfToken) return csrfToken
    setError('Your session is not ready for this command. Please sign in again.')
    return null
  }

  const update = async (policy: AutomationPolicy, mode: AutomationMode) => {
    const token = requireCsrfToken()
    if (!token) return
    setBusy(policy.workflow); setError(null)
    try { await appServices.automations.updatePolicy(policy.workflow, mode, policy.maxRetries, policy.maxPickupEtaMinutes, policy.maxActiveOrders, policy.locationFreshnessSeconds, token); setNotice(`${policy.label} is now ${modeLabels[mode].toLowerCase()}.`); await center.reload() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Automation policy could not be updated.') }
    finally { setBusy(null) }
  }
  const togglePause = async (policy: AutomationPolicy) => {
    const token = requireCsrfToken()
    if (!token) return
    setBusy(policy.workflow); setError(null)
    try { await (policy.isPaused ? appServices.automations.resume(policy.workflow, token) : appServices.automations.pause(policy.workflow, token)); setNotice(policy.isPaused ? `${policy.label} resumed.` : `${policy.label} paused.`); await center.reload() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Automation pause state could not be updated.') }
    finally { setBusy(null) }
  }
  const emergencyStop = async () => {
    const token = requireCsrfToken()
    if (!token) return
    setBusy('emergency'); setError(null)
    try { const result = await appServices.automations.emergencyStop(token); setNotice(`Emergency stop paused ${result.pausedPolicies} configured workflow(s).`); await center.reload() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Emergency stop failed.') }
    finally { setBusy(null) }
  }

  if (center.loading) return <PageLoadingSkeleton rows={4} />
  if (center.error || !center.data) return <ErrorState message={center.error?.message} onRetry={() => void center.reload()} />
  return <section aria-labelledby="automation-center-title">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><div className="flex items-center gap-2"><Bot className="text-brand-primary" size={22} aria-hidden="true" /><h1 id="automation-center-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Automation Center</h1></div><p className="mt-2 max-w-2xl text-[13px] text-text-secondary">Control event-driven operational workflows. High-impact actions default to human review and every execution is auditable.</p></div>
      <Button variant="danger" onClick={() => setConfirmEmergencyStop(true)} isLoading={busy === 'emergency'}><AlertOctagon size={16} aria-hidden="true" />Emergency stop</Button>
    </header>
    <div className="mt-4"><InlineNotice tone="info">Source: {activeDataSource === 'mock' ? 'simulated demo data' : 'protected automation API'}.</InlineNotice>{notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}{error && <InlineNotice tone="danger" onDismiss={() => setError(null)}>{error}</InlineNotice>}</div>
    <div className="mt-5 grid gap-4 xl:grid-cols-2">{center.data.policies.map((policy) => <Card key={policy.workflow} padding="lg"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-text-primary">{policy.label}</h2><p className="mt-1 text-xs leading-5 text-text-secondary">{modeHelp[policy.mode]}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${policy.isPaused ? 'bg-status-warning-surface text-status-warning' : policy.mode === 'auto' ? 'bg-status-success-surface text-status-success' : policy.mode === 'recommend' ? 'bg-brand-soft text-brand-primary' : 'bg-surface-muted text-text-secondary'}`}>{policy.isPaused ? 'Paused' : modeLabels[policy.mode]}</span></div><div className="mt-5 flex flex-wrap items-center gap-2"><label className="text-xs font-medium text-text-secondary">Mode<select className="ml-2 h-9 rounded-control border border-border-default bg-surface-card px-2 text-sm text-text-primary" value={policy.mode} disabled={busy === policy.workflow} onChange={(event) => void update(policy, event.target.value as AutomationMode)} aria-label={`${policy.label} mode`}><option value="disabled">Disabled</option><option value="recommend">Recommend</option><option value="auto">Auto</option></select></label><Button size="sm" variant="secondary" onClick={() => void togglePause(policy)} isLoading={busy === policy.workflow}>{policy.isPaused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}{policy.isPaused ? 'Resume' : 'Pause'}</Button></div><div className="mt-4 grid grid-cols-3 gap-2"><label className="text-[11px] text-text-secondary">Max pickup ETA<input className="mt-1 h-8 w-full rounded-control border border-border-default px-2 text-sm text-text-primary" type="number" min="1" max="240" defaultValue={policy.maxPickupEtaMinutes} onBlur={(event) => void update({ ...policy, maxPickupEtaMinutes: Number(event.target.value) }, policy.mode)} aria-label={`${policy.label} maximum pickup ETA in minutes`} /></label><label className="text-[11px] text-text-secondary">Max active orders<input className="mt-1 h-8 w-full rounded-control border border-border-default px-2 text-sm text-text-primary" type="number" min="1" max="20" defaultValue={policy.maxActiveOrders} onBlur={(event) => void update({ ...policy, maxActiveOrders: Number(event.target.value) }, policy.mode)} aria-label={`${policy.label} maximum active orders`} /></label><label className="text-[11px] text-text-secondary">Location freshness<input className="mt-1 h-8 w-full rounded-control border border-border-default px-2 text-sm text-text-primary" type="number" min="30" max="3600" defaultValue={policy.locationFreshnessSeconds} onBlur={(event) => void update({ ...policy, locationFreshnessSeconds: Number(event.target.value) }, policy.mode)} aria-label={`${policy.label} location freshness in seconds`} /></label></div><p className="mt-4 text-[11px] text-text-tertiary">Retries: {policy.maxRetries} · Updated {new Date(policy.updatedAt).toLocaleString()}</p></Card>)}</div>
    <Card className="mt-5" padding="lg"><div className="flex items-center gap-2"><Clock3 size={18} className="text-brand-primary" aria-hidden="true" /><div><h2 className="font-semibold text-text-primary">Execution history</h2><p className="mt-1 text-xs text-text-secondary">Idempotent event outcomes and failure state.</p></div></div>{center.data.runs.length === 0 ? <p className="mt-5 text-sm text-text-secondary">No automation executions recorded.</p> : <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><caption className="sr-only">Automation execution history</caption><thead><tr className="border-b border-border-default text-text-secondary"><th className="px-3 py-2 font-semibold">Workflow</th><th className="px-3 py-2 font-semibold">Trigger reason</th><th className="px-3 py-2 font-semibold">Mode</th><th className="px-3 py-2 font-semibold">Outcome</th><th className="px-3 py-2 font-semibold">Attempts</th><th className="px-3 py-2 font-semibold">Created</th></tr></thead><tbody>{center.data.runs.map((run) => <tr key={run.id} className="border-b border-border-subtle align-top last:border-0"><td className="px-3 py-3 font-semibold text-text-primary">{run.label}<div className="mt-1 font-normal text-text-tertiary">{run.eventKey}</div></td><td className="max-w-sm px-3 py-3 text-text-secondary">{run.triggerReason}{run.errorMessage && <div className="mt-1 text-status-danger">{run.errorMessage}</div>}</td><td className="px-3 py-3 capitalize text-text-secondary">{run.mode}</td><td className="px-3 py-3"><span className="inline-flex items-center gap-1 font-semibold capitalize text-text-primary">{run.status === 'succeeded' ? <CheckCircle2 size={14} className="text-status-success" aria-hidden="true" /> : run.status === 'failed' || run.status === 'dead_letter' ? <ShieldAlert size={14} className="text-status-danger" aria-hidden="true" /> : null}{run.status.replace('_', ' ')}</span></td><td className="px-3 py-3 text-text-secondary">{run.attempt}/{run.maxRetries}</td><td className="px-3 py-3 text-text-secondary">{new Date(run.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>}</Card>
    <Modal isOpen={confirmEmergencyStop} onClose={() => setConfirmEmergencyStop(false)} title="Confirm emergency stop">
      <p className="text-sm leading-6 text-text-secondary">This will pause every configured automation workflow for this workspace. New automation runs will stop until workflows are resumed.</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={() => setConfirmEmergencyStop(false)}>Cancel</Button>
        <Button variant="danger" onClick={() => { setConfirmEmergencyStop(false); void emergencyStop() }}>Pause all workflows</Button>
      </div>
    </Modal>
  </section>
}
