import { Pencil } from 'lucide-react'
import type { FleetDriver } from '../../types/dispatch'
import { Button } from '../ui/Button'
import { FleetDriverDetails } from '../fleet/FleetDriverDetails'

export function DriverDetailPanel({ driver, onEdit }: { driver: FleetDriver; onEdit: () => void }) {
  return <div><FleetDriverDetails driver={driver} /><Button variant="secondary" className="mt-3 w-full" onClick={onEdit}><Pencil size={15} aria-hidden="true" />Edit driver</Button></div>
}
