import { io } from 'socket.io-client'
import { environment } from '../config/environment'
import type { AppNotification } from '../types/dispatch'

export interface NotificationRealtimeEvent extends AppNotification {
  unreadCount: number
}

interface OrderStatusRealtimeEvent {
  orderId: string
  status: string
  version: number
}

export function shouldRefreshForOrderEvent(currentVersion: number | undefined, eventVersion: number) {
  return currentVersion === undefined || eventVersion > currentVersion
}

function createAuthenticatedSocket() {
  const socket = io(environment.socketUrl, { withCredentials: true, transports: ['websocket', 'polling'], reconnectionAttempts: 5 })
  return socket
}

export function subscribeToNotifications(onNotification: (event: NotificationRealtimeEvent) => void, onReconnect?: () => void) {
  const socket = createAuthenticatedSocket()
  let hasConnected = false
  socket.on('connect', () => {
    if (hasConnected) onReconnect?.()
    hasConnected = true
  })
  socket.on('notification:created', onNotification)
  return () => { socket.disconnect() }
}

export function subscribeToOrderStatus(onStatus: (event: OrderStatusRealtimeEvent) => void, onReconnect?: () => void) {
  const socket = createAuthenticatedSocket()
  let hasConnected = false
  socket.on('connect', () => {
    if (hasConnected) onReconnect?.()
    hasConnected = true
  })
  socket.on('order:status.updated', onStatus)
  return () => { socket.disconnect() }
}

export function subscribeToDriverDuty(onDuty: () => void) {
  const socket = createAuthenticatedSocket()
  let hasConnected = false
  socket.on('connect', () => {
    if (hasConnected) onDuty()
    hasConnected = true
  })
  socket.on('driver:duty.updated', onDuty)
  return () => { socket.disconnect() }
}

export function subscribeToFleetUpdates(onUpdate: () => void) {
  const socket = createAuthenticatedSocket()
  let hasConnected = false
  socket.on('connect', () => {
    if (hasConnected) onUpdate()
    hasConnected = true
  })
  socket.on('driver:location.updated', onUpdate)
  socket.on('driver:duty.updated', onUpdate)
  socket.on('order:status.updated', onUpdate)
  return () => { socket.disconnect() }
}
