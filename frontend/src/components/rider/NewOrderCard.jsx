import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { makeStopIcon } from '../../config/mapIcons'
import { distanceMeters } from '../../config/geo'
import { ArrowLeft, X, CircleAlert } from 'lucide-react'
import SwipeToConfirm from './SwipeToConfirm'
import { AVG_SPEED_KMH, formatRupees, useIsDesktop } from './useRiderLocation'
import '../../styles/riderMap.css'
import '../../styles/rider-shell.css'
import '../../styles/rider-flow.css'

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'

const FitBounds = ({ points, padding }) => {
  const map = useMap()
  useEffect(() => { if (points.length > 1) map.fitBounds(points, { padding, animate: false }) }, [points, padding, map])
  return null
}

const RouteMap = ({ points, pinSize, padding, className }) => {
  const storeIcon = useMemo(() => makeStopIcon('store', pinSize), [pinSize])
  const homeIcon = useMemo(() => makeStopIcon('home', pinSize), [pinSize])
  return <MapContainer center={points[0]} zoom={13} zoomControl={false} attributionControl={false} dragging={false} scrollWheelZoom={false} doubleClickZoom={false} touchZoom={false} keyboard={false} className={className}>
    <TileLayer url={TILE_URL} />
    <FitBounds points={points} padding={padding} />
    <Polyline positions={points} pathOptions={{ color: '#D7141A', weight: pinSize > 36 ? 6 : 4, dashArray: pinSize > 36 ? '10 8' : '6 5', lineCap: 'butt' }} />
    <Marker position={points[0]} icon={storeIcon} />
    <Marker position={points[1]} icon={homeIcon} />
  </MapContainer>
}

const MINI_PADDING = [28, 28]
const LARGE_PADDING = [120, 120]

const initialsOf = name => String(name || 'R').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()

// RD-03 · Stitch rd_03_new_order_overlay: dimmed map behind a sheet (mobile) / route map left +
// details panel right (desktop). The countdown is a client-side accept window — when it runs out
// the dashboard auto-denies the request exactly like the Deny button.
const NewOrderCard = ({ order, riderPos, radiusKm = 10, deadline, onAccept, onDeny, onBack, isAccepting, error }) => {
  const isDesktop = useIsDesktop()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(interval)
  }, [])

  const restaurant = order.items?.[0]?.food?.foodPartner
  const pickup = order.pickupLocation
  const drop = order.dropLocation
  const pickupDistanceKm = riderPos && pickup?.lat ? Number((distanceMeters(riderPos, pickup) / 1000).toFixed(1)) : null
  const dropDistanceKm = order.distanceKm != null ? Number(Number(order.distanceKm).toFixed(1)) : null
  const tripDistanceKm = pickupDistanceKm != null && dropDistanceKm != null ? Number((pickupDistanceKm + dropDistanceKm).toFixed(1)) : dropDistanceKm
  const etaMinutes = pickupDistanceKm != null ? Math.max(1, Math.round((pickupDistanceKm / AVG_SPEED_KMH) * 60)) : null
  const isTooFar = pickupDistanceKm != null && pickupDistanceKm > radiusKm
  const isCod = order.paymentMethod === 'cod' && order.paymentStatus !== 'paid'

  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null
  const countdown = secondsLeft != null ? `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}` : null

  const points = useMemo(() => pickup?.lat && drop?.lat ? [[pickup.lat, pickup.lng], [drop.lat, drop.lng]] : null, [pickup?.lat, pickup?.lng, drop?.lat, drop?.lng])
  const restaurantMeta = [restaurant?.address, isCod ? `COD ${formatRupees(order.total)}` : null].filter(Boolean).join(' · ')

  return <div className="rider-flow-overlay no-overlay" role="dialog" aria-modal="true" aria-label="New delivery request">
    {points && !isDesktop && <div className="no-backdrop-map" aria-hidden="true">
      <MapContainer center={points[0]} zoom={14} zoomControl={false} attributionControl={false} dragging={false} scrollWheelZoom={false} doubleClickZoom={false} touchZoom={false} keyboard={false} className="no-backdrop-map__map">
        <TileLayer url={TILE_URL} />
      </MapContainer>
    </div>}

    <header className="no-header">
      <div className="no-header__inner">
        <button type="button" className="rx-back rx-back--glass" onClick={onBack} aria-label="Back to Duty"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
        <span className="no-timer" role="timer" aria-live="off">New order{countdown ? ` · ${countdown}` : ''}</span>
        <span className="no-header__spacer" aria-hidden="true" />
      </div>
    </header>

    <main className="no-body">
      {points && isDesktop && <section className="no-map no-map--large" aria-label="Pickup and drop route">
        <RouteMap points={points} pinSize={40} padding={LARGE_PADDING} className="no-map__leaflet" />
      </section>}

      <section className="no-panel" aria-label="New delivery request">
        <div className="no-pay">
          <div className="no-pay__text">
            <span className="no-pay__label">Estimated trip pay</span>
            <strong className="no-pay__amount">{formatRupees(order.deliveryFee)}</strong>
          </div>
          {etaMinutes != null && <span className="no-eta">{etaMinutes} min{etaMinutes > 1 ? 's' : ''} away</span>}
        </div>

        {points && !isDesktop && <div className="no-map no-map--mini">
          <RouteMap points={points} pinSize={32} padding={MINI_PADDING} className="no-map__leaflet" />
        </div>}

        <div className="no-tiles">
          <div className="no-tile"><strong>{tripDistanceKm != null ? `${tripDistanceKm} km` : '—'}</strong><span>Total trip</span></div>
          <div className="no-tile"><strong>{pickupDistanceKm != null ? `${pickupDistanceKm} km` : '—'}</strong><span>Pickup</span></div>
          <div className="no-tile"><strong>{dropDistanceKm != null ? `${dropDistanceKm} km` : '—'}</strong><span>Drop</span></div>
        </div>

        <div className="no-restaurant">
          {restaurant?.profilePicture
            ? <img className="no-restaurant__avatar" src={restaurant.profilePicture} alt="" />
            : <span className="no-restaurant__avatar no-restaurant__avatar--initials" aria-hidden="true">{initialsOf(restaurant?.name)}</span>}
          <div className="no-restaurant__text">
            <span className="no-restaurant__name">{restaurant?.name || 'Restaurant'}</span>
            {restaurantMeta && <span className="no-restaurant__meta">{restaurantMeta}</span>}
          </div>
        </div>

        {(error || isTooFar) && <div className="rx-alert" role="alert"><CircleAlert size={16} strokeWidth={1.5} aria-hidden="true" /><span>{error || `This restaurant is more than ${radiusKm} km from your current location`}</span></div>}

        <div className="no-actions">
          <SwipeToConfirm label="Swipe to accept" confirmingLabel="Accepting order..." onConfirm={onAccept} isConfirming={isAccepting} variant="success" />
          <button type="button" className="no-deny" onClick={onDeny} disabled={isAccepting}><X size={20} strokeWidth={1.5} aria-hidden="true" />Deny order</button>
        </div>
      </section>
    </main>
  </div>
}

export default NewOrderCard
