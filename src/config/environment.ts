type DataSource = 'mock' | 'rest'

const requestedDataSource = import.meta.env.VITE_DATA_SOURCE

export const environment = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1',
  dataSource: requestedDataSource === 'rest' ? 'rest' as DataSource : 'mock' as DataSource,
  socketUrl: import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:3000',
} as const
