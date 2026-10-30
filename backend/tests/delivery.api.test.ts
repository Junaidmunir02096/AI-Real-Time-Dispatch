import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma, disconnectDatabase } from '../src/database/prisma.js'
import { AssignmentStatus, OrderStatus } from '../src/generated/prisma/enums.js'
import { removePrivateEvidence } from '../src/utils/private-evidence-storage.js'

const driverEmail = process.env.SEED_DRIVER_EMAIL
const driverPassword = process.env.SEED_DRIVER_PASSWORD
const adminEmail = process.env.SEED_ADMIN_EMAIL
const adminPassword = process.env.SEED_ADMIN_PASSWORD
const jpegData = '/9j/4AAQSkZJRgABAQAAAQABAAD/'

test('delivery proof enforces driver ownership, validates evidence, and prevents duplicate completion', { skip: !driverEmail || !driverPassword || !adminEmail || !adminPassword }, async () => {
  if (!driverEmail || !driverPassword || !adminEmail || !adminPassword) {
    return
  }

  const app = createApp()
  const organization = await prisma.organization.findUniqueOrThrow({ where: { slug: 'dispatchiq-demo' } })
  const driverUser = await prisma.user.findUniqueOrThrow({ where: { email: driverEmail } })
  const driver = await prisma.driver.findFirstOrThrow({ where: { organizationId: organization.id, userId: driverUser.id } })
  const order = await prisma.order.create({
    data: {
      organizationId: organization.id,
      referenceCode: `POD-${randomUUID().slice(0, 8)}`,
      customerName: 'POD Test Recipient',
      pickupLabel: 'POD Test Pickup',
      dropoffLabel: 'POD Test Drop-off',
      status: OrderStatus.IN_TRANSIT,
      estimatedDeliveryMinutes: 20,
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

  try {
    const driverAgent = request.agent(app)
    const driverLogin = await driverAgent.post('/api/v1/auth/login').send({ email: driverEmail, password: driverPassword }).expect(200)
    const driverCsrf = driverLogin.body.data.csrfToken as string
    const adminAgent = request.agent(app)
    const adminLogin = await adminAgent.post('/api/v1/auth/login').send({ email: adminEmail, password: adminPassword }).expect(200)
    const adminCsrf = adminLogin.body.data.csrfToken as string

    await adminAgent
      .post(`/api/v1/delivery/orders/${order.id}/proof`)
      .set('X-CSRF-Token', adminCsrf)
      .send({ recipientName: 'Wrong Actor' })
      .expect(403)

    await driverAgent
      .post(`/api/v1/delivery/orders/${order.id}/proof`)
      .set('X-CSRF-Token', driverCsrf)
      .send({ recipientName: 'POD Test Recipient', photo: { contentType: 'image/jpeg', data: 'not-base64', fileName: 'evidence.jpg' } })
      .expect(422)

    const submitted = await driverAgent
      .post(`/api/v1/delivery/orders/${order.id}/proof`)
      .set('X-CSRF-Token', driverCsrf)
      .send({ recipientName: 'POD Test Recipient', notes: 'Received at front desk.', photo: { contentType: 'image/jpeg', data: jpegData, fileName: 'evidence.jpg' } })
      .expect(201)
    assert.equal(submitted.body.data.hasPhoto, true)

    await driverAgent
      .post(`/api/v1/delivery/orders/${order.id}/proof`)
      .set('X-CSRF-Token', driverCsrf)
      .send({ recipientName: 'Duplicate Recipient' })
      .expect(409)

    const details = await adminAgent.get(`/api/v1/delivery/orders/${order.id}/proof`).expect(200)
    assert.equal(details.body.data.proof.recipientName, 'POD Test Recipient')
    await adminAgent.get(`/api/v1/delivery/orders/${order.id}/proof/photo`).expect(200)
  } finally {
    const proof = await prisma.deliveryProof.findUnique({ where: { orderId: order.id } })
    await removePrivateEvidence(proof?.photoStorageKey)
    await removePrivateEvidence(proof?.signatureStorageKey)
    await prisma.deliveryProof.deleteMany({ where: { orderId: order.id } })
    await prisma.deliveryEvent.deleteMany({ where: { orderId: order.id } })
    await prisma.assignment.deleteMany({ where: { orderId: order.id } })
    await prisma.order.delete({ where: { id: order.id } })
    await disconnectDatabase()
  }
})
