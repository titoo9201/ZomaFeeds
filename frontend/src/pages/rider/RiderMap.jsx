import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { Power, MapPinOff, LocateFixed, Navigation, Radio, Bike } from 'lucide-react'
import api from '../../config/api'
import { makeRiderIcon, makeStopIcon } from '../../config/mapIcons'
import { distanceMeters } from '../../config/geo'
import { useSmoothMarker } from '../../hooks/useSmoothMarker'
import LoadingState from '../../components/LoadingState'
import { LegIndicator } from '../../components/rider/RiderReachScreen'
import { AVG_SPEED_KMH, formatDistance, mapsDirectionsUrl, orderCode, useIsDesktop, useRiderLocation } from '../../components/rider/useRiderLocation'
import '../../styles/riderMap.css'
import '../../styles/rider-shell.css'
import '../../styles/rider-flow.css'
import '../../styles/rider-map.css'

// Fits the rider (+ active stops) on the first fix; afterwards the map only moves when the
// rider taps "Recenter" (recenterKey changes), so panning around isn't fought by every GPS fix.
const MapViewport = ({ points, recenterKey, isDesktop }) => {
  const map = useMap()
  const doneRef = useRef('')
  useEffect(() => {
    const fitKey = `${recenterKey}-${points.length}`
    if (points.length === 0 || doneRef.current === fitKey) return
    doneRef.current = fitKey
    if (points.length === 1) map.setView(points[0], 16, { animate: false })
    else map.fitBounds(points, isDesktop ? { padding: [64, 64], animate: false } : { paddingTopLeft: [32, 72], paddingBottomRight: [32, 300], animate: false })
  }, [points, recenterKey, isDesktop, map])
  return null
}

// Rider "Map" tab (Stitch rd_01 nav → rd_04 navigate look): live GPS position while the page is
// open, the active order's route + pickup/drop pins, and a status card.
const RiderMap = () => {
  const [profile, setProfile] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [activeOrder, setActiveOrder] = useState(null)
  const [route, setRoute] = useState(null)
  const [recenterKey, setRecenterKey] = useState(0)
  const isDesktop = useIsDesktop()

  const isOnline = Boolean(profile?.isOnline)
  const { position: riderFix, error: locationError, retry } = useRiderLocation({ enabled: isOnline, orderId: activeOrder?._id })
  const { position: smoothPos, bearing } = useSmoothMarker(riderFix)
  // The smoothing hook only starts tweening from the second fix — fall back to the raw fix until then.
  const riderPos = smoothPos || riderFix
  const riderIcon = useMemo(() => makeRiderIcon(bearing), [bearing])
  const storeIcon = useMemo(() => makeStopIcon('store', 40), [])
  const homeIcon = useMemo(() => makeStopIcon('home', 40), [])

  useEffect(() => {
    api.get('/api/rider/me').then(({ data }) => setProfile(data.rider)).catch(() => setLoadError('Unable to load your profile.')).finally(() => setIsLoading(false))
  }, [])

  const loadActive = useCallback(() => api.get('/api/orders/rider/active').then(({ data }) => setActiveOrder(data.order)).catch(() => {}), [])
  useEffect(() => {
    loadActive()
    const interval = window.setInterval(loadActive, 15000)
    return () => window.clearInterval(interval)
  }, [loadActive])

  const activeId = activeOrder?._id
  const activeLeg = activeOrder?.riderStatus
  useEffect(() => {
    if (!activeId) { setRoute(null); return }
    let cancelled = false
    const loadRoute = () => api.get(`/api/orders/${activeId}/route`).then(({ data }) => {
      if (!cancelled && data.route) setRoute({ points: data.route.geometry.map(point => [point.lat, point.lng]), duration: data.route.duration, distance: data.route.distance })
    }).catch(() => {})
    loadRoute()
    const interval = window.setInterval(loadRoute, 15000)
    return () => { cancelled = true; window.clearInterval(interval) }
  }, [activeId, activeLeg])

  const isPickupLeg = activeOrder?.riderStatus === 'assigned'
  const restaurant = activeOrder?.items?.[0]?.food?.foodPartner
  const pickup = activeOrder?.pickupLocation
  const drop = activeOrder?.dropLocation
  const destination = activeOrder ? (isPickupLeg ? pickup : drop) : null
  const straightMeters = riderFix && destination?.lat ? distanceMeters(riderFix, destination) : null
  const meters = route?.distance ?? straightMeters
  const minutes = route?.duration != null ? Math.max(1, Math.round(route.duration / 60)) : straightMeters != null ? Math.max(1, Math.round((straightMeters / 1000 / AVG_SPEED_KMH) * 60)) : null
  const mapsUrl = mapsDirectionsUrl(destination)

  const fitPoints = useMemo(() => [riderFix ? [riderFix.lat, riderFix.lng] : null, destination?.lat != null ? [destination.lat, destination.lng] : null].filter(Boolean), [riderFix, destination?.lat, destination?.lng])

  let emptyState = null
  if (!isLoading && !isOnline) emptyState = { Icon: Power, title: 'You are offline', text: 'Go online on Duty to see your live position on the map.', action: <Link to="/rider/dashboard" className="rm-empty__cta rm-empty__cta--success"><Bike size={20} strokeWidth={1.5} aria-hidden="true" />Go to Duty</Link> }
  else if (!isLoading && locationError) emptyState = { Icon: MapPinOff, title: 'Location signal lost', text: locationError, tone: 'error', action: <button type="button" className="rm-empty__cta rm-empty__cta--error" onClick={retry}><LocateFixed size={20} strokeWidth={1.5} aria-hidden="true" />Retry location</button> }

  return <main className="rm-page">
    {isLoading ? <LoadingState label="Loading map..." /> : loadError ? <p className="rx-alert rx-alert--page" role="alert">{loadError}</p> : emptyState ? <section className={`rm-empty${emptyState.tone ? ` rm-empty--${emptyState.tone}` : ''}`} aria-label={emptyState.title}>
      <span className="rm-empty__icon"><emptyState.Icon size={28} strokeWidth={1.5} aria-hidden="true" /></span>
      <h1 className="rm-empty__title">{emptyState.title}</h1>
      <p className="rm-empty__text" role={emptyState.tone === 'error' ? 'alert' : undefined}>{emptyState.text}</p>
      {emptyState.action}
    </section> : <div className="rm-layout">
      <section className="rm-map" aria-label="Live map">
        {fitPoints.length === 0 ? <LoadingState label="Locating you..." /> : <MapContainer key={isDesktop ? 'desktop' : 'mobile'} center={fitPoints[0]} zoom={15} zoomControl={false} scrollWheelZoom={isDesktop} className="rm-map__leaflet">
          <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <MapViewport points={fitPoints} recenterKey={recenterKey} isDesktop={isDesktop} />
          {route?.points && <Polyline positions={route.points} pathOptions={{ color: '#D7141A', weight: isDesktop ? 6 : 5, lineCap: 'round' }} />}
          {pickup?.lat != null && isPickupLeg && <Marker position={[pickup.lat, pickup.lng]} icon={storeIcon} />}
          {drop?.lat != null && activeOrder && <Marker position={[drop.lat, drop.lng]} icon={homeIcon} />}
          {riderPos && <Marker position={[riderPos.lat, riderPos.lng]} icon={riderIcon} />}
        </MapContainer>}
        {fitPoints.length > 0 && <button type="button" className="rx-back rx-back--glass rm-recenter" onClick={() => setRecenterKey(previous => previous + 1)} aria-label="Recenter map"><LocateFixed size={20} strokeWidth={1.5} aria-hidden="true" /></button>}
      </section>

      <section className="rm-card" aria-label={activeOrder ? 'Active trip' : 'Duty status'}>
        {activeOrder ? <>
          <div className="rm-card__top">
            <LegIndicator leg={isPickupLeg ? 'pickup' : 'drop'} />
            <span className="rx-chip">{orderCode(activeOrder._id)}</span>
          </div>
          <span className="rr-eta">{minutes != null ? `${minutes} min${minutes > 1 ? 's' : ''} · ${formatDistance(meters)}` : 'Locating you...'}</span>
          <div className="rr-stop">
            <h1 className="rr-stop__name">{isPickupLeg ? `${restaurant?.name || 'Restaurant'} (Pickup)` : `${activeOrder.user?.fullName || 'Customer'} (Drop)`}</h1>
            <p className="rr-stop__address">{isPickupLeg ? restaurant?.address : activeOrder.address}</p>
          </div>
          <div className="rx-contact">
            <Link to="/rider/dashboard" className="rx-contact__btn rx-contact__btn--primary"><Bike size={20} strokeWidth={1.5} aria-hidden="true" />Open trip</Link>
            {mapsUrl ? <a className="rx-contact__btn" href={mapsUrl} target="_blank" rel="noopener noreferrer"><Navigation size={20} strokeWidth={1.5} aria-hidden="true" />Navigate</a> : <span className="rx-contact__btn is-disabled" aria-disabled="true"><Navigation size={20} strokeWidth={1.5} aria-hidden="true" />Navigate</span>}
          </div>
        </> : <>
          <div className="rm-card__top">
            <span className="rd-pill rd-pill--success"><Radio size={16} strokeWidth={1.5} aria-hidden="true" />Online · Waiting</span>
          </div>
          <div className="rr-stop">
            <h1 className="rr-stop__name">No active trip</h1>
            <p className="rr-stop__address">Your live location is shared while you're online. New delivery requests appear on Duty.</p>
          </div>
        </>}
      </section>
    </div>}
  </main>
}

export default RiderMap
