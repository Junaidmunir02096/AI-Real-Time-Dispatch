import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { env } from '../config/env.js'
import { AppError } from '../errors/app-error.js'

const allowedTypes = {
  'image/jpeg': { extension: 'jpg', signature: (bytes: Buffer) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  'image/png': { extension: 'png', signature: (bytes: Buffer) => bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { extension: 'webp', signature: (bytes: Buffer) => bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' },
} as const

export type EvidenceUpload = { contentType: keyof typeof allowedTypes; data: string; fileName: string }

const storageRoot = resolve(env.POD_STORAGE_DIR)

const invalidEvidence = () => new AppError({
  code: 'INVALID_DELIVERY_EVIDENCE',
  message: 'Delivery evidence must be a supported image with valid file contents and size.',
  statusCode: 422,
})

export async function savePrivateEvidence(upload: EvidenceUpload, organizationId: string, orderId: string) {
  const definition = allowedTypes[upload.contentType]
  if (!definition || !/^[A-Za-z0-9._ -]{1,120}$/.test(upload.fileName) || !/^[A-Za-z0-9+/]*={0,2}$/.test(upload.data)) {
    throw invalidEvidence()
  }
  const bytes = Buffer.from(upload.data, 'base64')
  if (bytes.length === 0 || bytes.length > env.POD_MAX_FILE_BYTES || !definition.signature(bytes)) throw invalidEvidence()

  const key = join(organizationId, orderId, `${randomUUID()}.${definition.extension}`)
  const absolutePath = resolve(storageRoot, key)
  if (relative(storageRoot, absolutePath).startsWith('..')) throw invalidEvidence()
  await mkdir(dirname(absolutePath), { recursive: true })
  await writeFile(absolutePath, bytes, { flag: 'wx', mode: 0o600 })
  return { key: key.replaceAll('\\', '/'), contentType: upload.contentType, sizeBytes: bytes.length }
}

export async function readPrivateEvidence(key: string) {
  const absolutePath = resolve(storageRoot, key)
  if (relative(storageRoot, absolutePath).startsWith('..')) throw new AppError({ code: 'EVIDENCE_NOT_FOUND', message: 'Delivery evidence was not found.', statusCode: 404 })
  try {
    return await readFile(absolutePath)
  } catch {
    throw new AppError({ code: 'EVIDENCE_NOT_FOUND', message: 'Delivery evidence was not found.', statusCode: 404 })
  }
}

export async function removePrivateEvidence(key: string | null | undefined) {
  if (!key) return
  const absolutePath = resolve(storageRoot, key)
  if (relative(storageRoot, absolutePath).startsWith('..')) return
  await unlink(absolutePath).catch(() => undefined)
}
