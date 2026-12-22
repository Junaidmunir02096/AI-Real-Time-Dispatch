import { Info, Scale, Timer } from 'lucide-react'
import { describePolicyReason } from '../../lib/dispatch-policy'
import { cn } from '../../lib/cn'
import type { DispatchPolicyCandidate, DispatchPolicyRanking, DispatchRecommendation } from '../../types/dispatch'
import { StatusBadge } from '../ui/StatusBadge'

interface PolicyComparisonProps {
  recommendation: DispatchRecommendation
}

interface MetricsProps {
  candidate: DispatchPolicyCandidate
}

function PolicyMetrics({ candidate }: MetricsProps) {
  const workload = `${candidate.activeOrderCount} of ${candidate.capacity} active orders`
  return (
    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
      <div>
        <dt className="text-text-secondary">Pickup ETA</dt>
        <dd className="mt-0.5 font-semibold text-text-primary">{candidate.pickupEtaMinutes} min</dd>
      </div>
      <div>
        <dt className="text-text-secondary">Distance</dt>
        <dd className="mt-0.5 font-semibold text-text-primary">{candidate.distanceKm.toFixed(1)} km</dd>
      </div>
      <div>
        <dt className="text-text-secondary">Workload</dt>
        <dd className="mt-0.5 font-semibold text-text-primary">{workload}</dd>
      </div>
      <div>
        <dt className="text-text-secondary">DispatchIQ score</dt>
        <dd className="mt-0.5 font-semibold text-text-primary">
          {candidate.score} <span className="font-normal text-text-secondary">(lower is better)</span>
        </dd>
      </div>
    </dl>
  )
}

interface PolicyCardProps {
  ranking: DispatchPolicyRanking
  isApprovedPolicy: boolean
  isAgreement: boolean
}

function PolicyCard({ ranking, isApprovedPolicy, isAgreement }: PolicyCardProps) {
  const candidate = ranking.candidates[0]
  return (
    <article
      aria-labelledby={`policy-${ranking.policyVersion}`}
      className={cn(
        'rounded-control border p-3.5',
        isApprovedPolicy ? 'border-status-success/30 bg-status-success-surface' : 'border-border-default bg-surface-muted',
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`policy-${ranking.policyVersion}`} className="text-[12px] font-bold text-text-primary">
            {ranking.policyLabel}
          </h3>
          <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-text-secondary">
            {ranking.policyVersion}
          </p>
        </div>
        {isApprovedPolicy ? (
          <StatusBadge tone="success" className="!min-h-5 !px-2 !text-[9px]">
            Approved policy
          </StatusBadge>
        ) : (
          <StatusBadge tone="neutral" className="!min-h-5 !px-2 !text-[9px]">
            Comparison only
          </StatusBadge>
        )}
      </header>

      {candidate ? (
        <>
          <p className="mt-2.5 truncate text-[13px] font-semibold text-text-primary">{candidate.driverName}</p>
          <p className="mt-0.5 text-[10px] text-text-secondary">
            {isApprovedPolicy
              ? 'Ranks by pickup ETA plus five minutes per active order.'
              : 'Ranks by pickup ETA only. Never bypasses an eligibility gate.'}
          </p>
          <PolicyMetrics candidate={candidate} />
          {isAgreement && (
            <p className="mt-2.5 flex items-center gap-1.5 text-[10px] font-medium text-status-success">
              <Info size={12} aria-hidden="true" />
              Same driver as the other policy
            </p>
          )}
        </>
      ) : (
        <p className="mt-2.5 text-[11px] text-text-secondary">No driver satisfies this policy for the current order.</p>
      )}
    </article>
  )
}

export function PolicyComparison({ recommendation }: PolicyComparisonProps) {
  const { nearestEligible, workloadAware } = recommendation.policies
  const nearestTop = nearestEligible.candidates[0]
  const workloadTop = workloadAware.candidates[0]
  const isAgreement = Boolean(nearestTop && workloadTop && nearestTop.driverId === workloadTop.driverId)
  const excluded = recommendation.ineligibleDrivers

  return (
    <section className="mt-5" aria-labelledby="policy-comparison-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="policy-comparison-title" className="flex items-center gap-1.5 text-sm font-bold text-text-primary">
          <Scale size={15} className="text-brand-primary" aria-hidden="true" />
          Policy comparison
        </h2>
        <span className="text-[10px] text-text-secondary">Same snapshot · same eligibility gates</span>
      </div>
      <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-text-secondary">
        <Timer size={13} className="mt-0.5 shrink-0 text-text-placeholder" aria-hidden="true" />
        DispatchIQ approval always uses the Workload-Aware ranking. Nearest Eligible is a baseline shown for comparison
        only.
      </p>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <PolicyCard ranking={workloadAware} isApprovedPolicy isAgreement={isAgreement} />
        <PolicyCard ranking={nearestEligible} isApprovedPolicy={false} isAgreement={isAgreement} />
      </div>

      {!isAgreement && nearestTop && workloadTop && (
        <p className="mt-2.5 rounded-control bg-surface-info px-3 py-2 text-[11px] leading-relaxed text-text-secondary">
          The policies disagree for this order. Nearest Eligible would pick{' '}
          <strong className="font-semibold text-text-primary">{nearestTop.driverName}</strong>; DispatchIQ balances
          workload and picks <strong className="font-semibold text-text-primary">{workloadTop.driverName}</strong>.
        </p>
      )}

      {excluded.length > 0 && (
        <details className="mt-3 rounded-control border border-border-default bg-surface-card px-3 py-2">
          <summary className="cursor-pointer text-[11px] font-semibold text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
            {excluded.length} driver{excluded.length === 1 ? '' : 's'} excluded by hard gates
          </summary>
          <ul className="mt-2 space-y-1.5">
            {excluded.map((driver) => (
              <li key={driver.driverId} className="text-[11px] leading-relaxed text-text-secondary">
                <span className="font-semibold text-text-primary">{driver.driverName}</span>
                {' — '}
                {driver.reasons.map((reason) => describePolicyReason(reason).title).join(', ')}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
