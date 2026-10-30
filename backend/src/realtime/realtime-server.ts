import type { Server as HttpServer } from 'node:http'
import { Server, type Socket } from 'socket.io'
import { env } from '../config/env.js'
import { UserRole } from '../generated/prisma/enums.js'
import { authenticateSession } from '../services/auth.service.js'
import type { AuthenticationContext } from '../types/auth.js'
import { logger } from '../utils/logger.js'

export interface DriverLocationUpdatedEvent {
  accuracyMeters: number | null
  driverId: string
  latitude: number
  longitude: number
  receivedAt: string
  recordedAt: string
}

export interface DriverDutyUpdatedEvent {
  driverId: string
  isOnDuty: boolean
  status: string
}

interface ServerToClientEvents {
  'driver:duty.updated': (event: DriverDutyUpdatedEvent) => void
  'driver:location.updated': (event: DriverLocationUpdatedEvent) => void
  'order:status.updated': (event: { orderId: string; status: string; version: number }) => void
  'notification:created': (event: {
    id: string
    type: string
    title: string
    message: string
    resourceType: string | null
    resourceId: string | null
    readAt: string | null
    createdAt: string
    unreadCount: number
  }) => void
}

interface SocketData {
  auth: AuthenticationContext
}

type DispatchRealtimeServer = Server<Record<string, never>, ServerToClientEvents, Record<string, never>, SocketData>
type DispatchSocket = Socket<Record<string, never>, ServerToClientEvents, Record<string, never>, SocketData>

let realtimeServer: DispatchRealtimeServer | null = null

const getCookie = (header: string | undefined, name: string) => {
  if (!header) return null
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    const key = part.slice(0, separator).trim()
    if (key !== name) continue
    const value = part.slice(separator + 1).trim()
    return value.length > 0 ? decodeURIComponent(value) : null
  }
  return null
}

const authorizeSocket = async (socket: DispatchSocket, next: (error?: Error) => void) => {
  try {
    const origin = socket.handshake.headers.origin
    if (origin && !env.CORS_ORIGINS.includes(origin)) {
      next(new Error('Origin is not allowed.'))
      return
    }

    const sessionToken = getCookie(socket.handshake.headers.cookie, env.SESSION_COOKIE_NAME)
    const auth = await authenticateSession(sessionToken)
    socket.data.auth = auth
    await socket.join(`organization:${auth.user.organization.id}`)
    await socket.join(`user:${auth.user.id}`)
    if (auth.user.driverId) await socket.join(`driver:${auth.user.driverId}`)
    next()
  } catch {
    next(new Error('Authentication required.'))
  }
}

export function createRealtimeServer(httpServer: HttpServer) {
  const io: DispatchRealtimeServer = new Server(httpServer, {
    cors: { credentials: true, origin: env.CORS_ORIGINS },
    maxHttpBufferSize: 16 * 1024,
    transports: ['websocket', 'polling'],
  })
  io.use(authorizeSocket)
  io.on('connection', (socket) => {
    logger.info('Realtime client connected', {
      role: socket.data.auth.user.role,
      socketId: socket.id,
      userId: socket.data.auth.user.id,
    })
    socket.on('disconnect', (reason) => {
      logger.info('Realtime client disconnected', { reason, socketId: socket.id })
    })
  })
  realtimeServer = io
  return io
}

export function broadcastDriverLocation(organizationId: string, event: DriverLocationUpdatedEvent) {
  realtimeServer?.to(`organization:${organizationId}`).emit('driver:location.updated', event)
}

export function broadcastDriverDuty(organizationId: string, event: DriverDutyUpdatedEvent) {
  realtimeServer?.to(`organization:${organizationId}`).emit('driver:duty.updated', event)
}

export function broadcastOrderStatus(organizationId: string, event: { orderId: string; status: string; version: number }) {
  realtimeServer?.to(`organization:${organizationId}`).emit('order:status.updated', event)
}

export function broadcastNotification(userId: string, event: Parameters<ServerToClientEvents['notification:created']>[0]) {
  realtimeServer?.to(`user:${userId}`).emit('notification:created', event)
}

export function disconnectRealtimeClients() {
  realtimeServer?.disconnectSockets(true)
}

export async function closeRealtimeServer() {
  const server = realtimeServer
  realtimeServer = null
  if (!server) return
  await new Promise<void>((resolve) => server.close(() => resolve()))
}

export const isOperationsRole = (role: UserRole) => role === UserRole.ADMIN || role === UserRole.DISPATCHER
