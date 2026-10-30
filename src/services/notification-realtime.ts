import { io } from 'socket.io-client'
import { environment } from '../config/environment'
import type { AppNotification } from '../types/dispatch'

export interface NotificationRealtimeEvent extends AppNotification {
  unreadCount: number
}

export function subscribeToNotifications(onNotification: (event: NotificationRealtimeEvent) => void) {
  if (environment.dataSource !== 'rest') return () => undefined
  const socket = io(environment.socketUrl, { withCredentials: true, transports: ['websocket', 'polling'], reconnectionAttempts: 5 })
  socket.on('notification:created', onNotification)
  return () => { socket.disconnect() }
}
