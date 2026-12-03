import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import api from '../config/api'
import { useOrderRoom, useSocketEvent } from '../config/live'
import { TRACK_RESTAURANT_ICON, TRACK_HOME_ICON, TRACK_RIDER_ICON } from '../config/mapIcons'
import { useSmoothMarker } from '../hooks/useSmoothMarker'
import '../styles/tracking.css'

// Frames restaurant, rider and home once per leg (like the Stitch overview), then only pans when
// the moving rider drifts out of view so the customer's own zoom/pan isn't fought on every fix.
const TrackFit = ({ points, rider, legKey }) => {
  const map = useMap()
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [56, 56], maxZoom: 16 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legKey, map])
  useEffect(() => {
    if (rider && !map.getBounds().pad(-0.1).contains([rider.lat, rider.lng])) map.panTo([rider.lat, rider.lng])
  }, [rider, map])
  return null
}

// Live rider map for the customer tracking screen (Stitch c_16): restaurant, rider (bike) and home
// pins. The whole restaurant → home road is always drawn (faint), and the part the rider still has
// to ride (to the restaurant before pickup, home after) is drawn on top in solid red. The ETA pill is drawn by the page,
// which receives the route duration through `onEta` (minutes, or null while unknown).
// Cash-on-delivery is confirmed by the rider on their own drop screen — this is a pure view.
const RiderTrackingMap = ({ order, onEta }) => {
  const [riderFix, setRiderFix] = useState(order.rider?.currentLocation || null)
  const [route, setRoute] = useState(null)
  const [deliveryRoute, setDeliveryRoute] = useState(null)
  const { position: riderPos } = useSmoothMarker(riderFix)

  useEffect(() => { setRiderFix(order.rider?.currentLocation || null) }, [order.rider?.currentLocation])

  useOrderRoom(order._id)
  useSocketEvent('rider:location', data => { if (data?.lat != null) setRiderFix({ lat: data.lat, lng: data.lng }) })

  // Route refresh: on mount, whenever the leg changes (pickup → drop), and every 15 s.
  useEffect(() => {
    let cancelled = false
    const loadRoute = () => api.get(`/api/orders/${order._id}/route`).then(({ data }) => {
      if (cancelled) return
      if (data.deliveryRoute?.geometry) setDeliveryRoute(data.deliveryRoute.geometry.map(point => [point.lat, point.lng]))
      if (data.route?.geometry) {
        setRoute(data.route.geometry.map(point => [point.lat, point.lng]))
        onEta?.(Math.max(1, Math.round(data.route.duration / 60)))
      }
    }).catch(() => {})
    loadRoute()
    const interval = window.setInterval(loadRoute, 15000)
    return () => { cancelled = true; window.clearInterval(interval) }
  }, [order._id, order.riderStatus, onEta])

  if (!riderPos) return <div className="tk-map tk-map--empty" role="status">Waiting for your delivery partner's location...</div>

  const pickup = order.pickupLocation
  const drop = order.dropLocation

  return <MapContainer center={[riderPos.lat, riderPos.lng]} zoom={14} scrollWheelZoom={false} zoomControl={false} className="tk-map">
    <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    <TrackFit points={[[riderPos.lat, riderPos.lng], ...[pickup, drop].filter(point => point?.lat != null).map(point => [point.lat, point.lng])]} rider={riderFix} legKey={order.riderStatus} />
    {deliveryRoute && <Polyline positions={deliveryRoute} pathOptions={{ color: '#D7141A', weight: 6, opacity: 0.3, lineCap: 'round', lineJoin: 'round' }} />}
    {route && <Polyline positions={route} pathOptions={{ color: '#D7141A', weight: 5, lineCap: 'round', lineJoin: 'round' }} />}
    {pickup?.lat != null && <Marker position={[pickup.lat, pickup.lng]} icon={TRACK_RESTAURANT_ICON} />}
    {drop?.lat != null && <Marker position={[drop.lat, drop.lng]} icon={TRACK_HOME_ICON} zIndexOffset={500} />}
    <Marker position={[riderPos.lat, riderPos.lng]} icon={TRACK_RIDER_ICON} zIndexOffset={1000} />
  </MapContainer>
}

export default RiderTrackingMap
