import { createApp } from './app.js'
import { env } from './config/env.js'
import { disconnectDatabase } from './database/prisma.js'
import { logger } from './utils/logger.js'

const app = createApp()
const server = app.listen(env.PORT, env.HOST, () => {
  logger.info('DispatchIQ API started', {
    environment: env.NODE_ENV,
    host: env.HOST,
    port: env.PORT,
  })
})

let isShuttingDown = false

const shutdown = (reason: string, exitCode: number) => {
  if (isShuttingDown) return
  isShuttingDown = true

  logger.info('DispatchIQ API shutting down', { reason })

  const forceShutdownTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out', undefined, { reason })
    server.closeAllConnections()
    process.exit(1)
  }, env.SHUTDOWN_TIMEOUT_MS)
  forceShutdownTimer.unref()

  server.close((error) => {
    clearTimeout(forceShutdownTimer)

    void disconnectDatabase().finally(() => {
      if (error) {
        logger.error('HTTP server failed to close cleanly', error, { reason })
        process.exit(1)
      }

      logger.info('DispatchIQ API stopped', { reason })
      process.exit(exitCode)
    })
  })

  server.closeIdleConnections()
}

process.once('SIGINT', () => shutdown('SIGINT', 0))
process.once('SIGTERM', () => shutdown('SIGTERM', 0))

process.on('unhandledRejection', (error) => {
  logger.error('Unhandled promise rejection', error)
  shutdown('unhandledRejection', 1)
})

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', error)
  shutdown('uncaughtException', 1)
})
