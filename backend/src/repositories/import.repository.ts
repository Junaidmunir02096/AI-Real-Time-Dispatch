import type { DatabaseClient } from '../database/prisma.js'
import type { Prisma } from '../generated/prisma/client.js'

export function listImportJobs(database: DatabaseClient, organizationId: string, page: number, pageSize: number) {
  const where = { organizationId }
  return Promise.all([
    database.orderImportJob.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    database.orderImportJob.count({ where }),
  ])
}

export function createImportJob(database: DatabaseClient, data: Prisma.OrderImportJobUncheckedCreateInput) {
  return database.orderImportJob.create({ data })
}
