import { PrismaPg } from '@prisma/adapter-pg'
import { env } from '../config/env.js'
import { PrismaClient } from '../generated/prisma/client.js'
import type { Prisma } from '../generated/prisma/client.js'

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  max: env.DATABASE_POOL_MAX,
  connectionTimeoutMillis: env.DATABASE_CONNECTION_TIMEOUT_MS,
  idleTimeoutMillis: 300_000,
})

export const prisma = new PrismaClient({ adapter })
export type DatabaseClient = typeof prisma | Prisma.TransactionClient

export const connectDatabase = () => prisma.$connect()
export const disconnectDatabase = () => prisma.$disconnect()
