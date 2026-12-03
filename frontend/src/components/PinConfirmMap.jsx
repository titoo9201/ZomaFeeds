import { useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, Marker, ZoomControl } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import MapRecenter from './MapRecenter'
import { MAP_PIN_PATHS } from '../config/mapIcons'
import '../styles/pinConfirmMap.css'

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

// Stitch C-12 pin: 40px red circle with a white ring, optionally with a "Drag pin to adjust"
// bubble floating above it (the bubble is part of the marker so it follows the drag).
const makePinIcon = hint => L.divIcon({
  html: `<span class="pin-confirm-marker-group">${hint ? `<span class="pin-confirm-hint">${escapeHtml(hint)}</span>` : ''}<span class="pin-confirm-marker"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MAP_PIN_PATHS}</svg></span></span>`,
  className: 'pin-confirm-marker-wrap',
  iconSize: [40, 40],
  iconAnchor: [20, 20]
})

// Many smaller Indian localities have little/no street-name coverage in OpenStreetMap — satellite
// imagery lets people recognise their own house/street by shape instead of relying on text labels.
// "Satellite" stacks Esri's imagery with its road/place-name reference overlay on top (a "hybrid"
// view, closer to what people expect from Google Maps) instead of a bare, unlabelled photo.
const TILE_LAYERS = {
  street: [{ url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; OpenStreetMap contributors' }],
  satellite: [
    { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attribution: '&copy; Esri' },
    { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}' }
  ]
}

// Shows the geocoder's best guess as a draggable pin; the caller only trusts the coordinates
// once the user has had a chance to drag it to the exact spot (geocoding Indian addresses by
// text alone can land several km off — see PinConfirmMap's callers for why this exists).
// Optional: `hint` (bubble above the pin), `children` (overlay controls, e.g. "Use my location"),
// `showNote` (the drag help line under the map), `className` (size variants).
const PinConfirmMap = ({ position, onDragEnd, hint = '', children, showNote = true, className = '' }) => {
  const markerRef = useRef(null)
  const [layer, setLayer] = useState('street')
  const icon = useMemo(() => makePinIcon(hint), [hint])

  if (!position) return null

  const handleDragEnd = () => {
    const marker = markerRef.current
    if (!marker) return
    const { lat, lng } = marker.getLatLng()
    onDragEnd({ lat, lng })
  }

  return <div className={`pin-confirm-map-wrap ${className}`}>
    <div className="pin-confirm-map-frame">
      <div className="pin-confirm-layer-toggle" role="group" aria-label="Map style">
        <button type="button" className={layer === 'street' ? 'is-active' : ''} aria-pressed={layer === 'street'} onClick={() => setLayer('street')}>Map</button>
        <button type="button" className={layer === 'satellite' ? 'is-active' : ''} aria-pressed={layer === 'satellite'} onClick={() => setLayer('satellite')}>Satellite</button>
      </div>
      <MapContainer center={[position.lat, position.lng]} zoom={16} scrollWheelZoom zoomControl={false} className="pin-confirm-map">
        <ZoomControl position="bottomleft" />
        {TILE_LAYERS[layer].map(tile => <TileLayer key={tile.url} attribution={tile.attribution} url={tile.url} />)}
        <MapRecenter position={position} />
        <Marker position={[position.lat, position.lng]} icon={icon} draggable eventHandlers={{ dragend: handleDragEnd }} ref={markerRef} />
      </MapContainer>
      {children}
    </div>
    {showNote && <p className="small-note">Drag the pin to your exact spot. Zoom out first if you're not sure where you are, then zoom back in on your house.</p>}
  </div>
}

export default PinConfirmMap
