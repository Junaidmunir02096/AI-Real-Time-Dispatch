import type { FleetMapMarker } from '../../types/dispatch'
import { cn } from '../../lib/cn'

interface FleetMapProps {
  className?: string
  markers: readonly FleetMapMarker[]
  onMarkerSelect: (marker: FleetMapMarker) => void
  selectedMarkerId?: string
  source?: 'gps' | 'simulated'
}

type BlockTone = 'green' | 'neutral' | 'blue' | 'park'

const mapBlocks: readonly { left: number; top: number; width: number; height: number; tone: BlockTone }[] = [
  { left: 2, top: 7, width: 17, height: 20, tone: 'green' },
  { left: 22, top: 7, width: 22, height: 20, tone: 'neutral' },
  { left: 48, top: 7, width: 19, height: 20, tone: 'blue' },
  { left: 70, top: 7, width: 28, height: 20, tone: 'blue' },
  { left: 2, top: 34, width: 22, height: 21, tone: 'park' },
  { left: 27, top: 34, width: 24, height: 21, tone: 'neutral' },
  { left: 54, top: 34, width: 21, height: 21, tone: 'neutral' },
  { left: 78, top: 34, width: 20, height: 21, tone: 'neutral' },
  { left: 2, top: 63, width: 17, height: 28, tone: 'green' },
  { left: 22, top: 63, width: 24, height: 28, tone: 'blue' },
  { left: 49, top: 63, width: 23, height: 28, tone: 'green' },
  { left: 75, top: 63, width: 23, height: 28, tone: 'green' },
]

const blockClasses: Record<BlockTone, string> = {
  green: 'bg-map-block-green',
  neutral: 'bg-map-block-neutral',
  blue: 'bg-map-block-blue',
  park: 'bg-map-block-park',
}

const markerClasses: Record<FleetMapMarker['tone'], string> = {
  brand: 'bg-brand-primary',
  success: 'bg-status-online',
  warning: 'bg-status-warning',
}

export function FleetMap({ className, markers, onMarkerSelect, selectedMarkerId, source = 'simulated' }: FleetMapProps) {
  const selectedMarker = markers.find((marker) => marker.id === selectedMarkerId)
  return <div className={cn('relative mt-[18px] h-[260px] overflow-hidden rounded-[12px] bg-map-surface sm:mt-[22px] sm:h-[296px]', className)} aria-label={source === 'gps' ? 'Relative plot of real driver GPS positions' : 'Simulated fleet map of Bahawalpur'}>
    <div className="absolute inset-0" aria-hidden="true">
      {mapBlocks.map((block, index) => <span key={index} className={cn('absolute rounded-[3px]', blockClasses[block.tone])} style={{ left: `${block.left}%`, top: `${block.top}%`, width: `${block.width}%`, height: `${block.height}%` }} />)}
      <span className="absolute inset-x-0 top-[29%] h-[3%] bg-white/90" />
      <span className="absolute inset-x-0 top-[59%] h-[3%] bg-white/90" />
      <span className="absolute bottom-0 top-0 left-[19%] w-[2.3%] bg-white/90" />
      <span className="absolute bottom-0 top-0 left-[45%] w-[2.3%] bg-white/90" />
      <span className="absolute bottom-0 top-0 left-[72%] w-[2.3%] bg-white/90" />
      <span className="absolute left-[7%] top-[14%] text-[8px] font-semibold tracking-wide text-map-label">MODEL TOWN</span>
      <span className="absolute left-[51%] top-[14%] text-[8px] font-semibold tracking-wide text-map-label">CIVIL LINES</span>
      <span className="absolute bottom-[10%] left-[49%] text-[8px] font-semibold tracking-wide text-map-label">SATELLITE TOWN</span>
    </div>
    {markers.map((marker) => {
      const isSelected = marker.id === selectedMarkerId
      return <button key={marker.id} type="button" aria-label={`${marker.label}, ${marker.status.replace('_', ' ')}`} aria-pressed={isSelected} title={`${marker.label} — ${marker.status.replace('_', ' ')}`} onClick={() => onMarkerSelect(marker)} className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary" style={{ left: `${marker.x}%`, top: `${marker.y}%` }}><span className={cn('block size-3 rounded-full border-2 border-white shadow-sm transition-transform', markerClasses[marker.tone], isSelected && 'scale-125 ring-4 ring-white/80')} /></button>
    })}
    {selectedMarker && <div className="absolute left-3 top-3 z-20 rounded-md bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-text-primary shadow-sm"><span className={cn('mr-1.5 inline-block size-1.5 rounded-full', markerClasses[selectedMarker.tone])} />{selectedMarker.label}</div>}
    <p className="absolute bottom-3 left-4 text-[8px] font-semibold tracking-wide text-map-label">{source === 'gps' ? 'REAL GPS / RELATIVE POSITION PLOT' : 'BAHAWALPUR / SIMULATED MAP'}</p>
  </div>
}
