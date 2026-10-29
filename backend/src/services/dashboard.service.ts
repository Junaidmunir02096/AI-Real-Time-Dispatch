import { getDashboardMetrics } from '../repositories/dashboard.repository.js'
import type { AuthenticationContext } from '../types/auth.js'

export function getDashboardOverview(context: AuthenticationContext) {
  return getDashboardMetrics(context.user.organization.id)
}
