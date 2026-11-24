export interface PolicyReasonDescriptor {
  title: string
  detail: string
}

const descriptors: Record<string, PolicyReasonDescriptor> = {
  fresh_location: {
    title: 'Fresh location',
    detail: 'The driver location is inside the configured freshness window.',
  },
  within_capacity: {
    title: 'Within capacity',
    detail: 'Active orders are below the driver capacity and the policy workload cap.',
  },
  within_pickup_eta: {
    title: 'Pickup ETA within limit',
    detail: 'The deterministic pickup ETA is inside the configured maximum.',
  },
  deadline_safe: {
    title: 'Deadline safe',
    detail: 'Pickup ETA plus the estimated delivery duration fits the promised deadline.',
  },
  driver_inactive: {
    title: 'Driver inactive',
    detail: 'The driver account is not active in this organization.',
  },
  driver_off_duty: {
    title: 'Off duty',
    detail: 'The driver has not started a duty session.',
  },
  driver_unavailable: {
    title: 'Not available',
    detail: 'The driver status is not available for new work.',
  },
  capacity_or_workload_limit: {
    title: 'Capacity or workload limit',
    detail: 'Active orders reached the driver capacity or the policy workload cap.',
  },
  location_unavailable: {
    title: 'No location',
    detail: 'No usable driver location was recorded.',
  },
  location_stale: {
    title: 'Location stale',
    detail: 'The last driver location is older than the configured freshness window.',
  },
  pickup_eta_exceeds_policy: {
    title: 'Pickup ETA above limit',
    detail: 'The deterministic pickup ETA exceeds the configured maximum.',
  },
  deadline_forecast_exceeds_promise: {
    title: 'Deadline forecast missed',
    detail: 'Pickup ETA plus the estimated delivery duration exceeds the promised deadline.',
  },
}

export function describePolicyReason(code: string): PolicyReasonDescriptor {
  return descriptors[code] ?? {
    title: code.replaceAll('_', ' '),
    detail: 'Backend eligibility factor.',
  }
}
