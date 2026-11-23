import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { createServer, type Server as HttpServer } from 'node:http'
import test, { after } from 'node:test'
import { io as createClient, type Socket } from 'socket.io-client'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { env } from '../src/config/env.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, DriverStatus, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { closeRealtimeServer, createRealtimeServer, disconnectRealtimeClients } from '../src/realtime/realtime-server.js'
import { hashPassword } from '../src/security/password.js'
import { generateCsrfToken, generateSessionToken, hashSessionToken } from '../src/security/session-token.js'

interface OrderStatusEvent {
  orderId: string
  status: string
  version: number
}

const socketUrl = (port: number) => `http://127.0.0.1:${port}`

const connectSocket = (port: number, sessionToken?: string) => createClient(socketUrl(port), {
  transports: ['websocket'],
  reconnection: false,
  extraHeaders: {
    Origin: env.CORS_ORIGINS[0] ?? 'http://localhost:5173',
    ...(sessionToken ? { Cookie: `${env.SESSION_COOKIE_NAME}=${sessionToken}` } : {}),
  },
})

const waitForConnection = (socket: Socket) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timed out waiting for the realtime connection.')), 5000)
  socket.once('connect', () => { clearTimeout(timer); resolve() })
  socket.once('connect_error', (error) => { clearTimeout(timer); reject(error) })
})

const waitForConnectionError = (socket: Socket) => new Promise<Error>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timed out waiting for the realtime rejection.')), 5000)
  socket.once('connect', () => { clearTimeout(timer); reject(new Error('Unauthenticated socket unexpectedly connected.')) })
  socket.once('connect_error', (error) => { clearTimeout(timer); resolve(error) })
})

const waitForOrderStatus = (socket: Socket) => new Promise<OrderStatusEvent>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timed out waiting for order:status.updated.')), 5000)
  socket.once('order:status.updated', (event: OrderStatusEvent) => { clearTimeout(timer); resolve(event) })
})

async function startServer() {
  const app = createApp()
  const server: HttpServer = createServer(app)
  createRealtimeServer(server)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('Expected a bound TCP address.')
  return { app, server, port: address.port }
}

async function stopServer(server: HttpServer) {
  disconnectRealtimeClients()
  await closeRealtimeServer()
  await new Promise<void>((resolve) => server.close(() => resolve()))
}

async function createSession(userId: string) {
  const token = generateSessionToken()
  const csrfToken = generateCsrfToken()
  await prisma.session.create({
    data: { userId, tokenHash: hashSessionToken(token), csrfToken, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
  })
  return { token, csrfToken }
}

after(async () => {
  await disconnectDatabase()
})

test('realtime connections require an authenticated session', { concurrency: false }, async () => {
  const { server, port } = await startServer()
  const socket = connectSocket(port)
  try {
    const error = await waitForConnectionError(socket)
    assert.match(error.message, /Authentication required/i)
  } finally {
    socket.disconnect()
    await stopServer(server)
  }
})

test('driver handshake and dispatcher approval publish committed order status events', { concurrency: false }, async () => {
  const { app, server, port } = await startServer()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const userIds: string[] = []
  const orderIds: string[] = []
  let driverId: string | null = null
  let driverLocationId: string | null = null
  const sockets: Socket[] = []

  try {
    const admin = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email: `realtime-admin-${randomUUID()}@dispatchiq.test`,
        displayName: 'Realtime Verification Admin',
        role: UserRole.ADMIN,
        passwordHash: await hashPassword(password),
      },
    })
    const driverUser = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email: `realtime-driver-${randomUUID()}@dispatchiq.test`,
        displayName: 'Realtime Verification Driver',
        role: UserRole.DRIVER,
        passwordHash: await hashPassword(password),
      },
    })
    userIds.push(admin.id, driverUser.id)

    const driver = await prisma.driver.create({
      data: {
        organizationId: organization.id,
        userId: driverUser.id,
        referenceCode: `TEST-${randomUUID().slice(0, 8)}`,
        name: 'Realtime Verification Driver',
        isActive: true,
        isOnDuty: true,
        status: DriverStatus.AVAILABLE,
        vehicleLabel: `TEST-${randomUUID().slice(0, 8)}`,
        vehicleType: 'Test vehicle',
        capacity: 3,
      },
    })
    driverId = driver.id
    const location = await prisma.driverLocation.create({
      data: {
        organizationId: organization.id,
        driverId: driver.id,
        latitude: 31.52,
        longitude: 74.35,
        accuracyMeters: 10,
        recordedAt: new Date(),
      },
    })
    driverLocationId = location.id

    const createOrder = async (status: OrderStatus, withAssignment: boolean) => {
      const order = await prisma.order.create({
        data: {
          organizationId: organization.id,
          referenceCode: `TEST-${randomUUID().slice(0, 8)}`,
          customerName: 'Realtime Verification Customer',
          pickupLabel: 'Realtime pickup',
          pickupLatitude: 31.52,
          pickupLongitude: 74.35,
          dropoffLabel: 'Realtime drop-off',
          dropoffLatitude: 31.51,
          dropoffLongitude: 74.34,
          priority: 'NORMAL',
          status,
          promisedDeliveryAt: new Date(Date.now() + 60 * 60 * 1000),
          estimatedDeliveryMinutes: 20,
        },
      })
      orderIds.push(order.id)
      if (withAssignment) {
        await prisma.assignment.create({
          data: { organizationId: organization.id, orderId: order.id, driverId: driver.id, status: AssignmentStatus.APPROVED },
        })
      }
      return order
    }

    const acceptOrder = await createOrder(OrderStatus.ASSIGNED, true)
    const rejectOrder = await createOrder(OrderStatus.ASSIGNED, true)
    const approveOrder = await createOrder(OrderStatus.UNASSIGNED, false)

    const driverSession = await createSession(driverUser.id)
    const adminSession = await createSession(admin.id)

    const driverSocket = connectSocket(port, driverSession.token)
    const adminSocket = connectSocket(port, adminSession.token)
    sockets.push(driverSocket, adminSocket)
    await Promise.all([waitForConnection(driverSocket), waitForConnection(adminSocket)])

    const acceptEvent = waitForOrderStatus(driverSocket)
    await request(app)
      .post(`/api/v1/driver/orders/${acceptOrder.id}/accept`)
      .set('Cookie', `${env.SESSION_COOKIE_NAME}=${driverSession.token}`)
      .set('X-CSRF-Token', driverSession.csrfToken)
      .send({ action: 'accept' })
      .expect(200)
    assert.deepEqual(await acceptEvent, { orderId: acceptOrder.id, status: 'assigned', version: acceptOrder.version + 1 })

    const rejectEvent = waitForOrderStatus(adminSocket)
    await request(app)
      .post(`/api/v1/driver/orders/${rejectOrder.id}/reject`)
      .set('Cookie', `${env.SESSION_COOKIE_NAME}=${driverSession.token}`)
      .set('X-CSRF-Token', driverSession.csrfToken)
      .send({ action: 'reject' })
      .expect(200)
    assert.deepEqual(await rejectEvent, { orderId: rejectOrder.id, status: 'unassigned', version: rejectOrder.version + 1 })

    await request(app)
      .post(`/api/v1/dispatch/orders/${approveOrder.id}/recommendation`)
      .set('Cookie', `${env.SESSION_COOKIE_NAME}=${adminSession.token}`)
      .expect(200)
    const approvalEvent = waitForOrderStatus(driverSocket)
    await request(app)
      .post(`/api/v1/dispatch/orders/${approveOrder.id}/approve`)
      .set('Cookie', `${env.SESSION_COOKIE_NAME}=${adminSession.token}`)
      .set('X-CSRF-Token', adminSession.csrfToken)
      .expect(200)
    assert.deepEqual(await approvalEvent, { orderId: approveOrder.id, status: 'assigned', version: approveOrder.version + 1 })

    const accepted = await prisma.order.findUniqueOrThrow({ where: { id: acceptOrder.id } })
    assert.equal(accepted.status, OrderStatus.ASSIGNED)
    const acceptedAudit = await prisma.auditLog.findFirst({ where: { action: 'driver.assignment_accepted', entityId: (await prisma.assignment.findFirstOrThrow({ where: { orderId: acceptOrder.id } })).id } })
    assert.ok(acceptedAudit)
    assert.equal(acceptedAudit.actorUserId, driverUser.id)

    const rejectedAudit = await prisma.auditLog.findFirst({ where: { action: 'driver.assignment_rejected', entityId: (await prisma.assignment.findFirstOrThrow({ where: { orderId: rejectOrder.id } })).id } })
    assert.ok(rejectedAudit)
    assert.equal(rejectedAudit.actorUserId, driverUser.id)
  } finally {
    for (const socket of sockets) socket.disconnect()
    if (orderIds.length > 0) {
      await prisma.notification.deleteMany({ where: { resourceId: { in: orderIds } } })
      await prisma.deliveryEvent.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.dispatchDecision.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.assignment.deleteMany({ where: { orderId: { in: orderIds } } })
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } })
    }
    if (driverLocationId) await prisma.driverLocation.delete({ where: { id: driverLocationId } })
    if (driverId) await prisma.driver.delete({ where: { id: driverId } })
    await prisma.session.deleteMany({ where: { userId: { in: userIds } } })
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } })
    await prisma.user.deleteMany({ where: { id: { in: userIds } } })
    await stopServer(server)
  }
})
