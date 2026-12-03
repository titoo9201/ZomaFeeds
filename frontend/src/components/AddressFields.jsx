import useCurrentLocation from '../hooks/useCurrentLocation'
import { LocationMap, MapsLinkInput } from './AddressLocation'
import '../styles/address-fields.css'

// Location capture is GPS-or-Maps-link only — no free-text address is ever geocoded. Both
// methods just produce a starting {lat, lng} guess; PinConfirmMap is the single choke point
// where the user actually confirms (or drags to fix) the exact point that gets saved. The
// address text field is separate and purely cosmetic: pre-filled from Google's own text when a
// Maps link resolves to one, but always freely editable — whatever it holds at save time is
// trusted as-is, never re-geocoded.
// Layout follows Stitch C-12: map (Map/Satellite · pin · Use my location) → Maps link → address.
const AddressFields = ({ value, onChange, idPrefix = 'addr' }) => {
  const gps = useCurrentLocation(({ lat, lng }) => onChange({ ...value, lat, lng }))
  const hasPin = Number.isFinite(value.lat) && Number.isFinite(value.lng)

  return <div className="address-fields">
    <LocationMap
      position={hasPin ? { lat: value.lat, lng: value.lng } : null}
      onPinMove={({ lat, lng }) => onChange({ ...value, lat, lng })}
      onLocate={gps.locate}
      isLocating={gps.isLocating}
      hint="Drag pin to adjust"
    />
    {gps.error && <p className="error-text" role="alert">{gps.error}</p>}

    {/* A shared-business link carries Google's own readable address — pre-fill the editable
        address field with it. Doesn't clobber existing text when the link has no address of
        its own (e.g. a dropped-pin/"your location" link only carries coordinates). */}
    <MapsLinkInput idPrefix={idPrefix} onFound={({ lat, lng, placeAddress }) => onChange({ ...value, lat, lng, address: placeAddress || value.address })} />

    <div className="field-group">
      <label htmlFor={`${idPrefix}-address`}>Address (optional)</label>
      <input
        id={`${idPrefix}-address`}
        value={value.address}
        onChange={event => onChange({ ...value, address: event.target.value })}
        placeholder="e.g. Flat 201, ABC Apartments, Near Shivalik Hospital"
      />
      <p className="small-note">Auto-filled when possible, but maps data for smaller streets is often just the city/pincode — add your house/shop no. and locality name yourself so the rider can actually recognise it. Shown to the rider/restaurant only; not used to find your location, which always comes from the pin above.</p>
      <p className="small-note">Note: GPS/map location detection is sometimes not accurate. Please also type your area's pincode, and your house no./building no./office no., etc., along with the locality name, so the address is clear.</p>
    </div>
  </div>
}

export default AddressFields
