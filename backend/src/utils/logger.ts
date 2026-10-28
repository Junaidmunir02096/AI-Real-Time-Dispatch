import { env } from '../config/env.js'

type LogLevel = 'debug' | 'info' | 'warn' | 'error'
type LogContext = Readonly<Record<string, unknown>>

const priorities: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
}

const serializeError = (error: unknown) => {
  if (!(error instanceof Error)) return error
  return {
    name: error.name,
    message: error.message,
    ...(env.NODE_ENV === 'development' && error.stack ? { stack: error.stack } : {}),
  }
}

const write = (level: LogLevel, message: string, context: LogContext = {}) => {
  if (priorities[level] < priorities[env.LOG_LEVEL]) return

  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...context,
  })

  if (level === 'error') console.error(entry)
  else if (level === 'warn') console.warn(entry)
  else console.log(entry)
}

export const logger = {
  debug: (message: string, context?: LogContext) => write('debug', message, context),
  info: (message: string, context?: LogContext) => write('info', message, context),
  warn: (message: string, context?: LogContext) => write('warn', message, context),
  error: (message: string, error?: unknown, context: LogContext = {}) => write('error', message, { ...context, ...(error === undefined ? {} : { error: serializeError(error) }) }),
}
