import { analyticsSummary, driverUtilization, performanceTrends } from '../../data/mock-analytics-data'
import { dashboardDispatchRecommendation, fleetMapMarkers as dashboardFleetMarkers, recentDeliveries } from '../../data/mock-dashboard-data'
import { dispatchCenterInitialOrders, getDispatchRecommendation } from '../../data/mock-dispatch-center-data'
import { dashboardMetrics } from '../../data/mock-dispatch-data'
import { fleetDrivers, fleetMapMarkers } from '../../data/mock-fleet-data'
import { initialOperationsOrders } from '../../data/mock-orders-data'
import { initialWorkspaceSettings } from '../../data/mock-settings-data'
import type { Assignment, DispatchOrder, FleetDriver, OperationsOrder } from '../../types/dispatch'
import type { AppServices, AssignmentApprovalInput, CreateDriverInput, CreateOrderInput, UpdateDriverInput, UpdateOrderInput } from '../contracts'
import { ServiceError } from '../errors'

let mockOrderSequence = 3800
let mockDriverSequence = 100

const locationFromLabel = (label: string) => ({ latitude: 0, longitude: 0, label })

const requireOperationsOrder = (orderId: string) => {
  const order = initialOperationsOrders.find((candidate) => candidate.id === orderId)
  if (!order) throw new ServiceError(`Order ${orderId} was not found in the mock service.`, { code: 'ORDER_NOT_FOUND', status: 404 })
  return order
}

const requireDriver = (driverId: string) => {
  const driver = fleetDrivers.find((candidate) => candidate.id === driverId)
  if (!driver) throw new ServiceError(`Driver ${driverId} was not found in the mock service.`, { code: 'DRIVER_NOT_FOUND', status: 404 })
  return driver
}

export const mockServices: AppServices = {
  dashboard: {
    async getOverview() {
      return { metrics: dashboardMetrics, fleetMarkers: dashboardFleetMarkers, dispatchRecommendation: dashboardDispatchRecommendation, recentDeliveries }
    },
  },
  drivers: {
    async create(input: CreateDriverInput): Promise<FleetDriver> {
      mockDriverSequence += 1
      return { id: `drv-mock-${mockDriverSequence}`, name: input.name, initials: input.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(), status: input.status, capacity: input.capacity, activeOrderCount: 0, deliveriesToday: 0, rating: 4.7, vehicleLabel: input.vehicleLabel, vehicleType: input.vehicleType, currentLocation: locationFromLabel('Dispatch HQ · simulated') }
    },
    async list() {
      return [...fleetDrivers]
    },
    async update(driverId: string, input: UpdateDriverInput) {
      return { ...requireDriver(driverId), ...input }
    },
  },
  orders: {
    async cancel(orderId: string) {
      return { ...requireOperationsOrder(orderId), status: 'cancelled' as const, updatedLabel: 'Cancelled by mock service' }
    },
    async create(input: CreateOrderInput): Promise<OperationsOrder> {
      mockOrderSequence += 1
      return { id: `DQ-${mockOrderSequence}`, customerName: input.customerName, priority: input.priority, status: 'unassigned', requestedLabel: 'Just now', updatedLabel: 'Created by mock service', requestedAt: '2026-10-29T09:00:00+05:00', estimatedDeliveryMinutes: 20, pickup: locationFromLabel(input.pickupLabel), dropoff: locationFromLabel(input.dropoffLabel) }
    },
    async getDispatchQueue(): Promise<readonly DispatchOrder[]> {
      return [...dispatchCenterInitialOrders]
    },
    async list() {
      return [...initialOperationsOrders]
    },
    async update(orderId: string, input: UpdateOrderInput) {
      const order = requireOperationsOrder(orderId)
      return { ...order, ...input, pickup: input.pickupLabel ? locationFromLabel(input.pickupLabel) : order.pickup, dropoff: input.dropoffLabel ? locationFromLabel(input.dropoffLabel) : order.dropoff, updatedLabel: 'Updated by mock service' }
    },
  },
  assignments: {
    async approve(input: AssignmentApprovalInput): Promise<Assignment> {
      return { id: `asg-${input.orderId.toLowerCase()}-${input.driverId}`, orderId: input.orderId, driverId: input.driverId, confidence: 0.96, pickupEtaMinutes: 7, status: 'approved', reasons: [] }
    },
    async getRecommendation(orderId: string) {
      return getDispatchRecommendation(orderId)
    },
  },
  tracking: {
    async getFleetSnapshot() {
      return { drivers: fleetDrivers, markers: fleetMapMarkers }
    },
  },
  analytics: {
    async getReport(range) {
      return { range, summary: analyticsSummary[range], performance: performanceTrends[range], driverUtilization }
    },
  },
  settings: {
    async get() {
      return initialWorkspaceSettings
    },
    async saveCompany(input) {
      return input
    },
    async saveDispatch(input) {
      return input
    },
    async saveNotifications(input) {
      return input
    },
  },
}
