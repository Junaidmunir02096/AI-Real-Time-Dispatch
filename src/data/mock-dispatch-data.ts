import type { Assignment, DashboardMetric, Driver, Order } from '../types/dispatch'

export const drivers: readonly Driver[] = [
  {
    id: 'drv-ahmed-raza', name: 'Ahmed Raza', initials: 'AR', status: 'available', activeOrderCount: 0, rating: 4.9,
    currentLocation: { latitude: 29.3956, longitude: 71.6838, label: 'Model Town, Bahawalpur' },
  },
  {
    id: 'drv-bilal-ahmed', name: 'Bilal Ahmed', initials: 'BA', status: 'on_trip', activeOrderCount: 1, rating: 4.8,
    currentLocation: { latitude: 29.3837, longitude: 71.6921, label: 'Commercial Area, Bahawalpur' },
  },
  {
    id: 'drv-sara-khan', name: 'Sara Khan', initials: 'SK', status: 'available', activeOrderCount: 0, rating: 4.9,
    currentLocation: { latitude: 29.3883, longitude: 71.6524, label: 'Civil Lines, Bahawalpur' },
  },
]

export const orders: readonly Order[] = [
  {
    id: 'DQ-3482', priority: 'high', status: 'unassigned', requestedAt: '2026-10-28T14:44:00+05:00', estimatedDeliveryMinutes: 18,
    pickup: { latitude: 29.3956, longitude: 71.6838, label: 'Model Town, Bahawalpur' },
    dropoff: { latitude: 29.3774, longitude: 71.6626, label: 'Satellite Town, Bahawalpur' },
  },
  {
    id: 'DQ-3510', priority: 'high', status: 'unassigned', requestedAt: '2026-10-28T14:40:00+05:00', estimatedDeliveryMinutes: 18,
    pickup: { latitude: 29.3956, longitude: 71.6838, label: 'Model Town, Bahawalpur' },
    dropoff: { latitude: 29.3633, longitude: 71.6763, label: 'Abbasia Town, Bahawalpur' },
  },
  {
    id: 'DQ-3479', priority: 'normal', status: 'in_transit', requestedAt: '2026-10-28T14:12:00+05:00', estimatedDeliveryMinutes: 12,
    pickup: { latitude: 29.3956, longitude: 71.6838, label: 'Model Town, Bahawalpur' },
    dropoff: { latitude: 29.3774, longitude: 71.6626, label: 'Satellite Town, Bahawalpur' },
  },
]

export const assignments: readonly Assignment[] = [
  {
    id: 'asg-dq-3510-ahmed-raza', orderId: 'DQ-3510', driverId: 'drv-ahmed-raza', confidence: 0.96, pickupEtaMinutes: 7, status: 'recommended',
    reasons: [
      { id: 'capacity', title: 'No active orders', detail: 'Capacity available' },
      { id: 'proximity', title: 'Pickup within 7 min', detail: 'Estimated by route service' },
      { id: 'risk', title: 'Lower delay risk', detail: 'Predicted by ML model' },
    ],
  },
]

export const dashboardMetrics: readonly DashboardMetric[] = [
  { id: 'activeDeliveries', label: 'Active Deliveries', value: '128', trend: '+12.8% vs yesterday', trendDirection: 'positive' },
  { id: 'onlineDrivers', label: 'Online Drivers', value: '42', trend: '36 available / 6 on trip', trendDirection: 'positive' },
  { id: 'averageEta', label: 'Avg. Delivery ETA', value: '18 min', trend: '-2.4 min vs last week', trendDirection: 'positive' },
  { id: 'onTimeRate', label: 'On-Time Rate', value: '94.6%', trend: '+3.2% this month', trendDirection: 'positive' },
]
