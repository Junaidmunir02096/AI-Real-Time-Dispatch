import { AlertTriangle, Check, RefreshCw, ShieldCheck } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { InlineNotice } from '../components/ui/InlineNotice'
import { useServiceResource } from '../hooks/useServiceResource'
import { appServices } from '../services'
import { useAuth } from '../auth/useAuth'
import type { DelayRiskLevel, DelayRiskPrediction } from '../types/dispatch'

const riskClasses: Record<DelayRiskLevel, string> = {
  low: 'bg-status-online-surface text-status-online',
  medium: 'bg-status-warning-surface text-status-warning',
  high: 'bg-status-danger-surface text-status-danger',
  unavailable: 'bg-surface-muted text-text-secondary',
}

export function DelayRiskPage() {
  const [notice, setNotice] = useState<string | null>(null)
  const { csrfToken } = useAuth()
  const load = useCallback(() => appServices.delayRisks.list(), [])
  const risks = useServiceResource('delay-risk-predictions', load)
  const scan = async () => {
    try {
      if (!csrfToken) { setNotice('Your session is not ready for this command. Please sign in again.'); return }
      await appServices.delayRisks.scan(csrfToken)
      setNotice('Delay-risk scan completed. Cooldown rules suppress repeated warnings.')
      void risks.reload()
    }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Delay-risk scan failed.') }
  }
  const acknowledge = async (predictionId: string) => {
    try {
      if (!csrfToken) { setNotice('Your session is not ready for this command. Please sign in again.'); return }
      await appServices.delayRisks.acknowledge(predictionId, csrfToken)
      setNotice('Risk acknowledged and recorded.')
      void risks.reload()
    }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Risk acknowledgement failed.') }
  }
  if (risks.loading) return <PageLoadingSkeleton rows={3} />
  if (risks.error) return <ErrorState message={risks.error.message} onRetry={() => void risks.reload()} />
  const predictions = risks.data ?? []
  return <section aria-labelledby="delay-risk-title">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 id="delay-risk-title" className="text-[27px] font-bold leading-tight tracking-tight text-text-primary">At-Risk Deliveries</h1><p className="mt-2 text-[13px] text-text-secondary">Transparent deadline rules identify deliveries that need operational attention. This view does not claim trained ML confidence.</p></div>
      <Button variant="secondary" onClick={() => void scan()}><RefreshCw size={16} aria-hidden="true" />Run risk scan</Button>
    </header>
    {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}
    {predictions.length === 0 ? <Card className="mt-[18px]"><div className="flex items-center gap-3"><ShieldCheck className="text-status-online" size={22} aria-hidden="true" /><div><h2 className="font-semibold text-text-primary">No active predictions</h2><p className="mt-1 text-sm text-text-secondary">Run a scan when active deliveries have valid deadlines and estimates.</p></div></div></Card> : <div className="mt-[18px] grid gap-4">{predictions.map((prediction) => <RiskCard key={prediction.id} prediction={prediction} onAcknowledge={acknowledge} />)}</div>}
  </section>
}

function RiskCard({ prediction, onAcknowledge }: { prediction: DelayRiskPrediction; onAcknowledge: (id: string) => void }) {
  return <Card padding="lg"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><div className={`mt-0.5 rounded-control p-2 ${riskClasses[prediction.riskLevel]}`}><AlertTriangle size={18} aria-hidden="true" /></div><div><h2 className="font-semibold text-text-primary">{prediction.referenceCode}</h2><p className="mt-1 text-xs text-text-secondary">Deadline: {prediction.deadlineAt ? new Date(prediction.deadlineAt).toLocaleString() : 'Unavailable'} · Forecast: {prediction.forecastDeliveryAt ? new Date(prediction.forecastDeliveryAt).toLocaleString() : 'Unavailable'}</p></div></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${riskClasses[prediction.riskLevel]}`}>{prediction.riskLevel} risk</span></div><div className="mt-4 grid gap-3 md:grid-cols-2"><div className="rounded-control bg-surface-muted p-3"><p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Explanation</p><p className="mt-1 text-sm leading-6 text-text-primary">{prediction.explanation}</p></div><div className="rounded-control bg-surface-muted p-3"><p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Suggested action</p><p className="mt-1 text-sm leading-6 text-text-primary">{prediction.suggestedAction}</p></div></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-text-secondary"><span>Method: {prediction.method} · Predicted {new Date(prediction.predictionAt).toLocaleString()}</span>{prediction.acknowledgedAt ? <span className="font-semibold text-status-online">Acknowledged</span> : <Button size="sm" onClick={() => onAcknowledge(prediction.id)}><Check size={14} aria-hidden="true" />Acknowledge</Button>}</div></Card>
}
