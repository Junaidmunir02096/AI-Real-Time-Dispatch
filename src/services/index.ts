import { environment } from '../config/environment'
import type { AppServices } from './contracts'
import { mockServices } from './mock/mock-services'
import { createRestServices } from './rest/create-rest-services'
import { RestApiClient } from './api-client'

// Choose data source: 'rest' when VITE_DATA_SOURCE=rest, otherwise 'mock'
const dataSource = environment.dataSource

let appServices: AppServices
let activeDataSource: string
let apiClient: RestApiClient | undefined

if (dataSource === 'rest') {
  apiClient = new RestApiClient()
  appServices = createRestServices(apiClient)
  activeDataSource = 'rest'
} else {
  appServices = mockServices
  activeDataSource = 'mock'
}

export function setGlobalCsrfToken(token: string | null) {
  if (apiClient) {
    apiClient.setCsrfToken(token)
  }
}

export { appServices, activeDataSource, apiClient }

export type { AppServices } from './contracts'
export { createRestServices }
export type { ApiClient, ApiEnvelope, ApiRequest, ApiResponse } from './api-contract'