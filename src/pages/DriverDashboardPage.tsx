import { useCallback, useEffect, useRef, useState } from 'react'
import { Crosshair, LogOut, MapPin, Navigation, PackageCheck, Radio, WifiOff } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { InlineNotice } from '../components/ui/InlineNotice'
import { EmptyState, ErrorState, PageLoadingSkeleton } from '../components/ui/States'
import { StatusBadge } from '../components/ui/StatusBadge'
import { BrowserApiError } from '../services/browser-api'
import { driverPortalService, type DriverGpsLocation, type DriverPortalData, type DriverPortalOrder } from '../services/driver-portal-service'

type TrackingState = 'idle' | 'requesting' | 'tracking' | 'error'
const locationSendIntervalMilliseconds = 15_000

const geolocationErrorMessage = (error: GeolocationPositionError) => {
  if (error.code === error.PERMISSION_DENIED) return 'Location permission was denied. Enable it in browser settings, then tap Resume GPS.'
  if (error.code === error.POSITION_UNAVAILABLE) return 'The device could not determine a GPS position.'
  if (error.code === error.TIMEOUT) return 'The GPS request timed out. Check signal and try again.'
  return 'GPS tracking stopped because of an unknown browser error.'
}

const actionForOrder = (order: DriverPortalOrder) => order.status === 'assigned'
  ? { label: 'Start delivery', status: 'in_transit' as const }
  : order.status === 'in_transit'
    ? { label: 'Mark delivered', status: 'delivered' as const }
    : null

export function DriverDashboardPage() {
  const { csrfToken, logout, user } = useAuth()
  const [portal, setPortal] = useState<DriverPortalData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [trackingState, setTrackingState] = useState<TrackingState>('idle')
  const [latestLocation, setLatestLocation] = useState<DriverGpsLocation | null>(null)
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null)
  const watchIdRef = useRef<number | null>(null)
  const lastSentAtRef = useRef(0)
  const isSendingRef = useRef(false)

  const loadPortal = useCallback(async () => {
    const data = await driverPortalService.get()
    setPortal(data)
    setLatestLocation(data.driver.currentLocation)
    return data
  }, [])

  useEffect(() => {
    let isCurrent = true
    loadPortal().catch((loadError: unknown) => {
      if (isCurrent) setError(loadError instanceof Error ? loadError.message : 'Unable to load the driver portal.')
    }).finally(() => {
      if (isCurrent) setIsLoading(false)
    })
    return () => { isCurrent = false }
  }, [loadPortal])

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const stopWatch = useCallback(() => {
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current)
    watchIdRef.current = null
    lastSentAtRef.current = 0
    isSendingRef.current = false
    setTrackingState('idle')
  }, [])

  useEffect(() => stopWatch, [stopWatch])

  const beginWatch = useCallback(() => {
    if (!csrfToken) {
      setError('Your session is missing its security token. Sign in again.')
      return
    }
    if (!('geolocation' in navigator)) {
      setError('This browser does not support GPS geolocation.')
      setTrackingState('error')
      return
    }
    if (watchIdRef.current !== null) return

    setError(null)
    setTrackingState('requesting')
    watchIdRef.current = navigator.geolocation.watchPosition((position) => {
      setTrackingState('tracking')
      setLatestLocation({
        accuracyMeters: position.coords.accuracy,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        recordedAt: new Date(position.timestamp).toISOString(),
        receivedAt: new Date().toISOString(),
      })
      const now = Date.now()
      if (isSendingRef.current || now - lastSentAtRef.current < locationSendIntervalMilliseconds) return
      isSendingRef.current = true
      lastSentAtRef.current = now
      driverPortalService.sendLocation(csrfToken, position).then((saved) => {
        if (saved) setLatestLocation(saved)
        setNotice('GPS position updated securely.')
      }).catch((sendError: unknown) => {
        setError(sendError instanceof Error ? sendError.message : 'Unable to send the GPS position.')
      }).finally(() => { isSendingRef.current = false })
    }, (positionError) => {
      stopWatch()
      setTrackingState('error')
      setError(geolocationErrorMessage(positionError))
    }, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 })
  }, [csrfToken, stopWatch])

  const handleStartDuty = async () => {
    if (!csrfToken) return
    setError(null)
    try {
      await driverPortalService.startDuty(csrfToken)
      await loadPortal()
      setNotice('Duty started. Your browser will now ask for location permission.')
      beginWatch()
    } catch (startError: unknown) {
      setError(startError instanceof Error ? startError.message : 'Unable to start duty.')
    }
  }

  const handleEndDuty = async () => {
    if (!csrfToken) return
    stopWatch()
    setError(null)
    try {
      await driverPortalService.endDuty(csrfToken)
      await loadPortal()
      setNotice('Duty ended. GPS tracking is stopped.')
    } catch (endError: unknown) {
      setError(endError instanceof Error ? endError.message : 'Unable to end duty.')
    }
  }

  const handleLogout = async () => {
    stopWatch()
    await logout()
  }

  const handleOrderAction = async (order: DriverPortalOrder) => {
    const action = actionForOrder(order)
    if (!action || !csrfToken) return
    setUpdatingOrderId(order.id)
    setError(null)
    try {
      await driverPortalService.updateOrderStatus(csrfToken, order, action.status)
      await loadPortal()
      setNotice(action.status === 'delivered' ? `Order ${order.referenceCode} completed.` : `Order ${order.referenceCode} is now in transit.`)
    } catch (updateError: unknown) {
      setError(updateError instanceof BrowserApiError ? updateError.message : 'Unable to update the order.')
    } finally {
      setUpdatingOrderId(null)
    }
  }

  if (isLoading) return <main className="min-h-screen bg-surface-canvas px-4 py-6"><PageLoadingSkeleton rows={3} /></main>
  if (!portal) return <main className="min-h-screen bg-surface-canvas px-4 py-6"><ErrorState message={error ?? 'Driver portal is unavailable.'} /></main>

  const isTracking = trackingState === 'tracking' || trackingState === 'requesting'
  return <main className="min-h-screen bg-surface-canvas px-4 py-5 sm:px-6 lg:px-8">
    <div className="mx-auto w-full max-w-[980px]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border-default pb-5">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-primary">Driver portal</p><h1 className="mt-1 text-[25px] font-bold tracking-tight text-text-primary">Welcome, {user?.displayName}</h1><p className="mt-1 text-sm text-text-secondary">{portal.driver.vehicleType} · {portal.driver.vehicleLabel}</p></div>
        <Button variant="secondary" onClick={handleLogout}><LogOut size={16} aria-hidden="true" />Sign out</Button>
      </header>

      <div className="mt-5 grid gap-4" aria-live="polite">
        {error && <InlineNotice tone="danger" onDismiss={() => setError(null)}>{error}</InlineNotice>}
        {notice && <InlineNotice onDismiss={() => setNotice(null)}>{notice}</InlineNotice>}
        {!isOnline && <InlineNotice tone="warning"><WifiOff className="mr-2 inline size-4" aria-hidden="true" />Network connection lost. GPS fixes are not queued or uploaded while offline.</InlineNotice>}
      </div>

      <section className="mt-5 grid gap-4 md:grid-cols-[1.1fr_0.9fr]" aria-labelledby="duty-title">
        <Card padding="lg">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="duty-title" className="text-lg font-bold text-text-primary">Duty and GPS</h2><p className="mt-1 text-sm text-text-secondary">Location is collected only while you are on duty and tracking is active.</p></div><StatusBadge tone={portal.driver.isOnDuty ? 'success' : 'neutral'} showDot>{portal.driver.isOnDuty ? 'On duty' : 'Off duty'}</StatusBadge></div>
          <div className="mt-5 flex flex-wrap gap-3">
            {!portal.driver.isOnDuty ? <Button onClick={handleStartDuty}><Navigation size={16} aria-hidden="true" />Start Duty</Button> : <Button variant="danger" onClick={handleEndDuty}>End Duty</Button>}
            {portal.driver.isOnDuty && !isTracking && <Button variant="secondary" onClick={beginWatch}><Crosshair size={16} aria-hidden="true" />Resume GPS</Button>}
          </div>
          <div className="mt-5 rounded-control bg-surface-muted p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-text-primary"><Radio size={16} aria-hidden="true" />GPS status: {trackingState}</div>
            {latestLocation ? <dl className="mt-3 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-text-secondary">Latitude</dt><dd className="mt-1 font-semibold text-text-primary">{latestLocation.latitude.toFixed(6)}</dd></div><div><dt className="text-xs text-text-secondary">Longitude</dt><dd className="mt-1 font-semibold text-text-primary">{latestLocation.longitude.toFixed(6)}</dd></div><div className="col-span-2"><dt className="text-xs text-text-secondary">Accuracy</dt><dd className="mt-1 font-semibold text-text-primary">{latestLocation.accuracyMeters === null ? 'Unavailable' : `±${Math.round(latestLocation.accuracyMeters)} m`}</dd></div></dl> : <p className="mt-3 text-sm text-text-secondary">No real GPS fix has been received.</p>}
          </div>
        </Card>

        <Card padding="lg">
          <h2 className="text-lg font-bold text-text-primary">Mobile browser limitation</h2>
          <p className="mt-3 text-sm leading-6 text-text-secondary">Keep this page open and the phone awake for reliable updates. Mobile browsers may pause JavaScript and GPS when the screen locks, the browser is backgrounded, battery saving is enabled, or the operating system reclaims the tab.</p>
          <p className="mt-3 text-sm font-medium leading-6 text-text-primary">DispatchIQ does not promise continuous background tracking from a web page. HTTPS is required on a physical phone except for browser-approved localhost development.</p>
        </Card>
      </section>

      <section className="mt-5" aria-labelledby="orders-title">
        <div className="flex items-end justify-between gap-3"><div><h2 id="orders-title" className="text-lg font-bold text-text-primary">Assigned deliveries</h2><p className="mt-1 text-sm text-text-secondary">Only deliveries assigned to your authenticated driver profile are shown.</p></div><StatusBadge tone="info">{portal.orders.length} orders</StatusBadge></div>
        {portal.orders.length === 0 ? <div className="mt-4"><EmptyState title="No assigned deliveries" description="New assignments will appear here after the dispatcher approves them." /></div> : <div className="mt-4 grid gap-4 lg:grid-cols-2">{portal.orders.map((order) => {
          const action = actionForOrder(order)
          return <Card key={order.assignmentId} padding="md"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-brand-primary">{order.referenceCode}</p><h3 className="mt-1 text-base font-bold text-text-primary">{order.customerName}</h3></div><StatusBadge tone={order.status === 'delivered' ? 'success' : order.status === 'in_transit' ? 'info' : 'warning'}>{order.status.replace('_', ' ')}</StatusBadge></div><dl className="mt-4 grid gap-3 text-sm"><div className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-primary" aria-hidden="true" /><div><dt className="text-xs text-text-secondary">Pickup</dt><dd className="font-medium text-text-primary">{order.pickup.label}</dd></div></div><div className="flex gap-2"><PackageCheck className="mt-0.5 size-4 shrink-0 text-status-success" aria-hidden="true" /><div><dt className="text-xs text-text-secondary">Drop-off</dt><dd className="font-medium text-text-primary">{order.dropoff.label}</dd></div></div></dl>{action && <Button className="mt-5 w-full sm:w-auto" isLoading={updatingOrderId === order.id} onClick={() => handleOrderAction(order)}>{action.label}</Button>}</Card>
        })}</div>}
      </section>
    </div>
  </main>
}
