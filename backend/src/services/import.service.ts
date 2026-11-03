import { createHash, randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import { prisma, type DatabaseClient } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { DeliveryEventType, OrderImportStatus, OrderPriority, OrderStatus } from '../generated/prisma/enums.js'
import { createAuditLog } from '../repositories/audit.repository.js'
import { createImportJob, listImportJobs } from '../repositories/import.repository.js'
import type { AuthenticationContext } from '../types/auth.js'
import { parseCsv } from '../utils/csv.js'
import { hasPrismaErrorCode } from '../utils/prisma-error.js'
import type { DuplicatePolicy } from '../validators/import.validators.js'

const requiredHeaders = ['reference_code', 'customer_name', 'pickup_label', 'dropoff_label', 'estimated_delivery_minutes'] as const
const optionalHeaders = ['external_reference', 'pickup_latitude', 'pickup_longitude', 'dropoff_latitude', 'dropoff_longitude', 'priority', 'promised_delivery_at'] as const
const maxRows = 5_000
const hasControlCharacters = (value: string) => [...value].some((character) => {
  const code = character.charCodeAt(0)
  return code <= 31 || code === 127
})

interface ValidImportRow {
  customerName: string
  dropoffLabel: string
  dropoffLatitude: number | null
  dropoffLongitude: number | null
  estimatedDeliveryMinutes: number
  externalReference: string | null
  line: number
  pickupLabel: string
  pickupLatitude: number | null
  pickupLongitude: number | null
  priority: OrderPriority
  promisedDeliveryAt: Date | null
  referenceCode: string
}

interface DuplicateRow {
  externalReference: string | null
  line: number
  reason: 'duplicate_in_file' | 'existing_order'
  referenceCode: string
}

const sha256 = (csv: string) => createHash('sha256').update(csv, 'utf8').digest('hex')
const normalizeReference = (value: string) => value.trim().toUpperCase()

const parseCoordinate = (value: string, field: string, minimum: number, maximum: number, errors: string[]) => {
  if (!value) return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < minimum || parsed > maximum) {
    errors.push(`${field} must be a number from ${minimum} to ${maximum}.`)
    return null
  }
  return parsed
}

function validateRows(csv: string) {
  let parsed: ReturnType<typeof parseCsv>
  try {
    parsed = parseCsv(csv)
  } catch (error) {
    throw new AppError({ code: 'CSV_INVALID', message: error instanceof Error ? error.message : 'CSV could not be parsed.', statusCode: 422 })
  }
  if (parsed.rows.length > maxRows) throw new AppError({ code: 'CSV_TOO_LARGE', message: `CSV cannot contain more than ${maxRows} data rows.`, statusCode: 422 })

  const missing = requiredHeaders.filter((header) => !parsed.headers.includes(header))
  if (missing.length > 0) throw new AppError({ code: 'CSV_HEADERS_INVALID', message: `CSV is missing required columns: ${missing.join(', ')}.`, statusCode: 422 })
  const allowed = new Set<string>([...requiredHeaders, ...optionalHeaders])
  const unexpected = parsed.headers.filter((header) => !allowed.has(header))
  if (unexpected.length > 0) throw new AppError({ code: 'CSV_HEADERS_INVALID', message: `CSV contains unsupported columns: ${unexpected.join(', ')}.`, statusCode: 422 })

  const valid: ValidImportRow[] = []
  const errors: { line: number; errors: string[] }[] = []
  const fileDuplicates: DuplicateRow[] = []
  const seenReferences = new Set<string>()
  const seenExternalReferences = new Set<string>()

  for (const row of parsed.rows) {
    const get = (header: string) => row.values[header] ?? ''
    const rowErrors: string[] = []
    const referenceCode = normalizeReference(get('reference_code'))
    const externalReference = get('external_reference') ? normalizeReference(get('external_reference')) : null
    const customerName = get('customer_name')
    const pickupLabel = get('pickup_label')
    const dropoffLabel = get('dropoff_label')
    const priority = get('priority').toLowerCase() || 'normal'
    const duration = Number(get('estimated_delivery_minutes'))

    if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(referenceCode)) rowErrors.push('reference_code must be 2-40 letters, numbers, underscores, or hyphens.')
    if (externalReference && !/^[A-Z0-9][A-Z0-9_-]{1,79}$/.test(externalReference)) rowErrors.push('external_reference must be 2-80 letters, numbers, underscores, or hyphens.')
    if (customerName.length < 2 || customerName.length > 160 || hasControlCharacters(customerName)) rowErrors.push('customer_name must be 2-160 characters without control characters.')
    if (pickupLabel.length < 2 || pickupLabel.length > 240 || hasControlCharacters(pickupLabel)) rowErrors.push('pickup_label must be 2-240 characters without control characters.')
    if (dropoffLabel.length < 2 || dropoffLabel.length > 240 || hasControlCharacters(dropoffLabel)) rowErrors.push('dropoff_label must be 2-240 characters without control characters.')
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) rowErrors.push('estimated_delivery_minutes must be an integer from 1 to 1440.')
    if (!['normal', 'high', 'urgent'].includes(priority)) rowErrors.push('priority must be normal, high, or urgent.')

    const pickupLatitude = parseCoordinate(get('pickup_latitude'), 'pickup_latitude', -90, 90, rowErrors)
    const pickupLongitude = parseCoordinate(get('pickup_longitude'), 'pickup_longitude', -180, 180, rowErrors)
    const dropoffLatitude = parseCoordinate(get('dropoff_latitude'), 'dropoff_latitude', -90, 90, rowErrors)
    const dropoffLongitude = parseCoordinate(get('dropoff_longitude'), 'dropoff_longitude', -180, 180, rowErrors)
    if ((pickupLatitude === null) !== (pickupLongitude === null)) rowErrors.push('pickup_latitude and pickup_longitude must be provided together.')
    if ((dropoffLatitude === null) !== (dropoffLongitude === null)) rowErrors.push('dropoff_latitude and dropoff_longitude must be provided together.')

    const promisedValue = get('promised_delivery_at')
    const promisedDeliveryAt = promisedValue ? new Date(promisedValue) : null
    if (promisedDeliveryAt && Number.isNaN(promisedDeliveryAt.getTime())) rowErrors.push('promised_delivery_at must be a valid ISO timestamp.')

    if (rowErrors.length > 0) {
      errors.push({ line: row.line, errors: rowErrors })
      continue
    }

    if (seenReferences.has(referenceCode) || (externalReference !== null && seenExternalReferences.has(externalReference))) {
      fileDuplicates.push({ line: row.line, referenceCode, externalReference, reason: 'duplicate_in_file' })
      continue
    }
    seenReferences.add(referenceCode)
    if (externalReference) seenExternalReferences.add(externalReference)

    valid.push({
      line: row.line,
      referenceCode,
      externalReference,
      customerName,
      pickupLabel,
      pickupLatitude,
      pickupLongitude,
      dropoffLabel,
      dropoffLatitude,
      dropoffLongitude,
      estimatedDeliveryMinutes: duration,
      priority: priority === 'urgent' ? OrderPriority.URGENT : priority === 'high' ? OrderPriority.HIGH : OrderPriority.NORMAL,
      promisedDeliveryAt,
    })
  }

  return { valid, errors, fileDuplicates, totalRows: parsed.rows.length }
}

async function findExistingDuplicates(database: DatabaseClient, organizationId: string, rows: readonly ValidImportRow[]) {
  if (rows.length === 0) return { duplicates: [] as DuplicateRow[], importable: [] as ValidImportRow[] }
  const externalReferences = rows.flatMap((row) => row.externalReference ? [row.externalReference] : [])
  const existing = await database.order.findMany({
    where: {
      organizationId,
      OR: [
        { referenceCode: { in: rows.map((row) => row.referenceCode) } },
        ...(externalReferences.length > 0 ? [{ externalReference: { in: externalReferences } }] : []),
      ],
    },
    select: { referenceCode: true, externalReference: true },
  })
  const referenceCodes = new Set(existing.map((row) => row.referenceCode))
  const externalCodes = new Set(existing.flatMap((row) => row.externalReference ? [row.externalReference] : []))
  const duplicates = rows.filter((row) => referenceCodes.has(row.referenceCode) || (row.externalReference !== null && externalCodes.has(row.externalReference)))
    .map((row) => ({ line: row.line, referenceCode: row.referenceCode, externalReference: row.externalReference, reason: 'existing_order' as const }))
  const duplicateLines = new Set(duplicates.map((row) => row.line))
  return { duplicates, importable: rows.filter((row) => !duplicateLines.has(row.line)) }
}

export async function previewImport(context: AuthenticationContext, fileName: string, csv: string) {
  const result = validateRows(csv)
  const databaseDuplicates = await findExistingDuplicates(prisma, context.user.organization.id, result.valid)
  const duplicates = [...result.fileDuplicates, ...databaseDuplicates.duplicates]
  const fileSha256 = sha256(csv)
  const safeFileName = basename(fileName)
  const job = await createImportJob(prisma, {
    organizationId: context.user.organization.id,
    createdByUserId: context.user.id,
    fileName: safeFileName,
    fileSha256,
    totalRows: result.totalRows,
    validRows: databaseDuplicates.importable.length,
    invalidRows: result.errors.length,
    duplicateRows: duplicates.length,
    rejectedRows: result.errors.length,
  })
  const duplicateLines = new Set(duplicates.map((row) => row.line))
  return {
    jobId: job.id,
    fileSha256,
    totalRows: result.totalRows,
    validRows: databaseDuplicates.importable.length,
    invalidRows: result.errors.length,
    duplicateRows: duplicates.length,
    errors: result.errors,
    duplicates,
    preview: result.valid.slice(0, 100).map((row) => ({
      line: row.line,
      referenceCode: row.referenceCode,
      externalReference: row.externalReference,
      customerName: row.customerName,
      pickupLabel: row.pickupLabel,
      dropoffLabel: row.dropoffLabel,
      priority: row.priority.toLowerCase(),
      estimatedDeliveryMinutes: row.estimatedDeliveryMinutes,
      promisedDeliveryAt: row.promisedDeliveryAt?.toISOString() ?? null,
      duplicate: duplicateLines.has(row.line),
    })),
  }
}

export async function confirmImport(context: AuthenticationContext, jobId: string, csv: string, csvSha256: string, duplicatePolicy: DuplicatePolicy, requestId: string) {
  const actualHash = sha256(csv)
  if (actualHash !== csvSha256) throw new AppError({ code: 'CSV_HASH_MISMATCH', message: 'The confirmation file does not match the preview.', statusCode: 409 })
  const job = await prisma.orderImportJob.findFirst({ where: { id: jobId, organizationId: context.user.organization.id } })
  if (!job) throw new AppError({ code: 'IMPORT_JOB_NOT_FOUND', message: 'Import job was not found.', statusCode: 404 })
  if (job.status !== OrderImportStatus.PREVIEWED) throw new AppError({ code: 'IMPORT_JOB_ALREADY_FINALIZED', message: 'This import job has already been finalized.', statusCode: 409 })
  if (job.fileSha256 !== actualHash) throw new AppError({ code: 'CSV_HASH_MISMATCH', message: 'The confirmation file does not match the stored preview.', statusCode: 409 })

  const result = validateRows(csv)
  const databaseDuplicates = await findExistingDuplicates(prisma, context.user.organization.id, result.valid)
  const knownDuplicates = [...result.fileDuplicates, ...databaseDuplicates.duplicates]
  if (duplicatePolicy === 'abort' && knownDuplicates.length > 0) {
    await prisma.orderImportJob.update({
      where: { id: job.id },
      data: {
        status: OrderImportStatus.REJECTED,
        duplicatePolicy,
        validRows: databaseDuplicates.importable.length,
        invalidRows: result.errors.length,
        duplicateRows: knownDuplicates.length,
        rejectedRows: result.errors.length + knownDuplicates.length,
        completedAt: new Date(),
      },
    })
    throw new AppError({
      code: 'IMPORT_DUPLICATES_FOUND',
      message: 'Duplicate orders were found. The import was rejected by the selected duplicate policy.',
      statusCode: 409,
      details: knownDuplicates.slice(0, 100),
    })
  }

  const requestedAt = new Date()
  const candidates = databaseDuplicates.importable.map((row) => ({
    id: randomUUID(),
    organizationId: context.user.organization.id,
    referenceCode: row.referenceCode,
    externalReference: row.externalReference,
    customerName: row.customerName,
    pickupLabel: row.pickupLabel,
    pickupLatitude: row.pickupLatitude,
    pickupLongitude: row.pickupLongitude,
    dropoffLabel: row.dropoffLabel,
    dropoffLatitude: row.dropoffLatitude,
    dropoffLongitude: row.dropoffLongitude,
    priority: row.priority,
    status: OrderStatus.UNASSIGNED,
    requestedAt,
    promisedDeliveryAt: row.promisedDeliveryAt,
    estimatedDeliveryMinutes: row.estimatedDeliveryMinutes,
    importJobId: job.id,
  }))

  try {
    return await prisma.$transaction(async (transaction) => {
      await transaction.order.createMany({ data: candidates, skipDuplicates: duplicatePolicy === 'skip' })
      const created = await transaction.order.findMany({ where: { importJobId: job.id }, select: { id: true } })
      if (created.length > 0) {
        await transaction.deliveryEvent.createMany({
          data: created.map((order) => ({
            organizationId: context.user.organization.id,
            orderId: order.id,
            actorUserId: context.user.id,
            type: DeliveryEventType.ORDER_CREATED,
            toStatus: OrderStatus.UNASSIGNED,
            occurredAt: requestedAt,
            metadata: { source: 'csv_import', importJobId: job.id },
          })),
        })
      }
      const skippedRows = result.fileDuplicates.length + (result.valid.length - created.length)
      await transaction.orderImportJob.update({
        where: { id: job.id },
        data: {
          status: OrderImportStatus.COMPLETED,
          duplicatePolicy,
          validRows: created.length,
          invalidRows: result.errors.length,
          duplicateRows: skippedRows,
          importedRows: created.length,
          skippedRows,
          rejectedRows: result.errors.length,
          completedAt: new Date(),
        },
      })
      await createAuditLog(transaction, {
        organizationId: context.user.organization.id,
        actorUserId: context.user.id,
        action: 'orders.imported',
        entityType: 'order_import_job',
        entityId: job.id,
        requestId,
        details: { importedRows: created.length, skippedRows, rejectedRows: result.errors.length, duplicatePolicy },
      })
      return { jobId, importedRows: created.length, skippedRows, rejectedRows: result.errors.length, totalRows: result.totalRows }
    })
  } catch (error) {
    if (hasPrismaErrorCode(error, 'P2002')) {
      throw new AppError({ code: 'IMPORT_CONFLICT', message: 'Orders changed after preview. Refresh the preview and try again.', statusCode: 409 })
    }
    throw error
  }
}

export async function getImportHistory(context: AuthenticationContext, page: number, pageSize: number) {
  const [items, total] = await listImportJobs(prisma, context.user.organization.id, page, pageSize)
  return {
    items: items.map((item) => ({
      id: item.id,
      fileName: item.fileName,
      status: item.status.toLowerCase(),
      duplicatePolicy: item.duplicatePolicy,
      totalRows: item.totalRows,
      validRows: item.validRows,
      invalidRows: item.invalidRows,
      duplicateRows: item.duplicateRows,
      importedRows: item.importedRows,
      skippedRows: item.skippedRows,
      rejectedRows: item.rejectedRows,
      createdAt: item.createdAt.toISOString(),
      completedAt: item.completedAt?.toISOString() ?? null,
    })),
    total,
  }
}

export function getTemplate() {
  return 'reference_code,external_reference,customer_name,pickup_label,pickup_latitude,pickup_longitude,dropoff_label,dropoff_latitude,dropoff_longitude,priority,estimated_delivery_minutes,promised_delivery_at\r\nDQ-1001,EXT-1001,Example Customer,Warehouse A,29.3956,71.6838,Customer Address,29.3837,71.6921,normal,30,2026-12-01T12:00:00Z\r\n'
}
