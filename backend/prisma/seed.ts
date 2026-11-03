import 'dotenv/config'
import { z } from 'zod'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, DeliveryEventType, DispatchDecisionType, DriverStatus, OrderPriority, OrderStatus, UserRole } from '../src/generated/prisma/enums.js'
import { hashPassword } from '../src/security/password.js'

const ids = {
  organization: '10000000-0000-4000-8000-000000000001',
  dispatcher: '20000000-0000-4000-8000-000000000001',
  operationsUser: '20000000-0000-4000-8000-000000000002',
  admin: '20000000-0000-4000-8000-000000000003',
  driverUser: '20000000-0000-4000-8000-000000000004',
  driverA: '30000000-0000-4000-8000-000000000001',
  driverB: '30000000-0000-4000-8000-000000000002',
  driverC: '30000000-0000-4000-8000-000000000003',
  orderActive: '40000000-0000-4000-8000-000000000001',
  orderPending: '40000000-0000-4000-8000-000000000002',
  orderAssigned: '40000000-0000-4000-8000-000000000003',
  decisionActive: '50000000-0000-4000-8000-000000000001',
  decisionPending: '50000000-0000-4000-8000-000000000002',
  assignmentActive: '60000000-0000-4000-8000-000000000001',
  assignmentAssigned: '60000000-0000-4000-8000-000000000002',
  eventCreated: '70000000-0000-4000-8000-000000000001',
  eventAssigned: '70000000-0000-4000-8000-000000000002',
  eventTransit: '70000000-0000-4000-8000-000000000003',
  eventOrderAssigned: '70000000-0000-4000-8000-000000000004',
  auditSeed: '80000000-0000-4000-8000-000000000001',
} as const

const adminSeedSchema = z.object({
  email: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
  displayName: z.string().trim().min(2).max(160),
  password: z.string().min(12).max(128),
})

const driverSeedSchema = adminSeedSchema.extend({
  email: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
})

async function seed() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development seed data must not run in production.')
  }

  await prisma.organization.upsert({
    where: { slug: 'dispatchiq-demo' },
    update: {
      name: 'DispatchIQ Demo Logistics',
      baseCity: 'Demo City',
      supportEmail: 'operations@dispatchiq.test',
    },
    create: {
      id: ids.organization,
      slug: 'dispatchiq-demo',
      name: 'DispatchIQ Demo Logistics',
      baseCity: 'Demo City',
      supportEmail: 'operations@dispatchiq.test',
    },
  })

  await prisma.user.upsert({
    where: { organizationId_email: { organizationId: ids.organization, email: 'dispatcher@dispatchiq.test' } },
    update: { displayName: 'Demo Dispatcher', role: UserRole.DISPATCHER, isActive: true },
    create: { id: ids.dispatcher, organizationId: ids.organization, email: 'dispatcher@dispatchiq.test', displayName: 'Demo Dispatcher', role: UserRole.DISPATCHER },
  })

  await prisma.user.upsert({
    where: { organizationId_email: { organizationId: ids.organization, email: 'manager@dispatchiq.test' } },
    update: { displayName: 'Demo Operations User', role: UserRole.DISPATCHER, isActive: true },
    create: { id: ids.operationsUser, organizationId: ids.organization, email: 'manager@dispatchiq.test', displayName: 'Demo Operations User', role: UserRole.DISPATCHER },
  })

  const configuredAdminPassword = process.env.SEED_ADMIN_PASSWORD?.trim()
  if (configuredAdminPassword) {
    const admin = adminSeedSchema.parse({
      email: process.env.SEED_ADMIN_EMAIL,
      displayName: process.env.SEED_ADMIN_NAME,
      password: configuredAdminPassword,
    })
    const passwordHash = await hashPassword(admin.password)

    await prisma.user.upsert({
      where: { email: admin.email },
      update: { displayName: admin.displayName, role: UserRole.ADMIN, isActive: true, passwordHash },
      create: {
        id: ids.admin,
        organizationId: ids.organization,
        email: admin.email,
        displayName: admin.displayName,
        role: UserRole.ADMIN,
        passwordHash,
      },
    })
  } else {
    console.log('Development admin seed skipped: set SEED_ADMIN_PASSWORD in the ignored backend/.env file.')
  }

  const drivers = [
    { id: ids.driverA, referenceCode: 'DRV-1001', name: 'Ahmed Raza', status: DriverStatus.AVAILABLE, isOnDuty: true, vehicleLabel: 'LEA-8291', vehicleType: 'Honda City', capacity: 3, rating: 4.9 },
    { id: ids.driverB, referenceCode: 'DRV-1002', name: 'Bilal Ahmed', status: DriverStatus.ON_TRIP, isOnDuty: true, vehicleLabel: 'BWP-3094', vehicleType: 'Suzuki Alto', capacity: 3, rating: 4.8 },
    { id: ids.driverC, referenceCode: 'DRV-1003', name: 'Sara Khan', status: DriverStatus.AVAILABLE, isOnDuty: true, vehicleLabel: 'LEA-7410', vehicleType: 'Toyota Yaris', capacity: 2, rating: 4.9 },
  ] as const

  for (const driver of drivers) {
    await prisma.driver.upsert({
      where: { organizationId_referenceCode: { organizationId: ids.organization, referenceCode: driver.referenceCode } },
      update: { name: driver.name, status: driver.status, isOnDuty: driver.isOnDuty, vehicleLabel: driver.vehicleLabel, vehicleType: driver.vehicleType, capacity: driver.capacity, rating: driver.rating },
      create: { ...driver, organizationId: ids.organization },
    })
  }

  const seededLocationAt = new Date()
  for (const [driverId, latitude, longitude] of [
    [ids.driverA, 29.3956, 71.6836],
    [ids.driverB, 29.4001, 71.6844],
    [ids.driverC, 30.0000, 70.0000],
  ] as const) {
    await prisma.driverLocation.upsert({
      where: { driverId },
      update: { latitude, longitude, recordedAt: seededLocationAt, receivedAt: seededLocationAt },
      create: { organizationId: ids.organization, driverId, latitude, longitude, recordedAt: seededLocationAt, receivedAt: seededLocationAt },
    })
  }

  const configuredDriverPassword = process.env.SEED_DRIVER_PASSWORD?.trim()
  if (configuredDriverPassword) {
    const driverUser = driverSeedSchema.parse({
      email: process.env.SEED_DRIVER_EMAIL,
      displayName: process.env.SEED_DRIVER_NAME,
      password: configuredDriverPassword,
    })
    const passwordHash = await hashPassword(driverUser.password)
    await prisma.user.upsert({
      where: { email: driverUser.email },
      update: { displayName: driverUser.displayName, role: UserRole.DRIVER, isActive: true, passwordHash },
      create: {
        id: ids.driverUser,
        organizationId: ids.organization,
        email: driverUser.email,
        displayName: driverUser.displayName,
        role: UserRole.DRIVER,
        passwordHash,
      },
    })
    await prisma.driver.update({ where: { id: ids.driverA }, data: { userId: ids.driverUser } })
  } else {
    console.log('Development driver seed skipped: set SEED_DRIVER_PASSWORD in the ignored backend/.env file.')
  }

  const orders = [
    { id: ids.orderActive, referenceCode: 'DQ-3479', customerName: 'Demo Customer A', pickupLabel: 'Demo Hub Alpha', pickupLatitude: 29.3956, pickupLongitude: 71.6836, dropoffLabel: 'Demo Zone Beta', dropoffLatitude: 29.401, dropoffLongitude: 71.69, priority: OrderPriority.NORMAL, status: OrderStatus.IN_TRANSIT, requestedAt: new Date('2026-10-28T09:12:00.000Z'), promisedDeliveryAt: new Date('2026-10-28T10:00:00.000Z'), estimatedDeliveryMinutes: 12 },
    { id: ids.orderPending, referenceCode: 'DQ-3482', customerName: 'Demo Customer B', pickupLabel: 'Demo Hub Alpha', pickupLatitude: 29.3956, pickupLongitude: 71.6836, dropoffLabel: 'Demo Zone Gamma', dropoffLatitude: 29.389, dropoffLongitude: 71.692, priority: OrderPriority.HIGH, status: OrderStatus.UNASSIGNED, requestedAt: new Date(), promisedDeliveryAt: new Date(Date.now() + 60 * 60 * 1000), estimatedDeliveryMinutes: 18 },
    { id: ids.orderAssigned, referenceCode: 'DQ-3510', customerName: 'Demo Customer C', pickupLabel: 'Demo Hub Delta', pickupLatitude: 29.4001, pickupLongitude: 71.6844, dropoffLabel: 'Demo Zone Beta', dropoffLatitude: 29.401, dropoffLongitude: 71.69, priority: OrderPriority.URGENT, status: OrderStatus.ASSIGNED, requestedAt: new Date('2026-10-28T09:40:00.000Z'), promisedDeliveryAt: new Date('2026-10-28T10:10:00.000Z'), estimatedDeliveryMinutes: 22 },
  ] as const

  for (const order of orders) {
    await prisma.order.upsert({
      where: { organizationId_referenceCode: { organizationId: ids.organization, referenceCode: order.referenceCode } },
      update: { customerName: order.customerName, pickupLabel: order.pickupLabel, pickupLatitude: order.pickupLatitude, pickupLongitude: order.pickupLongitude, dropoffLabel: order.dropoffLabel, dropoffLatitude: order.dropoffLatitude, dropoffLongitude: order.dropoffLongitude, priority: order.priority, status: order.status, requestedAt: order.requestedAt, promisedDeliveryAt: order.promisedDeliveryAt, estimatedDeliveryMinutes: order.estimatedDeliveryMinutes },
      create: { ...order, organizationId: ids.organization },
    })
  }

  await prisma.dispatchDecision.upsert({
    where: { id: ids.decisionActive },
    update: {},
    create: {
      id: ids.decisionActive,
      organizationId: ids.organization,
      orderId: ids.orderActive,
      driverId: ids.driverB,
      actorUserId: ids.dispatcher,
      type: DispatchDecisionType.APPROVAL,
      score: 91,
      pickupEtaMinutes: 8,
      policyVersion: 'demo-heuristic-v1',
      reason: 'Approved fictional development assignment.',
      factors: [{ code: 'capacity', detail: 'Capacity was available in the fictional development scenario.' }],
    },
  })

  await prisma.dispatchDecision.upsert({
    where: { id: ids.decisionPending },
    update: {},
    create: {
      id: ids.decisionPending,
      organizationId: ids.organization,
      orderId: ids.orderPending,
      driverId: ids.driverA,
      type: DispatchDecisionType.RECOMMENDATION,
      score: 96,
      pickupEtaMinutes: 7,
      policyVersion: 'demo-heuristic-v1',
      reason: 'Fictional deterministic recommendation for development only.',
      factors: [{ code: 'capacity', detail: 'No active assignments in the fictional development scenario.' }],
      expiresAt: new Date('2026-10-28T10:00:00.000Z'),
    },
  })

  await prisma.assignment.upsert({
    where: { id: ids.assignmentActive },
    update: { status: AssignmentStatus.ACTIVE },
    create: {
      id: ids.assignmentActive,
      organizationId: ids.organization,
      orderId: ids.orderActive,
      driverId: ids.driverB,
      dispatchDecisionId: ids.decisionActive,
      status: AssignmentStatus.ACTIVE,
      pickupEtaMinutes: 8,
      approvedByUserId: ids.dispatcher,
      approvedAt: new Date('2026-10-28T09:15:00.000Z'),
      startedAt: new Date('2026-10-28T09:20:00.000Z'),
    },
  })

  await prisma.assignment.upsert({
    where: { id: ids.assignmentAssigned },
    update: { driverId: ids.driverA, status: AssignmentStatus.APPROVED },
    create: {
      id: ids.assignmentAssigned,
      organizationId: ids.organization,
      orderId: ids.orderAssigned,
      driverId: ids.driverA,
      status: AssignmentStatus.APPROVED,
      approvedByUserId: ids.dispatcher,
      approvedAt: new Date('2026-10-28T09:45:00.000Z'),
    },
  })

  const events = [
    { id: ids.eventCreated, type: DeliveryEventType.ORDER_CREATED, fromStatus: null, toStatus: OrderStatus.UNASSIGNED, occurredAt: new Date('2026-10-28T09:12:00.000Z') },
    { id: ids.eventAssigned, type: DeliveryEventType.DRIVER_ASSIGNED, fromStatus: OrderStatus.UNASSIGNED, toStatus: OrderStatus.ASSIGNED, occurredAt: new Date('2026-10-28T09:15:00.000Z') },
    { id: ids.eventTransit, type: DeliveryEventType.IN_TRANSIT, fromStatus: OrderStatus.ASSIGNED, toStatus: OrderStatus.IN_TRANSIT, occurredAt: new Date('2026-10-28T09:20:00.000Z') },
  ] as const

  for (const event of events) {
    await prisma.deliveryEvent.upsert({
      where: { id: event.id },
      update: {},
      create: { ...event, organizationId: ids.organization, orderId: ids.orderActive, assignmentId: ids.assignmentActive, actorUserId: ids.dispatcher },
    })
  }


  await prisma.deliveryEvent.upsert({
    where: { id: ids.eventOrderAssigned },
    update: {},
    create: {
      id: ids.eventOrderAssigned,
      organizationId: ids.organization,
      orderId: ids.orderAssigned,
      assignmentId: ids.assignmentAssigned,
      actorUserId: ids.dispatcher,
      type: DeliveryEventType.DRIVER_ASSIGNED,
      fromStatus: OrderStatus.UNASSIGNED,
      toStatus: OrderStatus.ASSIGNED,
      note: 'Fictional assignment for the driver portal demonstration.',
      occurredAt: new Date('2026-10-28T09:45:00.000Z'),
    },
  })

  await prisma.auditLog.upsert({
    where: { id: ids.auditSeed },
    update: {},
    create: {
      id: ids.auditSeed,
      organizationId: ids.organization,
      actorUserId: ids.dispatcher,
      action: 'development.seed.created',
      entityType: 'organization',
      entityId: ids.organization,
      details: { source: 'fictional-development-seed' },
    },
  })
}

seed()
  .then(async () => {
    console.log('DispatchIQ fictional development data seeded successfully.')
    await disconnectDatabase()
  })
  .catch(async (error: unknown) => {
    console.error('DispatchIQ development seed failed.', error)
    await disconnectDatabase()
    process.exit(1)
  })
