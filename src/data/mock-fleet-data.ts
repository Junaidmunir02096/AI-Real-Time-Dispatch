import type { FleetDriver, FleetMapMarker } from '../types/dispatch'

export const fleetDrivers: readonly FleetDriver[] = [
  { id: 'drv-ahmed-raza', name: 'Ahmed Raza', initials: 'AR', status: 'available', activeOrderCount: 0, capacity: 3, deliveriesToday: 8, rating: 4.9, vehicleLabel: 'LEA-8291', vehicleType: 'Honda City', currentLocation: { latitude: 29.3956, longitude: 71.6838, label: 'Model Town, Bahawalpur' } },
  { id: 'drv-bilal-ahmed', name: 'Bilal Ahmed', initials: 'BA', status: 'on_trip', activeOrderCount: 1, capacity: 3, deliveriesToday: 6, rating: 4.8, vehicleLabel: 'BWP-3094', vehicleType: 'Suzuki Alto', currentOrderId: 'DQ-3479', currentLocation: { latitude: 29.3837, longitude: 71.6921, label: 'Commercial Area, Bahawalpur' } },
  { id: 'drv-sara-khan', name: 'Sara Khan', initials: 'SK', status: 'available', activeOrderCount: 0, capacity: 2, deliveriesToday: 7, rating: 4.9, vehicleLabel: 'LEA-7410', vehicleType: 'Toyota Yaris', currentLocation: { latitude: 29.3883, longitude: 71.6524, label: 'Civil Lines, Bahawalpur' } },
  { id: 'drv-usman-ali', name: 'Usman Ali', initials: 'UA', status: 'on_trip', activeOrderCount: 2, capacity: 3, deliveriesToday: 9, rating: 4.7, vehicleLabel: 'BWP-9173', vehicleType: 'Honda BR-V', currentOrderId: 'DQ-3452', currentLocation: { latitude: 29.3774, longitude: 71.6626, label: 'Satellite Town, Bahawalpur' } },
  { id: 'drv-maria-nawaz', name: 'Maria Nawaz', initials: 'MN', status: 'available', activeOrderCount: 0, capacity: 2, deliveriesToday: 5, rating: 4.8, vehicleLabel: 'LEA-5541', vehicleType: 'Suzuki Cultus', currentLocation: { latitude: 29.3651, longitude: 71.6483, label: 'Abbassia Town, Bahawalpur' } },
  { id: 'drv-hassan-khan', name: 'Hassan Khan', initials: 'HK', status: 'offline', activeOrderCount: 0, capacity: 3, deliveriesToday: 4, rating: 4.6, vehicleLabel: 'BWP-1649', vehicleType: 'Toyota Corolla', currentLocation: { latitude: 29.3912, longitude: 71.6968, label: 'Model Town, Bahawalpur' } },
]

export const fleetMapMarkers: readonly FleetMapMarker[] = [
  { id: 'marker-ahmed', driverId: 'drv-ahmed-raza', label: 'Ahmed Raza', status: 'available', tone: 'success', x: 23, y: 62 },
  { id: 'marker-bilal', driverId: 'drv-bilal-ahmed', label: 'Bilal Ahmed', status: 'on_trip', tone: 'brand', x: 44, y: 28 },
  { id: 'marker-sara', driverId: 'drv-sara-khan', label: 'Sara Khan', status: 'available', tone: 'success', x: 56, y: 70 },
  { id: 'marker-usman', driverId: 'drv-usman-ali', label: 'Usman Ali', status: 'on_trip', tone: 'brand', x: 75, y: 20 },
  { id: 'marker-maria', driverId: 'drv-maria-nawaz', label: 'Maria Nawaz', status: 'available', tone: 'success', x: 92, y: 84 },
  { id: 'marker-hassan', driverId: 'drv-hassan-khan', label: 'Hassan Khan', status: 'offline', tone: 'warning', x: 82, y: 62 },
]
