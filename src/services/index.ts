import { environment } from '../config/environment'
import type { AppServices } from './contracts'
import { mockServices } from './mock/mock-services'

// The app intentionally remains mock-backed until a real ApiClient is supplied by backend integration.
export const appServices: AppServices = mockServices
export const activeDataSource = 'mock'
export const apiConfiguration = environment

export type { AppServices } from './contracts'
export { createRestServices } from './rest/create-rest-services'
export type { ApiClient, ApiEnvelope, ApiRequest, ApiResponse } from './api-contract'
