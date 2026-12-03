import { ADDRESS_LABELS } from '../config/address'
import '../styles/address-details.css'

// Stitch C-12 "Add / edit details": label chips (Home / Girlfriend / Boyfriend / Friend / Relative /
// Other + custom name), house/flat no., landmark and the free-text address. `value` is an address
// draft (see config/addressDraft.js); only the text fields are edited here — the pin lives on the map.
const AddressDetailsForm = ({ value, onChange, idPrefix = 'addr', showNotes = true }) => {
  const set = (key, next) => onChange({ ...value, [key]: next })

  return <div className="ad-form">
    <div className="ad-chips" role="radiogroup" aria-label="Whose address is this?">
      {ADDRESS_LABELS.map(label => <button
        type="button"
        role="radio"
        aria-checked={value.label === label}
        key={label}
        className={`ad-chip ${value.label === label ? 'is-active' : ''}`}
        onClick={() => set('label', label)}
      >{label}</button>)}
    </div>
    {value.label === 'Other' && <input
      id={`${idPrefix}-custom`}
      className="ad-input"
      value={value.customLabel}
      onChange={event => set('customLabel', event.target.value)}
      placeholder="Name this address (e.g. Office)"
      aria-label="Address name"
      maxLength={40}
      required
    />}
    <input
      id={`${idPrefix}-house`}
      className="ad-input"
      value={value.houseNo}
      onChange={event => set('houseNo', event.target.value)}
      placeholder="House / Flat / Floor no."
      aria-label="House / Flat / Floor no."
      autoComplete="address-line1"
    />
    <input
      id={`${idPrefix}-landmark`}
      className="ad-input"
      value={value.landmark}
      onChange={event => set('landmark', event.target.value)}
      placeholder="Landmark (optional)"
      aria-label="Landmark (optional)"
    />
    <input
      id={`${idPrefix}-address`}
      className="ad-input"
      value={value.address}
      onChange={event => set('address', event.target.value)}
      placeholder="Area, street, city & pincode"
      aria-label="Address (area, street, city & pincode)"
      autoComplete="address-line2"
    />
    {showNotes && <p className="small-note ad-note">Auto-filled from a Maps link when possible — add your house no., locality and pincode yourself so the rider can recognise it. GPS/map detection is sometimes not accurate; your location always comes from the pin on the map.</p>}
  </div>
}

export default AddressDetailsForm
