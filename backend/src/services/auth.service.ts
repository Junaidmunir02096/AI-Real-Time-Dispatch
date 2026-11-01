import { createHash, randomBytes } from 'node:crypto'
import { env } from '../config/env.js'
import { prisma } from '../database/prisma.js'
import { AppError } from '../errors/app-error.js'
import { createSessionWithAudit, findSessionByTokenHash, findUserByInvitationTokenHash, findUserForAuthentication, revokeSessionByTokenHash, revokeSessionWithAudit, touchSession } from '../repositories/auth.repository.js'
import { hashPassword, verifyPassword } from '../security/password.js'
import { generateCsrfToken, generateSessionToken, hashSessionToken } from '../security/session-token.js'
import type { AuthenticatedUser, AuthenticationContext } from '../types/auth.js'
import type { AcceptInvitationInput, LoginInput } from '../validators/auth.validators.js'

const dummyPasswordHash = hashPassword(randomBytes(32).toString('base64url'))

type AuthUserRecord = NonNullable<Awaited<ReturnType<typeof findUserForAuthentication>>>

const toAuthenticatedUser = (user: AuthUserRecord): AuthenticatedUser => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  role: user.role,
  driverId: user.driver?.id ?? null,
  organization: user.organization,
})

const invalidCredentials = () => new AppError({
  code: 'INVALID_CREDENTIALS',
  message: 'The email or password is incorrect.',
  statusCode: 401,
})

const authenticationRequired = () => new AppError({
  code: 'AUTHENTICATION_REQUIRED',
  message: 'Authentication is required.',
  statusCode: 401,
})

interface LoginOptions {
  existingSessionToken: string | null
  requestId: string
}

export async function login(input: LoginInput, options: LoginOptions) {
  const user = await findUserForAuthentication(input.email)
  const passwordHash = user?.passwordHash ?? await dummyPasswordHash
  const passwordMatches = await verifyPassword(passwordHash, input.password)

  if (!user || !user.passwordHash || !user.isActive || !passwordMatches) {
    throw invalidCredentials()
  }

  if (options.existingSessionToken) {
    await revokeSessionByTokenHash(hashSessionToken(options.existingSessionToken))
  }

  const sessionToken = generateSessionToken()
  const csrfToken = generateCsrfToken()
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000)

  await createSessionWithAudit({
    userId: user.id,
    organizationId: user.organizationId,
    tokenHash: hashSessionToken(sessionToken),
    csrfToken,
    expiresAt,
    requestId: options.requestId,
  })

  return {
    csrfToken,
    sessionToken,
    user: toAuthenticatedUser(user),
  }
}

export async function authenticateSession(sessionToken: string | null): Promise<AuthenticationContext> {
  if (!sessionToken) throw authenticationRequired()

  const tokenHash = hashSessionToken(sessionToken)
  const session = await findSessionByTokenHash(tokenHash)
  const now = new Date()

  if (!session || session.revokedAt || session.expiresAt <= now || !session.user.isActive) {
    if (session && !session.revokedAt) await revokeSessionByTokenHash(tokenHash)
    throw authenticationRequired()
  }

  await touchSession(session.id)

  return {
    sessionId: session.id,
    csrfToken: session.csrfToken,
    user: toAuthenticatedUser(session.user),
  }
}

export function logout(context: AuthenticationContext, requestId: string) {
  return revokeSessionWithAudit(
    context.sessionId,
    context.user.id,
    context.user.organization.id,
    requestId,
  )
}

export async function acceptInvitation(input: AcceptInvitationInput, requestId: string) {
  const tokenHash = createHash('sha256').update(input.token).digest('hex')
  const user = await findUserByInvitationTokenHash(tokenHash)
  if (!user) throw new AppError({ code: 'INVITATION_INVALID', message: 'This invitation is invalid or has expired.', statusCode: 400 })

  const passwordHash = await hashPassword(input.password)
  await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.user.updateMany({
      where: { id: user.id, invitationTokenHash: tokenHash, invitationExpiresAt: { gt: new Date() }, passwordHash: null },
      data: { passwordHash, invitationTokenHash: null, invitationExpiresAt: null },
    })
    if (claimed.count !== 1) throw new AppError({ code: 'INVITATION_INVALID', message: 'This invitation is invalid or has expired.', statusCode: 400 })
    await transaction.auditLog.create({
      data: {
        organizationId: user.organizationId,
        actorUserId: user.id,
        action: 'auth.invitation.accepted',
        entityType: 'user',
        entityId: user.id,
        requestId,
      },
    })
  })
  return { email: user.email }
}
