import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { prisma, disconnectDatabase } from '../../src/database/prisma.js'
import { AssignmentStatus } from '../../src/generated/prisma/enums.js'
import { listDriversByOrganization } from '../../src/repositories/driver.repository.js'
import { findOrganizationSummaryBySlug } from '../../src/repositories/organization.repository.js'
import { listOrdersByOrganization } from '../../src/repositories/order.repository.js'

after(async () => {
  await disconnectDatabase()
})

test('repositories read seeded organization relationships', async () => {
  const organization = await findOrganizationSummaryBySlug('dispatchiq-demo')

  assert.ok(organization)
  assert.ok(organization._count.users >= 3)
  assert.ok(organization._count.drivers >= 3)
  assert.ok(organization._count.orders >= 3)
  assert.ok(organization._count.assignments >= 1)

  const drivers = await listDriversByOrganization(organization.id)
  assert.ok(drivers.length >= 3)
  const seededDrivers = drivers.filter((driver) => ['DRV-1001', 'DRV-1002', 'DRV-1003'].includes(driver.referenceCode))
  assert.equal(seededDrivers.length, 3)
  assert.equal(seededDrivers.find((driver) => driver.referenceCode === 'DRV-1002')?.assignments.length, 1)
  assert.ok(seededDrivers.every((driver) => driver.currentLocation !== null))

  const orders = await listOrdersByOrganization(organization.id)
  assert.ok(orders.length >= 3)
  const seededOrders = orders.filter((order) => ['DQ-3479', 'DQ-3482', 'DQ-3510'].includes(order.referenceCode))
  assert.equal(seededOrders.length, 3)
  assert.equal(seededOrders.find((order) => order.referenceCode === 'DQ-3479')?.assignments[0]?.driver.referenceCode, 'DRV-1002')
})

test('migration created expected foreign keys, indexes, and check constraints', async () => {
  const indexes = await prisma.$queryRaw<Array<{ indexname: string }>>`
    SELECT indexname
    FROM pg_indexes
    WHERE schemaname = 'public'
  `
  const indexNames = new Set(indexes.map((index) => index.indexname))

  assert.ok(indexNames.has('assignments_one_active_per_order_key'))
  assert.ok(indexNames.has('orders_organization_id_status_requested_at_idx'))
  assert.ok(indexNames.has('location_history_driver_id_recorded_at_idx'))

  const constraints = await prisma.$queryRaw<Array<{ constraint_name: string; constraint_type: string }>>`
    SELECT constraint_name, constraint_type
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
  `
  const constraintNames = new Set(constraints.map((constraint) => constraint.constraint_name))

  assert.ok(constraintNames.has('assignments_order_id_fkey'))
  assert.ok(constraintNames.has('drivers_capacity_positive'))
  assert.ok(constraintNames.has('orders_pickup_coordinates_complete'))
})

test('database prevents a second active assignment for the same order', async () => {
  const existingAssignment = await prisma.assignment.findFirstOrThrow({
    where: { status: AssignmentStatus.ACTIVE },
  })

  await assert.rejects(() => prisma.assignment.create({
    data: {
      organizationId: existingAssignment.organizationId,
      orderId: existingAssignment.orderId,
      driverId: existingAssignment.driverId,
      status: AssignmentStatus.APPROVED,
    },
  }))
})
