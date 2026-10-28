import { env } from '../config/env.js'

export interface HealthStatus {
  environment: typeof env.NODE_ENV
  service: 'dispatchiq-api'
  status: 'ok'
  timestamp: string
  uptimeSeconds: number
}

export function getHealthStatus(): HealthStatus {
  return {
    environment: env.NODE_ENV,
    service: 'dispatchiq-api',
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Number(process.uptime().toFixed(2)),
  }
}
