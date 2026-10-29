import type { RequestHandler } from 'express'
import { createDriverBodySchema, driverActivationBodySchema, driverListQuerySchema, driverOrdersQuerySchema, driverParamsSchema, updateDriverBodySchema } from '../validators/driver.validators.js'
import { createDriver, getDriver, getDriverOrders, getDrivers, setDriverActive, updateDriver } from '../services/driver.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { sendSuccess } from '../utils/api-response.js'

export const listDrivers: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const query = driverListQuerySchema.parse(request.query)
  const result = await getDrivers(context, query)
  sendSuccess(request, response, result.items, { meta: { page: query.page, pageSize: query.pageSize, total: result.total } })
}

export const getDriverDetails: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { driverId } = driverParamsSchema.parse(request.params)
  sendSuccess(request, response, await getDriver(context, driverId))
}

export const createDriverRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const input = createDriverBodySchema.parse(request.body)
  sendSuccess(request, response, await createDriver(context, input, request.requestId), { statusCode: 201 })
}

export const updateDriverRecord: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { driverId } = driverParamsSchema.parse(request.params)
  const input = updateDriverBodySchema.parse(request.body)
  sendSuccess(request, response, await updateDriver(context, driverId, input, request.requestId))
}

const setActive = (isActive: boolean): RequestHandler => async (request, response) => {
  const context = getAuthenticationContext(request)
  const { driverId } = driverParamsSchema.parse(request.params)
  const { version } = driverActivationBodySchema.parse(request.body)
  sendSuccess(request, response, await setDriverActive(context, driverId, version, isActive, request.requestId))
}

export const activateDriver = setActive(true)
export const deactivateDriver = setActive(false)

export const listDriverOrders: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const { driverId } = driverParamsSchema.parse(request.params)
  const query = driverOrdersQuerySchema.parse(request.query)
  const result = await getDriverOrders(context, driverId, query)
  sendSuccess(request, response, result.items, { meta: { page: query.page, pageSize: query.pageSize, total: result.total } })
}
