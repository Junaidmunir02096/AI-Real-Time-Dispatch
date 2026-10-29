import argon2 from 'argon2'

const passwordHashOptions = {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
  hashLength: 32,
} as const

export const hashPassword = (password: string) => argon2.hash(password, passwordHashOptions)

export async function verifyPassword(passwordHash: string, password: string) {
  try {
    return await argon2.verify(passwordHash, password)
  } catch {
    return false
  }
}
