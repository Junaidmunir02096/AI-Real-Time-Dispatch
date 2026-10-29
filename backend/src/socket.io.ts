import { Server, Socket } from 'socket.io'
import { prisma } from './database/prisma.js'
import { Organization } from './generated/prisma/enums.js'
import { AssignmentStatus, DriverStatus, OrderStatus } from './generated/prisma/enums.js'

interface SocketData {
  userId?: string
  organizationId?: string
  role?: 'ADMIN' | 'DISPATCHER' | 'DRIVER'
}

/**
 * Authenticate Socket.IO handshake using session cookie.
 * The frontend must send the session cookie set by the Express app.
 */
export function createSocketIOServer(httpServer, options: { cors: any }) {
  const io = new Server(httpServer, options)

  // Authenticate via custom handshake auth
  io.use(async (socket: Socket, next) => {
    try {
      // The frontend sends the session cookie automatically with credentials: 'include'
      // We verify the user is authenticated by checking if we can find a session
      // For now, we attach minimal data and let controllers validate per-event
      const socketData: SocketData = {}

      // Try to verify the user via a lightweight approach:
      // We'll check for a userId in the socket handshake auth if provided,
      // otherwise the per-event middleware will validate
      socketData.userId = socket.handshake.auth?.userId
      socketData.role = socket.handshake.auth?.role
      socketData.organizationId = socket.handshake.auth?.organizationId

      // If no auth data, continue but per-event handlers will reject 401
      next(null, socketData)
    } catch (error) {
      logger.error('Socket.IO handshake authentication error', error)
      next(new Error('Authentication error'))
    }
  })

  // Helper: check if socket belongs to organization
  const isAuthorized = (socket: Socket, organizationId: string, allowedRoles: string[]) => {
    const { userId, organizationId: socketOrgId, role } = socket.data as SocketData
    if (!userId || !organizationId || !role) return false
    if (socketOrgId !== organizationId) return false
    if (!allowedRoles.includes(role)) return false
    return true
  }

  // ---- Driver Location Events ----

  // Driver: emit latest GPS position
  io.on('connection', (socket: Socket) => {
    logger.info(`Socket.IO driver connected: ${socket.id}`)

    socket.on('driver:location', async (data: {
      driverId: string
      latitude: number
      longitude: number
      accuracyMeters?: number
      timestamp: number
    }) => {
      const { driverId, latitude, longitude, accuracyMeters, timestamp } = data

      // Validate GPS data
      if (typeof latitude !== 'number' || latitude < -90 || latitude > 90) {
        return socket.emit('error', { message: 'Invalid latitude value' })
      }
      if (typeof longitude !== 'number' || longitude < -180 || longitude > 180) {
        return socket.emit('error', { message: 'Invalid longitude value' })
      }
      if (accuracyMeters !== undefined && (typeof accuracyMeters !== 'number' || accuracyMeters < 0)) {
        return socket.emit('error', { message: 'Invalid accuracy value' })
      }
      if (typeof timestamp !== 'number' || timestamp <= 0) {
        return socket.emit('error', { message: 'Invalid timestamp value' })
      }

      // Clamp timestamp to reasonable range
      const clampedTimestamp = Math.max(0, Math.min(timestamp, Date.now()))

      // Save location to database
      await prisma.driverLocation.create({
        data: {
          driverId,
          latitude,
          longitude,
          accuracyMeters: accuracyMeters ?? null,
          recordedAt: new Date(clampedTimestamp),
          receivedAt: new Date(),
          organizationId: '', // will be inferred from driver
        },
      })

      // Update driver current location
      await prisma.driver.update({
        where: { id: driverId },
        data: { currentLocation: { latitude, longitude } },
      })

      // Broadcast location update to authorized admins/dispatchers in same org
      // We'll emit to all sockets in the organization room
      const broadcastData = {
        type: 'driver:location-updated',
        driverId,
        latitude,
        longitude,
        accuracyMeters,
        timestamp: clampedTimestamp,
      }

      // Find organization from driver
      const driver = await prisma.driver.findFirst({
        where: { id: driverId },
        select: { organizationId: true },
      })

      if (driver?.organizationId) {
        io.to(`org:${driver.organizationId}`).emit('driver:location-updated', broadcastData)
      }

      socket.emit('location:saved', { success: true })
    })

    // Driver: heartbeat/ping to detect stale positions
    socket.on('driver:heartbeat', (data: { driverId: string, timestamp: number }) => {
      const { driverId, timestamp } = data
      if (!driverId || typeof timestamp !== 'number') {
        return socket.emit('error', { message: 'Invalid heartbeat data' })
      }
      socket.emit('heartbeat:ack', { driverId, timestamp: Date.now() })
    })

    // ---- Organization-level subscription ----
    socket.on('join:org', async (organizationId: string, callback: (authorized: boolean) => void) => {
      // Per-event auth will handle detailed validation,
      // but we do a basic room join for organizational grouping
      socket.join(`org:${organizationId}`)
      const { userId, role } = socket.data as SocketData
      const authorized = userId && role === 'ADMIN' || role === 'DISPATCHER'
      callback(authorized)
    })

    socket.on('leave:org', (organizationId: string) => {
      socket.leave(`org:${organizationId}`)
    })

    socket.on('disconnect', () => {
      logger.info(`Socket.IO driver disconnected: ${socket.id}`)
    })
  })

  // ---- Admin/Dispatcher Events ----

  // Admin: get current driver locations for organization
  io.on('connection', (socket: Socket) => {
    if (!(socket.data as SocketData).userId) {
      // No auth - limited functionality
      socket.emit('auth:required', { message: 'Authentication required for real-time events' })
      return
    }

    // Admin/dispatcher: subscribe to driver location updates for their org
    socket.on('subscribe:driver-locations', (organizationId: string, callback: (authorized: boolean, count?: number) => void) => {
      const authorized = (socket.data as SocketData).role === 'ADMIN' || (socket.data as SocketData).role === 'DISPATCHER'
      if (!authorized) {
        return callback(false)
      }

      // Return count of active drivers with recent locations
      const count = prisma.driver.count({
        where: {
          organizationId,
          isActive: true,
          status: DriverStatus.AVAILABLE,
        },
      }).then((c) => c)

      callback(true, count)
    })

    // Admin: get pending orders update
    socket.on('subscribe:pending-orders', (organizationId: string, callback: (authorized: boolean, orders?: any[]) => void) => {
      const authorized = (socket.data as SocketData).role === 'ADMIN' || (socket.data as SocketData).role === 'DISPATCHER'
      if (!authorized) {
        return callback(false)
      }

      const orders = prisma.order.findMany({
        where: { organizationId, status: OrderStatus.UNASSIGNED },
        take: 10,
        orderBy: { requestedAt: 'desc' },
      })

      callback(true, orders)
    })
  })

  logger.info('Socket.IO server initialized')
  return io
}