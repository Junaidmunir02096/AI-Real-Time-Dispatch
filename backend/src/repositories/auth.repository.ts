import { prisma } from '../database/prisma.js'

export function findUserForAuthentication(email: string) {
  return prisma.user.findUnique({
    where: { email },
    include: {
      organization: { select: { id: true, name: true } },
      driver: { select: { id: true } },
    },
  })
}

export function findUserByInvitationTokenHash(invitationTokenHash: string) {
  return prisma.user.findFirst({
    where: { invitationTokenHash, invitationExpiresAt: { gt: new Date() }, isActive: true, passwordHash: null },
  })
}

export function findSessionByTokenHash(tokenHash: string) {
  return prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          organization: { select: { id: true, name: true } },
          driver: { select: { id: true } },
        },
      },
    },
  })
}

interface CreateSessionInput {
  csrfToken: string
  expiresAt: Date
  requestId: string
  tokenHash: string
  userId: string
  organizationId: string
}

export function createSessionWithAudit(input: CreateSessionInput) {
  return prisma.$transaction(async (transaction) => {
    const session = await transaction.session.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        csrfToken: input.csrfToken,
        expiresAt: input.expiresAt,
      },
    })

    await transaction.auditLog.create({
      data: {
        organizationId: input.organizationId,
        actorUserId: input.userId,
        action: 'auth.login.succeeded',
        entityType: 'session',
        entityId: session.id,
        requestId: input.requestId,
      },
    })

    return session
  })
}

export function revokeSessionByTokenHash(tokenHash: string) {
  return prisma.session.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

export function revokeSessionWithAudit(sessionId: string, userId: string, organizationId: string, requestId: string) {
  return prisma.$transaction(async (transaction) => {
    await transaction.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    })

    await transaction.auditLog.create({
      data: {
        organizationId,
        actorUserId: userId,
        action: 'auth.logout.succeeded',
        entityType: 'session',
        entityId: sessionId,
        requestId,
      },
    })
  })
}

export function touchSession(sessionId: string) {
  return prisma.session.update({
    where: { id: sessionId },
    data: { lastSeenAt: new Date() },
  })
}
