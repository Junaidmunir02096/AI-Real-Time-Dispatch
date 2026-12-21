import { z } from 'zod'
import { logger } from '../utils/logger.js'

const mlEtaResponseSchema = z.object({
  predictedEtaMinutes: z.number().finite().positive(),
  lowerBoundMinutes: z.number().finite().nonnegative(),
  upperBoundMinutes: z.number().finite().positive(),
  baselineEtaMinutes: z.number().finite().positive(),
  modelVersion: z.string().min(1),
  featureSchemaVersion: z.string().min(1),
  topFactors: z.array(z.string()),
})

export interface MlEtaInput {
  distanceKm: number
  driverActiveOrders: number
  orderPriority: string
  hourOfDay: number
  isWeekend: boolean
  vehicleType: string
  fallbackMinutes: number | null
}

export interface MlEtaResult {
  estimatedDeliveryMinutes: number | null
  method: string
  modelVersion: string
  source: 'ml_service' | 'deterministic_fallback'
  interval?: { lowerMinutes: number; upperMinutes: number }
  topFactors?: readonly string[]
}

const priorityCode = (priority: string): 0 | 1 | 2 => {
  const normalized = priority.toLowerCase()
  if (normalized === 'urgent') return 2
  if (normalized === 'high') return 1
  return 0
}

const vehicleTypeCode = (vehicleType: string): 0 | 1 | 2 => {
  const normalized = vehicleType.toLowerCase()
  if (normalized.includes('truck')) return 2
  if (normalized.includes('van')) return 1
  return 0
}

export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return Math.max(0.5, 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

export async function predictEtaWithFallback(input: MlEtaInput): Promise<MlEtaResult> {
  const serviceUrl = process.env.ML_SERVICE_URL?.trim()
  const timeoutMs = Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 1500)
  const fallback: MlEtaResult = {
    estimatedDeliveryMinutes: input.fallbackMinutes,
    method: 'rule-based-deadline-v1',
    modelVersion: 'rule-based-deadline-v1',
    source: 'deterministic_fallback',
  }

  if (!serviceUrl || !Number.isFinite(input.distanceKm) || input.distanceKm <= 0) {
    return fallback
  }

  try {
    const response = await fetch(`${serviceUrl.replace(/\/$/, '')}/predict/eta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 1500),
      body: JSON.stringify({
        distance_km: Number(input.distanceKm.toFixed(2)),
        driver_active_orders: Math.max(0, Math.min(50, input.driverActiveOrders)),
        order_priority_code: priorityCode(input.orderPriority),
        hour_of_day: Math.max(0, Math.min(23, input.hourOfDay)),
        is_weekend: input.isWeekend ? 1 : 0,
        vehicle_type_code: vehicleTypeCode(input.vehicleType),
      }),
    })

    if (!response.ok) {
      logger.warn('ML ETA service returned non-OK status; using deterministic fallback', { status: response.status })
      return fallback
    }

    const parsed = mlEtaResponseSchema.safeParse(await response.json())
    if (!parsed.success) {
      logger.warn('ML ETA service response failed validation; using deterministic fallback')
      return fallback
    }

    return {
      estimatedDeliveryMinutes: Math.round(parsed.data.predictedEtaMinutes),
      method: parsed.data.modelVersion,
      modelVersion: parsed.data.modelVersion,
      source: 'ml_service',
      interval: { lowerMinutes: parsed.data.lowerBoundMinutes, upperMinutes: parsed.data.upperBoundMinutes },
      topFactors: parsed.data.topFactors,
    }
  } catch (error) {
    logger.warn('ML ETA service unavailable or timed out; using deterministic fallback', {
      reason: error instanceof Error ? error.message : 'unknown',
    })
    return fallback
  }
}
