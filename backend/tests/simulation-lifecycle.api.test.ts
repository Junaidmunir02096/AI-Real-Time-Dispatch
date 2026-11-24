import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, DriverStatus, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

test('simulation lifecycle API verifies pickup progression, delay risk, programmatic completion, and 80% on-time dashboard rate', async () => {
  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const password = randomBytes(24).toString('base64url')
  const email = `sim-admin-${randomUUID()}@dispatchiq.test`
  const admin = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email,
      displayName: 'Simulated Lifecycle Admin',
      role: UserRole.ADMIN,
      passwordHash: await hashPassword(password),
    },
  })

  // Create isolated test driver
  const testDriver = await prisma.driver.create({
    data: {
      organizationId: organization.id,
      referenceCode: `SIM-DRV-${randomUUID().slice(0, 6).toUpperCase()}`,
      name: 'Simulated Lifecycle Test Driver',
      vehicleLabel: `SIM-VEH-${randomUUID().slice(0, 4)}`,
      vehicleType: 'van',
      capacity: 3,
      isOnDuty: true,
      status: DriverStatus.AVAILABLE,
    },
  })

  const createdOrderIds: string[] = []

  try {
    const agent = request.agent(app)
    const login = await agent.post('/api/v1/auth/login').send({ email, password }).expect(200)
    const csrfToken: string = login.body.data.csrfToken

    // -------------------------------------------------------------------------------------------------
    // Acceptance 1: Simulated Order Pickup & In-Transit Progression
    // -------------------------------------------------------------------------------------------------
    const pickupLat = 29.3956
    const pickupLon = 71.6836
    const dropoffLat = 29.4156
    const dropoffLon = 71.7036

    const orderRes = await agent
      .post('/api/v1/orders')
      .set('X-CSRF-Token', csrfToken)
      .send({
        customerName: 'Simulated Progression Customer',
        pickup: { label: 'Sim Pickup Depot', latitude: pickupLat, longitude: pickupLon },
        dropoff: { label: 'Sim Dropoff Point', latitude: dropoffLat, longitude: dropoffLon },
        priority: 'urgent',
        estimatedDeliveryMinutes: 25,
        promisedDeliveryAt: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
      })
      .expect(201)
    const orderId = orderRes.body.data.id
    createdOrderIds.push(orderId)

    // Assign driver to order
    await prisma.assignment.create({
      data: {
        organizationId: organization.id,
        orderId,
        driverId: testDriver.id,
        status: AssignmentStatus.APPROVED,
        approvedByUserId: admin.id,
      },
    })
    await prisma.order.update({ where: { id: orderId }, data: { status: OrderStatus.ASSIGNED } })
    const assignedOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderId } })

    const simPickupTime = new Date('2026-11-24T10:15:00.000Z')
    const inTransitRes = await agent
      .post(`/api/v1/orders/${orderId}/status`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        status: 'in_transit',
        version: assignedOrder.version,
        note: 'Driver arrived at pickup depot.',
        simulatedAt: simPickupTime.toISOString(),
        driverLocation: { latitude: pickupLat, longitude: pickupLon, label: 'Sim Pickup Depot' },
      })
      .expect(200)

    assert.equal(inTransitRes.body.data.status, 'in_transit')

    // Verify assignment has startedAt recorded
    const inTransitAssignment = await prisma.assignment.findFirstOrThrow({
      where: { orderId, driverId: testDriver.id },
    })
    assert.equal(inTransitAssignment.status, AssignmentStatus.ACTIVE)
    assert.ok(inTransitAssignment.startedAt !== null)
    assert.equal(inTransitAssignment.startedAt.toISOString(), simPickupTime.toISOString())

    // Verify driver's updated position is reflected in Live Fleet View
    const fleetRes = await agent.get('/api/v1/tracking/fleet').expect(200)
    const fleetDriver = fleetRes.body.data.drivers.find((d: { id: string }) => d.id === testDriver.id)
    assert.ok(fleetDriver, 'Driver must appear in live fleet view')
    assert.ok(fleetDriver.currentLocation, 'Driver must have a current location')
    assert.equal(Math.round(fleetDriver.currentLocation.latitude * 1000), Math.round(pickupLat * 1000))
    assert.equal(Math.round(fleetDriver.currentLocation.longitude * 1000), Math.round(pickupLon * 1000))

    // -------------------------------------------------------------------------------------------------
    // Acceptance 2: Dynamic Transit Simulation & Delay-Risk Evaluation
    // -------------------------------------------------------------------------------------------------
    // Set promisedDeliveryAt to a past deadline relative to estimated transit time to simulate delay
    await prisma.order.update({
      where: { id: orderId },
      data: { promisedDeliveryAt: new Date(Date.now() - 5 * 60 * 1000) }, // 5 minutes in the past
    })

    // Run delay risk scan
    await agent.post('/api/v1/delay-risks/scan').set('X-CSRF-Token', csrfToken).expect(200)

    // Verify order appears in At-Risk Deliveries API
    const delayRisksRes = await agent.get('/api/v1/delay-risks').expect(200)
    const atRiskOrder = delayRisksRes.body.data.find((item: { orderId: string }) => item.orderId === orderId)
    assert.ok(atRiskOrder, 'Late simulated delivery must appear in At-Risk Deliveries')
    assert.equal(atRiskOrder.orderStatus, 'in_transit')
    assert.equal(atRiskOrder.riskLevel, 'high')
    assert.ok(atRiskOrder.forecastDeliveryAt, 'In-transit delay risk must expose a forecast delivery time')
    assert.match(atRiskOrder.explanation, /beyond the promised deadline/)

    // -------------------------------------------------------------------------------------------------
    // Acceptance 3: Programmatic Delivery Completion & Timestamp Recording
    // -------------------------------------------------------------------------------------------------
    const simDeliveredTime = new Date('2026-11-24T10:45:00.000Z')
    const completedRes = await agent
      .post(`/api/v1/orders/${orderId}/status`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        status: 'delivered',
        version: inTransitRes.body.data.version,
        note: 'Delivered programmatically without manual photo upload.',
        simulatedAt: simDeliveredTime.toISOString(),
        driverLocation: { latitude: dropoffLat, longitude: dropoffLon, label: 'Sim Dropoff Point' },
      })
      .expect(200)

    assert.equal(completedRes.body.data.status, 'delivered')

    // Verify order deliveredAt is recorded using simulated time
    const completedOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderId } })
    assert.ok(completedOrder.deliveredAt !== null)
    assert.equal(completedOrder.deliveredAt.toISOString(), simDeliveredTime.toISOString())

    // Verify assignment marked COMPLETED
    const completedAssignment = await prisma.assignment.findFirstOrThrow({
      where: { orderId, driverId: testDriver.id },
    })
    assert.equal(completedAssignment.status, AssignmentStatus.COMPLETED)
    assert.ok(completedAssignment.completedAt !== null)
    assert.equal(completedAssignment.completedAt.toISOString(), simDeliveredTime.toISOString())

    // Verify driver capacity released to AVAILABLE
    const releasedDriver = await prisma.driver.findUniqueOrThrow({ where: { id: testDriver.id } })
    assert.equal(releasedDriver.status, DriverStatus.AVAILABLE)

    // -------------------------------------------------------------------------------------------------
    // Acceptance 4: On-Time Delivery Rate Measurement & Dashboard Verification
    // Controlled test set of 10 simulated deliveries with 8 completed on time and 2 late -> 80% on-time
    // -------------------------------------------------------------------------------------------------
    const controlledOrg = await prisma.organization.create({
      data: {
        slug: `controlled-test-${randomUUID()}`,
        name: 'Controlled On-Time Rate Test Org',
      },
    })
    const controlledAdmin = await prisma.user.create({
      data: {
        organizationId: controlledOrg.id,
        email: `ctrl-admin-${randomUUID()}@dispatchiq.test`,
        displayName: 'Controlled Org Admin',
        role: UserRole.ADMIN,
        passwordHash: await hashPassword(password),
      },
    })
    await prisma.driver.create({
      data: {
        organizationId: controlledOrg.id,
        referenceCode: `CTRL-D-${randomUUID().slice(0, 5).toUpperCase()}`,
        name: 'Controlled Driver',
        vehicleLabel: `CTRL-V-${randomUUID().slice(0, 4)}`,
        vehicleType: 'bike',
        capacity: 5,
        isOnDuty: true,
        status: DriverStatus.AVAILABLE,
      },
    })

    const controlledOrderIds: string[] = []
    const nowMs = Date.now()
    // Seed 8 on-time delivered orders: delivered_at <= promised_delivery_at
    for (let i = 1; i <= 8; i++) {
      const deliveredTime = new Date(nowMs - 30 * 60 * 1000)
      const promisedTime = new Date(nowMs - 10 * 60 * 1000) // promised is later -> on-time
      const ord = await prisma.order.create({
        data: {
          organizationId: controlledOrg.id,
          referenceCode: `CTRL-ON-${i}-${randomUUID().slice(0, 4)}`,
          customerName: `On-Time Customer ${i}`,
          pickupLabel: 'Depot',
          dropoffLabel: 'Destination',
          status: OrderStatus.DELIVERED,
          estimatedDeliveryMinutes: 20,
          deliveredAt: deliveredTime,
          promisedDeliveryAt: promisedTime,
        },
      })
      controlledOrderIds.push(ord.id)
    }

    // Seed 2 late delivered orders: delivered_at > promised_delivery_at
    for (let i = 1; i <= 2; i++) {
      const deliveredTime = new Date(nowMs - 10 * 60 * 1000)
      const promisedTime = new Date(nowMs - 30 * 60 * 1000) // delivered is 20 min past promised -> late
      const ord = await prisma.order.create({
        data: {
          organizationId: controlledOrg.id,
          referenceCode: `CTRL-LATE-${i}-${randomUUID().slice(0, 4)}`,
          customerName: `Late Customer ${i}`,
          pickupLabel: 'Depot',
          dropoffLabel: 'Destination',
          status: OrderStatus.DELIVERED,
          estimatedDeliveryMinutes: 20,
          deliveredAt: deliveredTime,
          promisedDeliveryAt: promisedTime,
        },
      })
      controlledOrderIds.push(ord.id)
    }

    // Login as controlled admin and query dashboard overview
    const controlledAgent = request.agent(app)
    await controlledAgent.post('/api/v1/auth/login').send({ email: controlledAdmin.email, password }).expect(200)

    const dashboardRes = await controlledAgent.get('/api/v1/dashboard/overview').expect(200)
    assert.equal(dashboardRes.body.data.completedDeliveries, 10, 'Must report 10 completed deliveries')
    assert.equal(dashboardRes.body.data.onTime.evaluatedDeliveries, 10, 'Must evaluate 10 deliveries')
    assert.equal(dashboardRes.body.data.onTime.onTimeDeliveries, 8, 'Must report 8 on-time deliveries')
    assert.equal(dashboardRes.body.data.onTime.rate, 80, 'Must report exactly 80.00% on-time rate')

    // Cleanup controlled org
    await prisma.order.deleteMany({ where: { id: { in: controlledOrderIds } } })
    await prisma.driver.deleteMany({ where: { organizationId: controlledOrg.id } })
    await prisma.session.deleteMany({ where: { userId: controlledAdmin.id } })
    await prisma.user.deleteMany({ where: { organizationId: controlledOrg.id } })
    await prisma.organization.delete({ where: { id: controlledOrg.id } })
  } finally {
    // Cleanup test driver and orders
    await prisma.delayRiskPrediction.deleteMany({ where: { orderId: { in: createdOrderIds } } })
    await prisma.deliveryEvent.deleteMany({ where: { orderId: { in: createdOrderIds } } })
    await prisma.assignment.deleteMany({ where: { orderId: { in: createdOrderIds } } })
    await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } })
    await prisma.driverLocation.deleteMany({ where: { driverId: testDriver.id } })
    await prisma.locationHistory.deleteMany({ where: { driverId: testDriver.id } })
    await prisma.driver.deleteMany({ where: { id: testDriver.id } })
    await prisma.session.deleteMany({ where: { userId: admin.id } })
    await prisma.auditLog.deleteMany({ where: { actorUserId: admin.id } })
    await prisma.user.deleteMany({ where: { id: admin.id } })
    await disconnectDatabase()
  }
})
