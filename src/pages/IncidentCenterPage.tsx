import { AlertCircle, Check, RefreshCw, ShieldAlert, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { InlineNotice } from '../components/ui/InlineNotice'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import { useAuth } from '../auth/useAuth'
import type { OperationalIncident, OperationalIncidentSeverity } from '../types/dispatch'

const severityClasses: Record<OperationalIncidentSeverity, string> = {
  low: 'bg-surface-muted text-text-secondary',
  medium: 'bg-status-warning-surface text-status-warning',
  high: 'bg-status-danger-surface text-status-danger',
  critical: 'bg-status-danger text-white',
}

const actionLabels: Record<string, string> = {
  wait_monitor: 'Wait and monitor',
  contact_driver: 'Contact driver',
  reassign_unpicked: 'Reassign unpicked order',
  prioritize_urgent: 'Prioritize urgent delivery',
  recalculate_route: 'Recalculate route',
  escalate_dispatcher: 'Escalate to dispatcher',
}

export function IncidentCenterPage() {
  const [notice, setNotice] = useState<string | null>(null)
  const { csrfToken } = useAuth()
  const load = useCallback(() => appServices.incidents.list(), [])
  const incidents = useServiceResource('operational-incidents', load)
  const decide = async (incident: OperationalIncident, recommendationId: string, decision: 'approve' | 'reject') => {
    try {
      if (!csrfToken) { setNotice('Your session is not ready for this command. Please sign in again.'); return }
      await appServices.incidents.decide(incident.id, recommendationId, decision, csrfToken)
      setNotice(decision === 'approve' ? 'Recovery decision approved and recorded. No automatic reassignment was performed.' : 'Recovery recommendation rejected and recorded.')
      void incidents.reload()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Recovery decision could not be recorded.')
    }
  }
  const scan = async () => {
    try {
      if (!csrfToken) { setNotice('Your session is not ready for this command. Please sign in again.'); return }
      await appServices.incidents.scan(csrfToken)
      setNotice('Incident scan completed. Duplicate active alerts were suppressed.')
      void incidents.reload()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Incident scan failed.') }
  }
  if (incidents.loading) return <PageLoadingSkeleton rows={3} />
  if (incidents.error) return <ErrorState message={incidents.error.message} onRetry={() => void incidents.reload()} />
  const active = incidents.data ?? []
  return <section aria-labelledby="incident-center-title">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 id="incident-center-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">Operations Incident Center</h1><p className="mt-2 text-[13px] text-text-secondary">Review disruptions, their evidence, and controlled recovery recommendations.</p></div><Button variant="secondary" onClick={() => void scan()}><RefreshCw size={16} aria-hidden="true" />Run incident scan</Button></header>
    {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}
    {active.length === 0 ? <Card className="mt-[18px]"><div className="flex items-center gap-3"><ShieldAlert className="text-status-online" size={22} aria-hidden="true" /><div><h2 className="font-semibold text-text-primary">No active incidents</h2><p className="mt-1 text-sm text-text-secondary">The latest scan found no actionable disruption.</p></div></div></Card> : <div className="mt-[18px] grid gap-4">{active.map((incident) => <IncidentCard key={incident.id} incident={incident} onDecision={decide} />)}</div>}
  </section>
}

function IncidentCard({ incident, onDecision }: { incident: OperationalIncident; onDecision: (incident: OperationalIncident, recommendationId: string, decision: 'approve' | 'reject') => void }) {
  return <Card padding="lg"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><div className="mt-0.5 rounded-control bg-status-danger-surface p-2 text-status-danger"><AlertCircle size={18} aria-hidden="true" /></div><div><h2 className="font-semibold text-text-primary">{incident.title}</h2><p className="mt-1 text-xs text-text-secondary">{incident.driver?.name ?? 'Operations'}{incident.order ? ` · ${incident.order.referenceCode}` : ''}</p></div></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${severityClasses[incident.severity]}`}>{incident.severity}</span></div><div className="mt-4 grid gap-3 md:grid-cols-2"><div className="rounded-control bg-surface-muted p-3"><p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Why this was detected</p><p className="mt-1 text-sm leading-6 text-text-primary">{incident.explanation}</p></div><div className="rounded-control bg-surface-muted p-3"><p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Likely impact</p><p className="mt-1 text-sm leading-6 text-text-primary">{incident.impactEstimate ?? 'Impact is not quantifiable from current data.'}</p></div></div><div className="mt-5"><h3 className="text-sm font-bold text-text-primary">Recommended actions</h3><div className="mt-3 grid gap-2">{incident.recommendations.map((recommendation) => <div key={recommendation.id} className="flex flex-wrap items-center gap-3 rounded-control border border-border-default p-3"><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-text-primary">{actionLabels[recommendation.action] ?? recommendation.action}</p><p className="mt-1 text-xs leading-5 text-text-secondary">{recommendation.reason}</p></div>{recommendation.status === 'proposed' ? <div className="flex gap-2"><Button size="sm" onClick={() => onDecision(incident, recommendation.id, 'approve')}><Check size={14} aria-hidden="true" />Approve</Button><Button size="sm" variant="secondary" onClick={() => onDecision(incident, recommendation.id, 'reject')}><X size={14} aria-hidden="true" />Reject</Button></div> : <span className="text-xs font-semibold uppercase text-text-secondary">{recommendation.status}</span>}</div>)}</div></div></Card>
}
