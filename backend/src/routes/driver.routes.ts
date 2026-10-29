import { Router } from 'express'
import { activateDriver, createDriverRecord, deactivateDriver, getDriverDetails, listDriverOrders, listDrivers, updateDriverRecord } from '../controllers/driver.controller.js'
import { UserRole } from '../generated/prisma/enums.js'
import { requireAuthentication, requireCsrfToken, requireRoles } from '../middleware/authentication.middleware.js'

export const driverRouter = Router()

driverRouter.use(requireAuthentication)

driverRouter.get('/', requireRoles(UserRole.ADMIN, UserRole.DISPATCHER), listDrivers)
driverRouter.post('/', requireRoles(UserRole.ADMIN), requireCsrfToken, createDriverRecord)
driverRouter.get('/:driverId/orders', requireRoles(UserRole.ADMIN, UserRole.DISPATCHER), listDriverOrders)
driverRouter.get('/:driverId', requireRoles(UserRole.ADMIN, UserRole.DISPATCHER), getDriverDetails)
driverRouter.patch('/:driverId', requireRoles(UserRole.ADMIN), requireCsrfToken, updateDriverRecord)
driverRouter.post('/:driverId/activate', requireRoles(UserRole.ADMIN), requireCsrfToken, activateDriver)
driverRouter.post('/:driverId/deactivate', requireRoles(UserRole.ADMIN), requireCsrfToken, deactivateDriver)
