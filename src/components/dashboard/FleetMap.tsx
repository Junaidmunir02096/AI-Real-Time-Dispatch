import React from 'react'
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { FleetMapMarker } from '../../types/dispatch'
import { cn } from '../../lib/cn'

interface FleetMapProps {
  className?: string
  markers: readonly FleetMapMarker[]
  onMarkerSelect: (marker: FleetMapMarker) => void
  selectedMarkerId?: string
  source?: 'gps' | 'simulated'
}

const BAHALPUR_BOUNDS = {
  minLat: 29.35,
  maxLat: 29.45,
  minLng: 71.63,
  maxLng: 71.73,
}

function getLatLng(x: number, y: number): [number, number] {
  const lat = BAHALPUR_BOUNDS.maxLat - (y / 100) * (BAHALPUR_BOUNDS.maxLat - BAHALPUR_BOUNDS.minLat)
  const lng = BAHALPUR_BOUNDS.minLng + (x / 100) * (BAHALPUR_BOUNDS.maxLng - BAHALPUR_BOUNDS.minLng)
  return [lat, lng]
}

const toneColors: Record<FleetMapMarker['tone'], string> = {
  brand: '#346df1',
  success: '#16af91',
  warning: '#a77728',
}

const createMarkerIcon = (tone: FleetMapMarker['tone'], isSelected: boolean) => {
  const color = toneColors[tone] || '#346df1'
  const size = isSelected ? 18 : 14
  return L.divIcon({
    className: '',
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 0 12px ${color}aa;transform:scale(${isSelected ? 1.25 : 1});transition:transform 0.2s"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

function MapUpdater({ markers, selectedMarkerId }: { markers: readonly FleetMapMarker[]; selectedMarkerId?: string }) {
  const map = useMap()

  React.useEffect(() => {
    const invalidate = () => map.invalidateSize()
    const raf = requestAnimationFrame(invalidate)
    const handleResize = () => map.invalidateSize()
    window.addEventListener('resize', handleResize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', handleResize)
    }
  }, [map])

  React.useEffect(() => {
    if (selectedMarkerId) {
      const selected = markers.find((m) => m.id === selectedMarkerId)
      if (selected) {
        const [lat, lng] = getLatLng(selected.x, selected.y)
        map.setView([lat, lng], 15, { animate: true })
        return
      }
    }
    if (markers.length > 0) {
      const latLngs = markers.map((m) => getLatLng(m.x, m.y))
      map.fitBounds(L.latLngBounds(latLngs), { padding: [30, 30], maxZoom: 14, animate: true })
    }
  }, [markers, selectedMarkerId, map])

  return null
}

export function FleetMap({ className, markers, onMarkerSelect, selectedMarkerId, source = 'simulated' }: FleetMapProps) {
  const selectedMarker = markers.find((marker) => marker.id === selectedMarkerId)
  const center: [number, number] = markers.length > 0
    ? getLatLng(markers[0].x, markers[0].y)
    : [29.3956, 71.6836]

  return (
    <div className={cn('relative mt-[18px] h-[260px] overflow-hidden rounded-[12px] bg-surface-muted border border-border-default sm:mt-[22px] sm:h-[296px]', className)} aria-label={source === 'gps' ? 'Interactive real driver GPS positions map' : 'Interactive simulated fleet map of Bahawalpur'}>
      <MapContainer
        center={center}
        zoom={13}
        style={{ width: '100%', height: '100%' }}
        zoomControl={true}
        attributionControl={false}
        scrollWheelZoom={true}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; OpenStreetMap contributors' />
        {markers.map((marker) => {
          const isSelected = marker.id === selectedMarkerId
          const [lat, lng] = getLatLng(marker.x, marker.y)
          return (
            <Marker
              key={marker.id}
              position={[lat, lng]}
              icon={createMarkerIcon(marker.tone, isSelected)}
              title={`${marker.label} (${marker.status.replace('_', ' ')})`}
              eventHandlers={{
                click: () => onMarkerSelect(marker),
              }}
            />
          )
        })}
        <MapUpdater markers={markers} selectedMarkerId={selectedMarkerId} />
      </MapContainer>

      {selectedMarker && (
        <div className="absolute left-3 top-3 z-20 flex items-center gap-2 rounded-lg bg-surface-card/95 px-3 py-2 text-xs font-semibold text-text-primary shadow-lg backdrop-blur-md border border-border-default">
          <span className={cn('size-2 rounded-full')} style={{ background: toneColors[selectedMarker.tone] }} />
          <span>{selectedMarker.label}</span>
          <span className="text-[10px] text-text-secondary uppercase tracking-wider font-normal">({selectedMarker.status.replace('_', ' ')})</span>
        </div>
      )}

      <div className="absolute bottom-3 left-3 z-20 rounded-md bg-surface-card/90 backdrop-blur-md px-2.5 py-1 text-[9px] font-semibold tracking-wider text-text-secondary border border-border-default">
        {source === 'gps' ? 'OPENSTREETMAP / REAL GPS' : 'OPENSTREETMAP / BAHAWALPUR'}
      </div>
    </div>
  )
}
