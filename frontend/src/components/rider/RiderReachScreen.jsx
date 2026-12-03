import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import api from '../../config/api'
import { makeRiderIcon, makeStopIcon } from '../../config/mapIcons'
import { distanceMeters } from '../../config/geo'
import { useSmoothMarker } from '../../hooks/useSmoothMarker'
import { ArrowLeft, Phone, Navigation, CircleAlert } from 'lucide-react'
import SwipeToConfirm from './SwipeToConfirm'
import { AVG_SPEED_KMH, formatDistance, mapsDirectionsUrl, orderCode, useIsDesktop } from './useRiderLocation'
import '../../styles/riderMap.css'
import '../../styles/rider-shell.css'
import '../../styles/rider-flow.css'

// Fits rider + destination once per leg (then the rider can pan freely). On mobile the bottom
// sheet covers the lower part of the map, so the bottom padding is larger.
const FitOnce = ({ points, legKey, isDesktop }) => {
  const map = useMap()
  const fittedRef = useRef('')
  useEffect(() => {
    const fitKey = `${legKey}-${points.length}`
    if (fittedRef.current === fitKey || points.length === 0) return
    fittedRef.current = fitKey
    if (points.length === 1) { map.setView(points[0], 15, { animate: false }); return }
    map.fitBounds(points, isDesktop ? { padding: [64, 64], animate: false } : { paddingTopLeft: [32, 96], paddingBottomRight: [32, 360], animate: false })
  }, [points, legKey, isDesktop, map])
  return null
}

export const LegIndicator = ({ leg }) => <div className="rx-legs" role="list" aria-label="Trip legs">
  <span role="listitem" className={`rx-leg${leg === 'pickup' ? ' is-active' : ''}`} aria-current={leg === 'pickup' ? 'step' : undefined}>Reach pickup</span>
  <span role="listitem" className={`rx-leg${leg === 'drop' ? ' is-active' : ''}`} aria-current={leg === 'drop' ? 'step' : undefined}>Reach drop</span>
</div>

// RD-04 / RD-06 · Stitch rd_04_navigate_reach_pickup_drop: full-bleed map with a glass back button
// and leg indicator, bottom sheet (mobile) / side panel (desktop) with ETA · km, the stop, Call +
// Navigate and the "reached" swipe.
const RiderReachScreen = ({ order, riderPos: riderFix, mode, onReached, onBack, error }) => {
  const isDesktop = useIsDesktop()
  const [route, setRoute] = useState(null)
  const { position: smoothPos, bearing } = useSmoothMarker(riderFix)
  // The smoothing hook only starts tweening from the second fix — fall back to the raw fix until then.
  const riderPos = smoothPos || riderFix
  const riderIcon = useMemo(() => makeRiderIcon(bearing), [bearing])
  const isPickup = mode === 'pickup'
  const stopIcon = useMemo(() => makeStopIcon(isPickup ? 'store' : 'home', 40), [isPickup])

  useEffect(() => {
    let cancelled = false
    const loadRoute = () => api.get(`/api/orders/${order._id}/route`).then(({ data }) => {
      if (cancelled) return
      if (!data.route) return
      setRoute({ points: data.route.geometry.map(point => [point.lat, point.lng]), duration: data.route.duration, distance: data.route.distance })
    }).catch(() => {})
    loadRoute()
    const interval = window.setInterval(loadRoute, 15000)
    return () => { cancelled = true; window.clearInterval(interval) }
  }, [order._id, mode])

  const restaurant = order.items?.[0]?.food?.foodPartner
  const destination = isPickup ? order.pickupLocation : order.dropLocation
  const contactName = isPickup ? (restaurant?.name || 'Restaurant') : (order.user?.fullName || 'Customer')
  const contactAddress = isPickup ? restaurant?.address : order.address
  const contactPhone = isPickup ? restaurant?.phone : order.user?.phone
  const mapsUrl = mapsDirectionsUrl(destination)

  // Route from the API when available; straight-line distance at the average rider speed otherwise.
  const straightMeters = riderFix && destination?.lat ? distanceMeters(riderFix, destination) : null
  const meters = route?.distance ?? straightMeters
  const minutes = route?.duration != null ? Math.max(1, Math.round(route.duration / 60)) : straightMeters != null ? Math.max(1, Math.round((straightMeters / 1000 / AVG_SPEED_KMH) * 60)) : null
  const etaText = minutes != null ? `${minutes} min${minutes > 1 ? 's' : ''} · ${formatDistance(meters)}` : 'Locating you...'

  const fitPoints = useMemo(() => [riderFix ? [riderFix.lat, riderFix.lng] : null, destination?.lat != null ? [destination.lat, destination.lng] : null].filter(Boolean), [riderFix, destination?.lat, destination?.lng])
  const center = fitPoints[0] || [12.9716, 77.5946]
  const code = orderCode(order._id)

  return <div className="rider-flow-overlay rr-overlay" role="dialog" aria-modal="true" aria-label={isPickup ? 'Reach pickup' : 'Reach drop'}>
    <header className="rr-header">
      <div className="rr-header__inner">
        <button type="button" className="rx-back rx-back--glass" onClick={onBack} aria-label="Back to Duty"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
        <LegIndicator leg={isPickup ? 'pickup' : 'drop'} />
        <span className="rr-header__code rd-only-desktop">{code}</span>
      </div>
    </header>

    <main className="rr-body">
      <section className="rr-map" aria-label="Route map">
        {fitPoints.length > 0 && <MapContainer key={isDesktop ? 'desktop' : 'mobile'} center={center} zoom={14} zoomControl={false} scrollWheelZoom={isDesktop} className="rr-map__leaflet">
          <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <FitOnce points={fitPoints} legKey={`${order._id}-${mode}`} isDesktop={isDesktop} />
          {route?.points && <Polyline positions={route.points} pathOptions={{ color: '#D7141A', weight: isDesktop ? 6 : 5, lineCap: 'round' }} />}
          {destination?.lat != null && <Marker position={[destination.lat, destination.lng]} icon={stopIcon} />}
          {riderPos && <Marker position={[riderPos.lat, riderPos.lng]} icon={riderIcon} />}
        </MapContainer>}
      </section>

      <section className="rr-sheet" aria-label="Navigation controls">
        <div className="rr-sheet__top">
          <span className="rr-eta">{etaText}</span>
          <span className="rx-chip rd-only-mobile">{code}</span>
        </div>
        <div className="rr-stop">
          <h1 className="rr-stop__name">{contactName} ({isPickup ? 'Pickup' : 'Drop'})</h1>
          {contactAddress && <p className="rr-stop__address">{contactAddress}</p>}
          <p className="rr-stop__meta">{isPickup ? `Customer: ${order.user?.fullName || 'Customer'}` : `Pickup: ${restaurant?.name || 'Restaurant'}`}</p>
        </div>
        <div className="rx-contact">
          {contactPhone ? <a className="rx-contact__btn" href={`tel:${contactPhone}`}><Phone size={20} strokeWidth={1.5} aria-hidden="true" />Call</a> : <span className="rx-contact__btn is-disabled" aria-disabled="true"><Phone size={20} strokeWidth={1.5} aria-hidden="true" />No phone</span>}
          {mapsUrl ? <a className="rx-contact__btn" href={mapsUrl} target="_blank" rel="noopener noreferrer"><Navigation size={20} strokeWidth={1.5} aria-hidden="true" />Navigate</a> : <span className="rx-contact__btn is-disabled" aria-disabled="true"><Navigation size={20} strokeWidth={1.5} aria-hidden="true" />Navigate</span>}
        </div>
        {error && <div className="rx-alert" role="alert"><CircleAlert size={16} strokeWidth={1.5} aria-hidden="true" /><span>{error}</span></div>}
        <SwipeToConfirm label={`Swipe — Reached ${isPickup ? 'pickup' : 'drop'}`} onConfirm={onReached} />
      </section>
    </main>
  </div>
}

export default RiderReachScreen
