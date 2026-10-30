import { environment } from '../config/environment'
import { isRecord } from './browser-api'

export interface PublicTrackingRecord {
  deliveredAt: string | null
  eta: { available: boolean; label: string; promisedDeliveryAt: string | null }
  lastUpdatedAt: string
  organizationName: string
  referenceCode: string
  status: string
  statusLabel: string
  timeline: readonly { occurredAt: string; isCurrent: boolean; type: string }[]
}

const apiBaseUrl = environment.apiBaseUrl.replace(/\/$/, '')

const parseRecord = (value: unknown): PublicTrackingRecord => {
  if (!isRecord(value) || typeof value.organizationName !== 'string' || typeof value.referenceCode !== 'string' || typeof value.status !== 'string' || typeof value.statusLabel !== 'string' || typeof value.lastUpdatedAt !== 'string' || !Array.isArray(value.timeline) || !isRecord(value.eta)) {
    throw new Error('The tracking service returned an invalid response.')
  }
  return {
    deliveredAt: typeof value.deliveredAt === 'string' ? value.deliveredAt : null,
    eta: {
      available: value.eta.available === true,
      label: typeof value.eta.label === 'string' ? value.eta.label : 'Estimated delivery time is unavailable.',
      promisedDeliveryAt: typeof value.eta.promisedDeliveryAt === 'string' ? value.eta.promisedDeliveryAt : null,
    },
    lastUpdatedAt: value.lastUpdatedAt,
    organizationName: value.organizationName,
    referenceCode: value.referenceCode,
    status: value.status,
    statusLabel: value.statusLabel,
    timeline: value.timeline.flatMap((item) => {
      if (!isRecord(item) || typeof item.occurredAt !== 'string' || typeof item.type !== 'string') return []
      return [{ occurredAt: item.occurredAt, isCurrent: item.isCurrent === true, type: item.type }]
    }),
  }
}

export async function getPublicTracking(token: string, signal?: AbortSignal) {
  const response = await fetch(`${apiBaseUrl}/public-tracking/${encodeURIComponent(token)}`, { signal })
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = isRecord(body) && isRecord(body.error) ? body.error : null
    throw new Error(typeof error?.message === 'string' ? error.message : 'This tracking link is invalid or no longer available.')
  }
  if (!isRecord(body) || !('data' in body)) throw new Error('The tracking service returned an invalid response.')
  return parseRecord(body.data)
}
