import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export const generateSessionToken = () => randomBytes(32).toString('base64url')
export const generateCsrfToken = () => randomBytes(32).toString('base64url')
export const hashSessionToken = (token: string) => createHash('sha256').update(token).digest('hex')

export function secureTokenEquals(actual: string, expected: string) {
  const actualBuffer = Buffer.from(actual)
  const expectedBuffer = Buffer.from(expected)
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer)
}
