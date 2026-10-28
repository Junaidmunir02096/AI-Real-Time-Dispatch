import type { AnalyticsRange, AnalyticsSummary, DriverUtilizationPoint, PerformanceTrendPoint } from '../types/dispatch'

export const analyticsSummary: Record<AnalyticsRange, AnalyticsSummary> = {
  '7d': { onTimeRate: '94.6%', averageEta: '18 min', utilization: '78%', completedDeliveries: '642' },
  '30d': { onTimeRate: '93.8%', averageEta: '19 min', utilization: '75%', completedDeliveries: '2,548' },
}

export const performanceTrends: Record<AnalyticsRange, readonly PerformanceTrendPoint[]> = {
  '7d': [
    { day: 'Oct 22', onTimeRate: 92.8, etaMinutes: 21, deliveries: 76 },
    { day: 'Oct 23', onTimeRate: 93.5, etaMinutes: 20, deliveries: 83 },
    { day: 'Oct 24', onTimeRate: 94.1, etaMinutes: 19, deliveries: 88 },
    { day: 'Oct 25', onTimeRate: 93.7, etaMinutes: 20, deliveries: 79 },
    { day: 'Oct 26', onTimeRate: 95.2, etaMinutes: 18, deliveries: 91 },
    { day: 'Oct 27', onTimeRate: 94.6, etaMinutes: 18, deliveries: 104 },
    { day: 'Oct 28', onTimeRate: 94.6, etaMinutes: 18, deliveries: 121 },
  ],
  '30d': [
    { day: 'Sep 29', onTimeRate: 90.9, etaMinutes: 24, deliveries: 68 },
    { day: 'Oct 2', onTimeRate: 91.8, etaMinutes: 23, deliveries: 72 },
    { day: 'Oct 5', onTimeRate: 92.3, etaMinutes: 22, deliveries: 75 },
    { day: 'Oct 8', onTimeRate: 91.7, etaMinutes: 23, deliveries: 80 },
    { day: 'Oct 11', onTimeRate: 92.6, etaMinutes: 21, deliveries: 84 },
    { day: 'Oct 14', onTimeRate: 93.1, etaMinutes: 21, deliveries: 86 },
    { day: 'Oct 17', onTimeRate: 93.9, etaMinutes: 20, deliveries: 89 },
    { day: 'Oct 20', onTimeRate: 94.4, etaMinutes: 19, deliveries: 96 },
    { day: 'Oct 23', onTimeRate: 94.0, etaMinutes: 20, deliveries: 90 },
    { day: 'Oct 26', onTimeRate: 94.7, etaMinutes: 18, deliveries: 105 },
    { day: 'Oct 28', onTimeRate: 93.8, etaMinutes: 19, deliveries: 112 },
  ],
}

export const driverUtilization: readonly DriverUtilizationPoint[] = [
  { name: 'Ahmed', utilization: 88, deliveries: 38 },
  { name: 'Bilal', utilization: 82, deliveries: 35 },
  { name: 'Sara', utilization: 79, deliveries: 33 },
  { name: 'Usman', utilization: 76, deliveries: 31 },
  { name: 'Maria', utilization: 68, deliveries: 27 },
]
