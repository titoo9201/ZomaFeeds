import { useState } from 'react'
import { LocateFixed, Link as LinkIcon, MapPin } from 'lucide-react'
import api from '../config/api'
import PinConfirmMap from './PinConfirmMap'
import '../styles/address-location.css'

// Stitch C-12 location block, shared by AddressFields (signup / profile / location prompt) and the
// checkout address picker. Location is GPS-or-Maps-link only: both just produce a starting
// {lat, lng} guess and PinConfirmMap is where the user confirms (or drags to fix) the exact point.

const LocateButton = ({ onLocate, isLocating }) => <button type="button" className="al-locate" onClick={onLocate} disabled={isLocating}>
  <LocateFixed size={16} strokeWidth={1.5} aria-hidden="true" />{isLocating ? 'Locating...' : 'Use my location'}
</button>

// Map with the Map/Satellite control, draggable pin and a floating "Use my location" button.
// Without a pin yet it shows a neutral placeholder in the same frame.
export const LocationMap = ({ position, onPinMove, onLocate, isLocating, hint = '', showNote = true, showLocate = true, className = '' }) => {
  if (position) return <PinConfirmMap position={position} onDragEnd={onPinMove} hint={hint} showNote={showNote} className={`al-map ${className}`}>
    {showLocate && <LocateButton onLocate={onLocate} isLocating={isLocating} />}
  </PinConfirmMap>

  return <div className={`pin-confirm-map-wrap al-map ${className}`}>
    <div className="pin-confirm-map-frame al-empty">
      <div className="al-empty__copy">
        <span className="al-empty__pin" aria-hidden="true"><MapPin size={20} strokeWidth={1.5} /></span>
        <p>Use my location or paste a Google Maps link to set your exact location.</p>
      </div>
      {showLocate && <LocateButton onLocate={onLocate} isLocating={isLocating} />}
    </div>
  </div>
}

// "Paste Google Maps link…" field + Locate button. Resolves the link on the backend and hands
// back { lat, lng, placeAddress } (placeAddress only for shared-business links).
export const MapsLinkInput = ({ idPrefix = 'addr', onFound }) => {
  const [mapsLink, setMapsLink] = useState('')
  const [isParsing, setIsParsing] = useState(false)
  const [error, setError] = useState('')

  const resolveLink = async () => {
    if (!mapsLink.trim() || isParsing) return
    setError('')
    setIsParsing(true)
    try {
      const { data } = await api.post('/api/geo/parse-maps-link', { url: mapsLink.trim() })
      onFound({ lat: data.location.lat, lng: data.location.lng, placeAddress: data.placeAddress || '' })
      setMapsLink('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not read a location from this link.')
    } finally {
      setIsParsing(false)
    }
  }

  return <div className="al-link">
    <div className="al-link__row">
      <label className="al-link__field" htmlFor={`${idPrefix}-maps-link`}>
        <LinkIcon size={16} strokeWidth={1.5} aria-hidden="true" />
        <input
          id={`${idPrefix}-maps-link`}
          type="text"
          inputMode="url"
          value={mapsLink}
          onChange={event => setMapsLink(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); resolveLink() } }}
          placeholder="Paste Google Maps link..."
          aria-label="Paste Google Maps link (share → copy link)"
        />
      </label>
      <button type="button" className="al-link__btn" onClick={resolveLink} disabled={isParsing || !mapsLink.trim()}>{isParsing ? 'Reading...' : 'Locate'}</button>
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
  </div>
}
