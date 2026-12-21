import 'dotenv/config'
import { z } from 'zod'

const isHttpOrigin = (value: string) => {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value
  } catch {
    return false
  }
}

const isPostgresUrl = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'postgresql:' || url.protocol === 'postgres:'
  } catch {
    return false
  }
}

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  TRUST_PROXY: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  CORS_ORIGINS: z.string().default('http://localhost:5173').transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean)).refine((origins) => origins.length > 0 && origins.every(isHttpOrigin), 'CORS_ORIGINS must contain valid comma-separated HTTP(S) origins without trailing paths.'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(10_000),
  DATABASE_URL: z.string().min(1).refine(isPostgresUrl, 'DATABASE_URL must be a valid PostgreSQL connection URL.'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30_000).default(5000),
  SESSION_COOKIE_NAME: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).default('dispatchiq_session'),
  SESSION_COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100).default(5),
  ORDER_IMPORT_MAX_BODY_BYTES: z.coerce.number().int().min(64 * 1024).max(2 * 1024 * 1024).default(1_250_000),
  POD_STORAGE_DIR: z.string().trim().min(1).default('./storage/private'),
  POD_MAX_FILE_BYTES: z.coerce.number().int().min(1024).max(5 * 1024 * 1024).default(5 * 1024 * 1024),
  LOCATIONIQ_API_KEY: z.string().trim().optional(),
  ALLOW_SIMULATION_ENDPOINTS: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  ML_SERVICE_URL: z.string().url().optional(),
  ML_SERVICE_TIMEOUT_MS: z.coerce.number().int().min(200).max(15_000).default(1500),
  COPILOT_PROVIDER_URL: z.string().url().optional(),
  COPILOT_PROVIDER_API_KEY: z.string().trim().min(1).optional(),
  COPILOT_MODEL: z.string().trim().min(1).max(120).default('dispatchiq-operations-copilot'),
  COPILOT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30_000).default(10_000),
  COPILOT_DAILY_REQUEST_LIMIT: z.coerce.number().int().min(1).max(1000).default(30),
  COPILOT_DAILY_COST_LIMIT_USD: z.coerce.number().positive().max(1000).default(1),
  COPILOT_INPUT_COST_PER_MILLION_USD: z.coerce.number().nonnegative().max(1000).default(0),
  COPILOT_OUTPUT_COST_PER_MILLION_USD: z.coerce.number().nonnegative().max(1000).default(0),
}).superRefine((configuration, context) => {
  if (configuration.NODE_ENV !== 'production') return

  const insecureOrigins = configuration.CORS_ORIGINS.filter((origin) => !origin.startsWith('https://'))
  if (insecureOrigins.length > 0) {
    context.addIssue({
      code: 'custom',
      path: ['CORS_ORIGINS'],
      message: 'Production CORS_ORIGINS must contain HTTPS origins only.',
    })
  }

  if (configuration.SESSION_COOKIE_SAME_SITE === 'none' && !configuration.TRUST_PROXY) {
    context.addIssue({
      code: 'custom',
      path: ['TRUST_PROXY'],
      message: 'TRUST_PROXY=true is required when using a cross-site session cookie behind a TLS-terminating proxy.',
    })
  }

  if ((configuration.COPILOT_PROVIDER_URL && !configuration.COPILOT_PROVIDER_API_KEY) || (!configuration.COPILOT_PROVIDER_URL && configuration.COPILOT_PROVIDER_API_KEY)) {
    context.addIssue({
      code: 'custom',
      path: ['COPILOT_PROVIDER_URL'],
      message: 'COPILOT_PROVIDER_URL and COPILOT_PROVIDER_API_KEY must be configured together.',
    })
  }

  if (configuration.COPILOT_PROVIDER_URL && !configuration.COPILOT_PROVIDER_URL.startsWith('https://')) {
    context.addIssue({
      code: 'custom',
      path: ['COPILOT_PROVIDER_URL'],
      message: 'Production COPILOT_PROVIDER_URL must use HTTPS.',
    })
  }
})

export type Environment = z.infer<typeof environmentSchema>

export function parseEnvironment(source: NodeJS.ProcessEnv): Environment {
  const result = environmentSchema.safeParse(source)

  if (!result.success) {
    const summary = result.error.issues.map((issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`).join('; ')
    throw new Error(`Invalid backend environment configuration: ${summary}`)
  }

  return result.data
}

export const env = parseEnvironment(process.env)
