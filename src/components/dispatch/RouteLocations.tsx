import { CircleDot, MapPin } from 'lucide-react'
import type { GeoPoint } from '../../types/dispatch'

interface RouteLocationsProps {
  dropoff: GeoPoint
  pickup: GeoPoint
  variant?: 'compact' | 'detail'
}

export function RouteLocations({ dropoff, pickup, variant = 'compact' }: RouteLocationsProps) {
  const labelClass = variant === 'detail' ? 'text-[10px]' : 'text-[9px]'
  const valueClass = variant === 'detail' ? 'mt-0.5 text-[13px]' : 'mt-0.5 text-[11px]'
  return <div className="relative grid gap-3"><span className="absolute bottom-5 left-[7px] top-5 border-l border-dashed border-border-default" aria-hidden="true" /><div className="relative flex gap-2.5"><MapPin size={15} className="mt-0.5 shrink-0 text-status-online" aria-hidden="true" /><div><p className={`${labelClass} font-semibold uppercase tracking-wide text-text-secondary`}>Pickup</p><p className={`${valueClass} font-medium text-text-primary`}>{pickup.label}</p></div></div><div className="relative flex gap-2.5"><CircleDot size={15} className="mt-0.5 shrink-0 text-brand-primary" aria-hidden="true" /><div><p className={`${labelClass} font-semibold uppercase tracking-wide text-text-secondary`}>Drop-off</p><p className={`${valueClass} font-medium text-text-primary`}>{dropoff.label}</p></div></div></div>
}
