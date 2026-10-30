import { createHash } from 'node:crypto'
import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { OrderPriority, OrderStatus, OrderImportStatus } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { createImportJob, listImportJobs } from '../repositories/import.repository.js'
import { parseCsv } from '../utils/csv.js'
import type { AuthenticationContext } from '../types/auth.js'
import type { DuplicatePolicy } from '../validators/import.validators.js'

const requiredHeaders = ['reference_code', 'customer_name', 'pickup_label', 'dropoff_label', 'estimated_delivery_minutes'] as const
const optionalHeaders = ['external_reference', 'priority', 'promised_delivery_at'] as const
const maxRows = 10_000

interface ValidImportRow {
  customerName: string
  estimatedDeliveryMinutes: number
  externalReference: string | null
  pickupLabel: string
  dropoffLabel: string
  priority: OrderPriority
  promisedDeliveryAt: Date | null
  referenceCode: string
}

function validateRows(csv: string) {
  let parsed: ReturnType<typeof parseCsv>
  try { parsed = parseCsv(csv) } catch (error) { throw new AppError({ code: 'CSV_INVALID', message: error instanceof Error ? error.message : 'CSV could not be parsed.', statusCode: 422 }) }
  if (parsed.rows.length > maxRows) throw new AppError({ code: 'CSV_TOO_LARGE', message: `CSV cannot contain more than ${maxRows} data rows.`, statusCode: 422 })
  const missing = requiredHeaders.filter((header) => !parsed.headers.includes(header))
  if (missing.length > 0) throw new AppError({ code: 'CSV_HEADERS_INVALID', message: `CSV is missing required columns: ${missing.join(', ')}.`, statusCode: 422 })
  const allowed = new Set<string>([...requiredHeaders, ...optionalHeaders])
  const unexpected = parsed.headers.filter((header) => !allowed.has(header))
  if (unexpected.length > 0) throw new AppError({ code: 'CSV_HEADERS_INVALID', message: `CSV contains unsupported columns: ${unexpected.join(', ')}.`, statusCode: 422 })
  const valid: ValidImportRow[] = []
  const errors: { line: number; errors: string[] }[] = []
  const seenReferences = new Set<string>()
  for (const row of parsed.rows) {
    const get = (header: string) => row.values[header] ?? ''
    const rowErrors: string[] = []
    const referenceCode = get('reference_code')
    const priority = get('priority').toLowerCase() || 'normal'
    const duration = Number(get('estimated_delivery_minutes'))
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/.test(referenceCode)) rowErrors.push('reference_code must be 2-40 safe characters.')
    if (seenReferences.has(referenceCode)) rowErrors.push('reference_code is duplicated within this file.')
    if (!get('customer_name')) rowErrors.push('customer_name is required.')
    if (!get('pickup_label')) rowErrors.push('pickup_label is required.')
    if (!get('dropoff_label')) rowErrors.push('dropoff_label is required.')
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) rowErrors.push('estimated_delivery_minutes must be an integer from 1 to 1440.')
    if (!['normal', 'high', 'urgent'].includes(priority)) rowErrors.push('priority must be normal, high, or urgent.')
    const promised = get('promised_delivery_at') ? new Date(get('promised_delivery_at')) : null
    if (promised && Number.isNaN(promised.getTime())) rowErrors.push('promised_delivery_at must be a valid ISO timestamp.')
    if (rowErrors.length > 0) { errors.push({ line: row.line, errors: rowErrors }); continue }
    seenReferences.add(referenceCode)
    valid.push({ referenceCode, externalReference: get('external_reference') || null, customerName: get('customer_name'), pickupLabel: get('pickup_label'), dropoffLabel: get('dropoff_label'), estimatedDeliveryMinutes: duration, priority: priority === 'urgent' ? OrderPriority.URGENT : priority === 'high' ? OrderPriority.HIGH : OrderPriority.NORMAL, promisedDeliveryAt: promised })
  }
  return { valid, errors, totalRows: parsed.rows.length }
}

const sha256 = (csv: string) => createHash('sha256').update(csv, 'utf8').digest('hex')

export async function previewImport(context: AuthenticationContext, fileName: string, csv: string) {
  const result = validateRows(csv)
  const fileSha256 = sha256(csv)
  const job = await createImportJob(prisma, { organizationId: context.user.organization.id, createdByUserId: context.user.id, fileName: fileName || 'orders.csv', fileSha256, totalRows: result.totalRows, validRows: result.valid.length, invalidRows: result.errors.length, rejectedRows: result.errors.length })
  return { jobId: job.id, fileSha256, totalRows: result.totalRows, validRows: result.valid.length, invalidRows: result.errors.length, duplicateRows: 0, errors: result.errors, preview: result.valid.slice(0, 100).map((row) => ({ ...row, priority: row.priority.toLowerCase(), promisedDeliveryAt: row.promisedDeliveryAt?.toISOString() ?? null })) }
}

export async function confirmImport(context: AuthenticationContext, jobId: string, csv: string, csvSha256: string, duplicatePolicy: DuplicatePolicy, requestId: string) {
  if (sha256(csv) !== csvSha256) throw new AppError({ code: 'CSV_HASH_MISMATCH', message: 'The confirmation file does not match the preview.', statusCode: 409 })
  const job = await prisma.orderImportJob.findFirst({ where: { id: jobId, organizationId: context.user.organization.id } })
  if (!job) throw new AppError({ code: 'IMPORT_JOB_NOT_FOUND', message: 'Import job was not found.', statusCode: 404 })
  const result = validateRows(csv)
  const existing = await prisma.order.findMany({ where: { organizationId: context.user.organization.id, OR: [{ referenceCode: { in: result.valid.map((row) => row.referenceCode) } }, { externalReference: { in: result.valid.flatMap((row) => row.externalReference ? [row.externalReference] : []) } }] }, select: { referenceCode: true, externalReference: true } })
  const duplicates = new Set(existing.flatMap((row) => [row.referenceCode, row.externalReference].filter((value): value is string => Boolean(value))))
  if (duplicatePolicy === 'abort' && result.valid.some((row) => duplicates.has(row.referenceCode) || (row.externalReference ? duplicates.has(row.externalReference) : false))) throw new AppError({ code: 'IMPORT_DUPLICATES_FOUND', message: 'Duplicate orders were found. Choose skip to import only new rows.', statusCode: 409 })
  const toCreate = result.valid.filter((row) => !duplicates.has(row.referenceCode) && !(row.externalReference && duplicates.has(row.externalReference)))
  const skippedRows = result.valid.length - toCreate.length
  const imported = await prisma.$transaction(async (transaction) => {
    const created = await Promise.all(toCreate.map((row) => transaction.order.create({ data: { organizationId: context.user.organization.id, referenceCode: row.referenceCode, externalReference: row.externalReference, customerName: row.customerName, pickupLabel: row.pickupLabel, dropoffLabel: row.dropoffLabel, priority: row.priority, status: OrderStatus.UNASSIGNED, promisedDeliveryAt: row.promisedDeliveryAt, estimatedDeliveryMinutes: row.estimatedDeliveryMinutes, importJobId: job.id } })))
    await transaction.orderImportJob.update({ where: { id: job.id }, data: { status: OrderImportStatus.COMPLETED, duplicatePolicy, validRows: result.valid.length, invalidRows: result.errors.length, duplicateRows: skippedRows, importedRows: created.length, skippedRows, rejectedRows: result.errors.length, completedAt: new Date() } })
    await createAuditLog(transaction, { organizationId: context.user.organization.id, actorUserId: context.user.id, action: 'orders.imported', entityType: 'order_import_job', entityId: job.id, requestId, details: { importedRows: created.length, skippedRows, rejectedRows: result.errors.length } })
    return created.length
  })
  return { jobId, importedRows: imported, skippedRows, rejectedRows: result.errors.length, totalRows: result.totalRows }
}

export async function getImportHistory(context: AuthenticationContext, page: number, pageSize: number) {
  const [items, total] = await listImportJobs(prisma, context.user.organization.id, page, pageSize)
  return { items: items.map((item) => ({ id: item.id, fileName: item.fileName, status: item.status.toLowerCase(), duplicatePolicy: item.duplicatePolicy, totalRows: item.totalRows, importedRows: item.importedRows, skippedRows: item.skippedRows, rejectedRows: item.rejectedRows, createdAt: item.createdAt.toISOString(), completedAt: item.completedAt?.toISOString() ?? null })), total }
}

export function getTemplate() {
  return 'reference_code,external_reference,customer_name,pickup_label,dropoff_label,priority,estimated_delivery_minutes,promised_delivery_at\r\nDQ-1001,EXT-1001,Example Customer,Warehouse A,Customer Address,normal,30,2026-12-01T12:00:00Z\r\n'
}
