import { randomBytes } from 'node:crypto'

export const createReferenceCode = (prefix: 'DQ' | 'DRV') => `${prefix}-${randomBytes(4).toString('hex').toUpperCase()}`
