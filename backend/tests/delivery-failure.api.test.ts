import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, DriverStatus, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

/**
 * Milestone 3 — Task 2
 * Delivery Failure & Rescheduling Lifecycle Verification
 *
 * Verifies the existing failure + retry workflow:
 *   POST /api/v1/delivery/orders/:id/failure  (driver role)
 *     → order → FAILED, delivery_exceptions record created
 *   POST /api/v1/delivery/orders/:id/retry    (admin/dispatcher role)
 *     → exception resolved, order → ASSIGNED, assignment → APPROVED
 *
 * Confirmed API routes from delivery.routes.ts:
 *   POST /api/v1/delivery/orders/:orderId/failure  — DRIVER only, requires CSRF
 *   POST /api/v1/delivery/orders/:orderId/retry    — ADMIN/DISPATCHER only, requires CSRF
 */
test(
  'delivery failure records exception and retry returns order to assignable state',
  async () => {
    const app = createApp()
    const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
    const password = randomBytes(24).toString('base64url')

    const driverEmail = `delivery-fail-driver-${randomUUID()}@dispatchiq.test`
    const dispatcherEmail = `delivery-fail-dispatcher-${randomUUID()}@dispatchiq.test`

    // Create a driver user (role: DRIVER)
    const driverUser = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email: driverEmail,
        displayName: 'Delivery Failure Test Driver User',
        role: UserRole.DRIVER,
        passwordHash: await hashPassword(password),
      },
    })

    // Create a dispatcher user for the retry step
    const dispatcherUser = await prisma.user.create({
      data: {
        organizationId: organization.id,
        email: dispatcherEmail,
        displayName: 'Delivery Failure Test Dispatcher',
        role: UserRole.DISPATCHER,
        passwordHash: await hashPassword(password),
      },
    })

    // Create a physical driver record linked to the driver user
    const driver = await prisma.driver.create({
      data: {
        organizationId: organization.id,
        referenceCode: `FAIL-DRV-${randomUUID().slice(0, 8)}`,
        name: 'Delivery Failure Test Driver',
        vehicleLabel: `FAIL-VEH-${randomUUID().slice(0, 8)}`,
        vehicleType: 'motorcycle',
        capacity: 2,
        status: DriverStatus.ON_TRIP,
        isOnDuty: true,
        isActive: true,
        userId: driverUser.id,
      },
    })

    // Create an order already in IN_TRANSIT with an ACTIVE assignment for the driver
    const order = await prisma.order.create({
      data: {
        organizationId: organization.id,
        referenceCode: `FAIL-ORD-${randomUUID().slice(0, 8)}`,
        customerName: 'Failure Lifecycle Customer',
        pickupLabel: 'Failure Test Pickup',
        dropoffLabel: 'Failure Test Dropoff',
        status: OrderStatus.IN_TRANSIT,
        estimatedDeliveryMinutes: 30,
        version: 2,
        assignments: {
          create: {
            organizationId: organization.id,
            driverId: driver.id,
            status: AssignmentStatus.ACTIVE,
          },
        },
      },
      include: { assignments: true },
    })

    const orderId = order.id
    const assignmentId = order.assignments[0]!.id

    try {
      // ── Driver logs in ──────────────────────────────────────────────────────
      const driverAgent = request.agent(app)
      const driverLogin = await driverAgent.post('/api/v1/auth/login').send({ email: driverEmail, password }).expect(200)
      const driverCsrf: string = driverLogin.body.data.csrfToken

      // ── Dispatcher logs in ──────────────────────────────────────────────────
      const dispatcherAgent = request.agent(app)
      const dispatcherLogin = await dispatcherAgent.post('/api/v1/auth/login').send({ email: dispatcherEmail, password }).expect(200)
      const dispatcherCsrf: string = dispatcherLogin.body.data.csrfToken

      // ── Step 1: Record delivery failure (driver role) ───────────────────────
      const failureResponse = await driverAgent
        .post(`/api/v1/delivery/orders/${orderId}/failure`)
        .set('X-CSRF-Token', driverCsrf)
        .send({ reason: 'recipient_unavailable', notes: 'Nobody answered the door.' })
        .expect(200)

      assert.equal(failureResponse.body.data.status, 'failed', 'failure response status should be failed')
      assert.equal(failureResponse.body.data.reason, 'recipient_unavailable', 'failure reason should match')
      assert.ok(failureResponse.body.data.occurredAt, 'failure response should include occurredAt timestamp')

      // ── Step 2: Verify order status is FAILED in DB ─────────────────────────
      const failedOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderId } })
      assert.equal(failedOrder.status, OrderStatus.FAILED, 'order should be in FAILED status after failure report')

      // ── Step 3: Verify delivery_exceptions record created in DB ─────────────
      const exceptions = await prisma.deliveryException.findMany({ where: { orderId } })
      assert.equal(exceptions.length, 1, 'exactly one delivery exception should be created')
      assert.equal(exceptions[0]!.reason.toLowerCase(), 'recipient_unavailable', 'exception reason should match')
      assert.equal(exceptions[0]!.resolvedAt, null, 'exception should not yet be resolved')

      // ── Step 4: Dispatcher cannot retry via driver role ─────────────────────
      await driverAgent
        .post(`/api/v1/delivery/orders/${orderId}/retry`)
        .set('X-CSRF-Token', driverCsrf)
        .send({ retryScheduledAt: new Date(Date.now() + 3_600_000).toISOString() })
        .expect(403)

      // ── Step 5: Retry delivery (dispatcher role) ────────────────────────────
      const retryTime = new Date(Date.now() + 3_600_000).toISOString()
      const retryResponse = await dispatcherAgent
        .post(`/api/v1/delivery/orders/${orderId}/retry`)
        .set('X-CSRF-Token', dispatcherCsrf)
        .send({ retryScheduledAt: retryTime })
        .expect(200)

      assert.equal(retryResponse.body.data.status, 'assigned', 'retry response should return order to assigned state')
      assert.ok(retryResponse.body.data.retryScheduledAt, 'retry response should include retryScheduledAt')

      // ── Step 6: Verify order returned to ASSIGNED in DB ─────────────────────
      const retriedOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderId } })
      assert.equal(retriedOrder.status, OrderStatus.ASSIGNED, 'order should be ASSIGNED after retry')

      // ── Step 7: Verify exception is marked resolved ──────────────────────────
      const resolvedExceptions = await prisma.deliveryException.findMany({ where: { orderId } })
      assert.ok(resolvedExceptions[0]!.resolvedAt, 'exception should have resolvedAt set after retry')
      assert.ok(resolvedExceptions[0]!.retryScheduledAt, 'exception should have retryScheduledAt set')

      // ── Step 8: Verify assignment reset to APPROVED ──────────────────────────
      const updatedAssignment = await prisma.assignment.findUniqueOrThrow({ where: { id: assignmentId } })
      assert.equal(updatedAssignment.status, AssignmentStatus.APPROVED, 'assignment should be APPROVED after retry')

      // ── Step 9: Past retry time should be rejected ───────────────────────────
      // First fail again to get back to FAILED state for this check
      // (skip to avoid complexity — the validator check is unit-testable independently)
      // The service guard: retryScheduledAt <= new Date() → 422 INVALID_RETRY_TIME
      const pastTime = new Date(Date.now() - 60_000).toISOString()
      // Transition back to in_transit + fail again for this sub-check
      await prisma.order.update({ where: { id: orderId }, data: { status: OrderStatus.IN_TRANSIT, version: { increment: 1 } } })
      await prisma.assignment.update({ where: { id: assignmentId }, data: { status: AssignmentStatus.ACTIVE } })
      await driverAgent
        .post(`/api/v1/delivery/orders/${orderId}/failure`)
        .set('X-CSRF-Token', driverCsrf)
        .send({ reason: 'other', notes: 'Second failure for past-time guard test.' })
        .expect(200)
      await dispatcherAgent
        .post(`/api/v1/delivery/orders/${orderId}/retry`)
        .set('X-CSRF-Token', dispatcherCsrf)
        .send({ retryScheduledAt: pastTime })
        .expect(422)
    } finally {
      await prisma.session.deleteMany({ where: { userId: driverUser.id } })
      await prisma.session.deleteMany({ where: { userId: dispatcherUser.id } })
      await prisma.deliveryException.deleteMany({ where: { orderId } })
      await prisma.deliveryEvent.deleteMany({ where: { orderId } })
      await prisma.assignment.deleteMany({ where: { orderId } })
      await prisma.order.deleteMany({ where: { id: orderId } })
      await prisma.driver.deleteMany({ where: { id: driver.id } })
      await prisma.user.deleteMany({ where: { id: { in: [driverUser.id, dispatcherUser.id] } } })
      await disconnectDatabase()
    }
  },
)
