import type { DispatchOrder, DispatchRecommendation } from '../types/dispatch'

export const dispatchCenterInitialOrders: readonly DispatchOrder[] = [
  {
    id: 'DQ-3482', customerName: 'Hameed Ali', priority: 'high', status: 'unassigned', requestedLabel: '2 min ago', requestedAt: '2026-10-28T14:44:00+05:00', estimatedDeliveryMinutes: 18,
    pickup: { latitude: 29.3956, longitude: 71.6838, label: 'Model Town, Bahawalpur' },
    dropoff: { latitude: 29.3774, longitude: 71.6626, label: 'Satellite Town, Bahawalpur' },
  },
  {
    id: 'DQ-3510', customerName: 'Ayesha Noor', priority: 'urgent', status: 'unassigned', requestedLabel: '5 min ago', requestedAt: '2026-10-28T14:40:00+05:00', estimatedDeliveryMinutes: 22,
    pickup: { latitude: 29.3956, longitude: 71.6838, label: 'Model Town, Bahawalpur' },
    dropoff: { latitude: 29.3633, longitude: 71.6763, label: 'Abbasia Town, Bahawalpur' },
  },
  {
    id: 'DQ-3495', customerName: 'Sana Iqbal', priority: 'normal', status: 'unassigned', requestedLabel: '8 min ago', requestedAt: '2026-10-28T14:37:00+05:00', estimatedDeliveryMinutes: 16,
    pickup: { latitude: 29.3837, longitude: 71.6921, label: 'Commercial Area, Bahawalpur' },
    dropoff: { latitude: 29.3883, longitude: 71.6524, label: 'Civil Lines, Bahawalpur' },
  },
]

export const dispatchRecommendations: readonly DispatchRecommendation[] = [
  {
    id: 'rec-dq-3482-ahmed', orderId: 'DQ-3482', driverId: 'drv-ahmed-raza', compatibilityScore: 96, pickupEtaMinutes: 7,
    factors: [
      { id: 'proximity', title: 'Closest available driver', detail: 'Ahmed is 7 min from the pickup area.' },
      { id: 'capacity', title: 'No active orders', detail: 'Immediate capacity is available for this request.' },
      { id: 'reliability', title: 'Strong service history', detail: '4.9 rating and consistent on-time performance.' },
    ],
  },
  {
    id: 'rec-dq-3510-ahmed', orderId: 'DQ-3510', driverId: 'drv-ahmed-raza', compatibilityScore: 94, pickupEtaMinutes: 8,
    factors: [
      { id: 'proximity', title: 'Pickup is nearby', detail: 'Ahmed can reach Model Town in about 8 min.' },
      { id: 'capacity', title: 'No active orders', detail: 'This driver can accept another delivery now.' },
      { id: 'route', title: 'Efficient route fit', detail: 'The drop-off aligns with the current service zone.' },
    ],
  },
  {
    id: 'rec-dq-3495-bilal', orderId: 'DQ-3495', driverId: 'drv-bilal-ahmed', compatibilityScore: 89, pickupEtaMinutes: 10,
    factors: [
      { id: 'proximity', title: 'Near the pickup', detail: 'Bilal is already operating in Commercial Area.' },
      { id: 'route', title: 'Same delivery zone', detail: 'Civil Lines is on the current service corridor.' },
      { id: 'reliability', title: 'Reliable completion rate', detail: '4.8 rating across completed deliveries.' },
    ],
  },
]

export const defaultNewOrderRecommendation: Omit<DispatchRecommendation, 'id' | 'orderId'> = {
  driverId: 'drv-ahmed-raza', compatibilityScore: 92, pickupEtaMinutes: 9,
  factors: [
    { id: 'capacity', title: 'Capacity available', detail: 'Ahmed has no active orders in this demo.' },
    { id: 'coverage', title: 'Within service coverage', detail: 'The entered route is available for dispatch.' },
    { id: 'reliability', title: 'Reliable driver profile', detail: 'The mock profile has a 4.9 service rating.' },
  ],
}

export function getDispatchRecommendation(orderId: string): DispatchRecommendation {
  const savedRecommendation = dispatchRecommendations.find((recommendation) => recommendation.orderId === orderId)
  return savedRecommendation ?? { id: `rec-${orderId.toLowerCase()}-default`, orderId, ...defaultNewOrderRecommendation }
}
