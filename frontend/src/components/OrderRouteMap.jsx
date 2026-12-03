import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { TRACK_RESTAURANT_ICON, TRACK_HOME_ICON } from '../config/mapIcons'
import '../styles/tracking.css'

const FitBounds = ({ points }) => {
  const map = useMap()
  useEffect(() => { if (points.length > 1) map.fitBounds(points, { padding: [48, 48] }) }, [points, map])
  return null
}

// Static restaurant → home route shown before a rider is assigned (Stitch c_16 "preparing").
// `muted` draws the grey dashed line used while the kitchen is still preparing.
const OrderRouteMap = ({ pickupLocation, dropLocation, muted = false }) => {
  if (!pickupLocation?.lat || !dropLocation?.lat) return <div className="tk-map tk-map--empty" role="status">Preparing your order...</div>

  const points = [[pickupLocation.lat, pickupLocation.lng], [dropLocation.lat, dropLocation.lng]]

  return <MapContainer center={points[0]} zoom={13} scrollWheelZoom={false} zoomControl={false} className="tk-map">
    <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    <FitBounds points={points} />
    <Polyline positions={points} pathOptions={{ color: muted ? '#65656B' : '#D7141A', weight: muted ? 3 : 4, dashArray: '5 5', lineCap: 'round' }} />
    <Marker position={points[0]} icon={TRACK_RESTAURANT_ICON} />
    <Marker position={points[1]} icon={TRACK_HOME_ICON} />
  </MapContainer>
}

export default OrderRouteMap
