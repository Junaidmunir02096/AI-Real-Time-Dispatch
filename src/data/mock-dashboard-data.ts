import type { DashboardDispatchRecommendation, FleetMapMarker, RecentDelivery } from '../types/dispatch'

export const fleetMapMarkers: readonly FleetMapMarker[] = [
  { id: 'fleet-201', label: 'Driver AM-201', driverId: 'drv-bilal-ahmed', status: 'on_trip', tone: 'brand', x: 15, y: 20 },
  { id: 'fleet-152', label: 'Driver AM-152', status: 'on_trip', tone: 'brand', x: 44, y: 28 },
  { id: 'fleet-174', label: 'Driver AM-174', status: 'on_trip', tone: 'brand', x: 75, y: 20 },
  { id: 'fleet-101', label: 'Driver AM-101', driverId: 'drv-ahmed-raza', status: 'available', tone: 'success', x: 24, y: 61 },
  { id: 'fleet-133', label: 'Driver AM-133', status: 'available', tone: 'success', x: 55, y: 70 },
  { id: 'fleet-191', label: 'Driver AM-191', status: 'on_trip', tone: 'warning', x: 82, y: 62 },
  { id: 'fleet-121', label: 'Driver AM-121', status: 'available', tone: 'success', x: 92, y: 84 },
]

export const dashboardDispatchRecommendation: DashboardDispatchRecommendation = {
  assignmentId: 'asg-dq-3482-ahmed-raza',
  orderId: 'DQ-3482',
  priority: 'high',
  pickupLabel: 'Model Town',
  dropoffLabel: 'Satellite Town',
  driverId: 'drv-ahmed-raza',
  driverName: 'Ahmed Raza',
  driverStatus: 'available',
  activeOrderCount: 0,
  pickupEtaMinutes: 7,
  confidence: 0.96,
}

export const recentDeliveries: readonly RecentDelivery[] = [
  {
    id: 'DQ-3479',
    driverId: 'drv-bilal-ahmed',
    driverName: 'Bilal Ahmed',
    driverStatus: 'on_trip',
    zone: 'Commercial Area',
    etaMinutes: 12,
    status: 'in_transit',
  },
]
