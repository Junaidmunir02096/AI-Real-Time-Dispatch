export const DELAY_RISK_METHOD = 'rule-based-deadline-v1'

export type DelayRiskLevel = 'low' | 'medium' | 'high' | 'unavailable'

export interface DelayRiskInput {
  orderId: string
  referenceCode: string
  status: string
  deadlineAt: Date | null
  estimatedDeliveryMinutes: number | null
  now: Date
  method?: string
}

export interface DelayRiskResult {
  orderId: string
  referenceCode: string
  riskLevel: DelayRiskLevel
  deadlineAt: Date | null
  forecastDeliveryAt: Date | null
  explanation: string
  suggestedAction: string
  method: string
}

export function predictDelayRisk(input: DelayRiskInput): DelayRiskResult {
  if (!input.deadlineAt || !Number.isFinite(input.deadlineAt.getTime()) || !Number.isFinite(input.now.getTime()) || input.estimatedDeliveryMinutes === null || !Number.isFinite(input.estimatedDeliveryMinutes) || input.estimatedDeliveryMinutes < 0) {
    return {
      orderId: input.orderId,
      referenceCode: input.referenceCode,
      riskLevel: 'unavailable',
      deadlineAt: input.deadlineAt,
      forecastDeliveryAt: null,
      explanation: 'A valid promised deadline and remaining delivery estimate are required; no risk level is inferred.',
      suggestedAction: 'Collect a valid deadline and ETA before alerting on delay risk.',
      method: DELAY_RISK_METHOD,
    }
  }
  const forecastDeliveryAt = new Date(input.now.getTime() + input.estimatedDeliveryMinutes * 60_000)
  const slackMinutes = (input.deadlineAt.getTime() - forecastDeliveryAt.getTime()) / 60_000
  const riskLevel: DelayRiskLevel = slackMinutes < 0 ? 'high' : slackMinutes <= 30 ? 'medium' : 'low'
  const explanation = riskLevel === 'high'
    ? `The current delivery estimate is ${Math.round(Math.abs(slackMinutes))} minutes beyond the promised deadline.`
    : riskLevel === 'medium'
      ? `Only ${Math.max(0, Math.round(slackMinutes))} minutes of deadline buffer remain after the current delivery estimate.`
      : `The current delivery estimate retains approximately ${Math.round(slackMinutes)} minutes of deadline buffer.`
  const suggestedAction = riskLevel === 'high'
    ? 'Escalate to the dispatcher and review a safe recovery recommendation.'
    : riskLevel === 'medium'
      ? 'Monitor the delivery closely and review the route or driver status.'
      : 'Continue monitoring; no intervention is indicated by this rule.'
  const method = input.method ?? DELAY_RISK_METHOD
  return { orderId: input.orderId, referenceCode: input.referenceCode, riskLevel, deadlineAt: input.deadlineAt, forecastDeliveryAt, explanation, suggestedAction, method }
}
