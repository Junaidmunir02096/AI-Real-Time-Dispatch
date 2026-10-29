import { env } from '../config/env.js'
import { checkDatabaseConnection } from '../repositories/health.repository.js'

export interface DatabaseHealth {
  latencyMilliseconds: number
  status: 'up' | 'down'
}

export interface HealthStatus {
  database: DatabaseHealth
  environment: typeof env.NODE_ENV
  service: 'dispatchiq-api'
  status: 'ok' | 'degraded'
  timestamp: string
  uptimeSeconds: number
}

export async function getHealthStatus(): Promise<HealthStatus> {
  const startedAt = process.hrtime.bigint()

  try {
    await checkDatabaseConnection()
    const latencyMilliseconds = Number(process.hrtime.bigint() - startedAt) / 1_000_000

    return {
      database: { status: 'up', latencyMilliseconds: Number(latencyMilliseconds.toFixed(2)) },
      environment: env.NODE_ENV,
      service: 'dispatchiq-api',
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
    }
  } catch {
    return {
      database: { status: 'down', latencyMilliseconds: 0 },
      environment: env.NODE_ENV,
      service: 'dispatchiq-api',
      status: 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
    }
  }
}
