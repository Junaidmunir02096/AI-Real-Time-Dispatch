type DataSource = 'mock' | 'rest'

const requestedDataSource = import.meta.env.VITE_DATA_SOURCE
const isProduction = import.meta.env.PROD
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1'
const socketUrl = import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:3000'

if (isProduction && (!apiBaseUrl.startsWith('https://') || !socketUrl.startsWith('https://'))) {
  throw new Error('Production frontend configuration requires HTTPS API and Socket.IO URLs.')
}

export const environment = {
  apiBaseUrl,
  dataSource: isProduction || requestedDataSource === 'rest' ? 'rest' as DataSource : 'mock' as DataSource,
  socketUrl,
} as const
