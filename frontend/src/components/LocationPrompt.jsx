import { useEffect, useState } from 'react'
import { MapPin, Plus, ChevronLeft } from 'lucide-react'
import api from '../config/api'
import AddressFields from './AddressFields'
import { useSession } from './SessionContext'
import { EMPTY_ADDRESS, ADDRESS_LABELS } from '../config/address'
import '../styles/locationPrompt.css'
import '../styles/saved-addresses.css'
import '../styles/edit-profile.css'

const labelText = item => item.label === 'Other' ? (item.customLabel || 'Other') : item.label

// "Flat 1, Test Apartments, Indiranagar, Bengaluru 560038" → "Indiranagar"
const areaOf = address => {
  if (!address) return ''
  const parts = address.split(',').map(part => part.replace(/\b\d{6}\b/g, '').trim()).filter(Boolean)
  if (!parts.length) return ''
  return parts.length >= 3 ? parts[parts.length - 2] : parts[parts.length - 1]
}

// Text shown in the "Delivering to" pill (User.locationLabel, max 80 chars server-side).
const pillLabel = (label, address) => [label, areaOf(address)].filter(Boolean).join(' · ').slice(0, 80) || 'Pinned location'

const sameSpot = (coordinates, item) => Array.isArray(coordinates) && Math.abs(coordinates[1] - item.lat) < 1e-5 && Math.abs(coordinates[0] - item.lng) < 1e-5

// Sets the home-feed location (User.location, drives the radius feed query) either from an
// existing saved delivery address (User.savedAddresses) or from a freshly GPS/Maps-link confirmed
// pin — the same AddressFields + PinConfirmMap used everywhere else in the app, never a separate
// text-address flow. A brand new location can optionally be saved into the address book
// afterward, under an existing label (overwriting it) or a new one. Every path also stores the
// "Delivering to" label (PATCH /api/user/location `label`).
const LocationPrompt = ({ onLocationSet, onSkip }) => {
  const session = useSession()
  const currentCoordinates = session?.account?.location?.coordinates
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(true)
  const [savedAddresses, setSavedAddresses] = useState([])
  const [view, setView] = useState('new') // 'pick' | 'new' | 'save-choice'
  const [newLocation, setNewLocation] = useState(EMPTY_ADDRESS)
  const [selectedSavedId, setSelectedSavedId] = useState('')
  const [shouldSave, setShouldSave] = useState(true)
  const [confirmedCoords, setConfirmedCoords] = useState(null)
  const [confirmedUser, setConfirmedUser] = useState(null)
  const [saveMode, setSaveMode] = useState('existing') // 'existing' | 'new'
  const [overwriteId, setOverwriteId] = useState('')
  const [newLabel, setNewLabel] = useState('Home')
  const [newCustomLabel, setNewCustomLabel] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/api/user/addresses').then(({ data }) => {
      const addresses = data.addresses || []
      setSavedAddresses(addresses)
      if (addresses.length) {
        const active = addresses.find(item => sameSpot(currentCoordinates, item)) || addresses[0]
        setView('pick')
        setSelectedSavedId(active._id)
        setSaveMode('existing')
        setOverwriteId(addresses[0]._id)
      } else {
        setSaveMode('new')
      }
    }).catch(() => {}).finally(() => setIsLoadingAddresses(false))
    // Only on mount — the session's coordinates just pick the initially highlighted address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const useSavedAddress = async () => {
    const item = savedAddresses.find(saved => saved._id === selectedSavedId)
    if (!item) return
    try {
      setIsSubmitting(true)
      setError('')
      const { data } = await api.patch('/api/user/location', { lat: item.lat, lng: item.lng, label: pillLabel(labelText(item), item.address) })
      onLocationSet(data.user)
    } catch {
      setError('Could not set this as your location. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const hasNewPin = Number.isFinite(newLocation.lat) && Number.isFinite(newLocation.lng)

  const confirmNewLocation = async () => {
    if (!hasNewPin) return
    try {
      setIsSubmitting(true)
      setError('')
      const { data } = await api.patch('/api/user/location', { lat: newLocation.lat, lng: newLocation.lng, label: pillLabel('', newLocation.address) })
      if (!shouldSave) { onLocationSet(data.user); return }
      setConfirmedUser(data.user)
      setConfirmedCoords({ lat: newLocation.lat, lng: newLocation.lng })
      setView('save-choice')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not set your location. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const skipSaving = () => onLocationSet(confirmedUser)

  const saveAddress = async () => {
    setError('')
    if (saveMode === 'new' && newLabel === 'Other' && !newCustomLabel.trim()) {
      setError('Enter a label for this address.')
      return
    }
    try {
      setIsSubmitting(true)
      const { lat, lng } = confirmedCoords
      let savedLabel
      if (saveMode === 'existing') {
        const target = savedAddresses.find(item => item._id === overwriteId)
        await api.patch(`/api/user/addresses/${overwriteId}`, {
          label: target.label, customLabel: target.customLabel, lat, lng, address: newLocation.address
        })
        savedLabel = labelText(target)
      } else {
        await api.post('/api/user/addresses', { label: newLabel, customLabel: newCustomLabel, lat, lng, address: newLocation.address })
        savedLabel = newLabel === 'Other' ? newCustomLabel.trim() : newLabel
      }
      // Now that the spot has a name, show it in the "Delivering to" pill.
      const { data } = await api.patch('/api/user/location', { lat, lng, label: pillLabel(savedLabel, newLocation.address) }).catch(() => ({ data: { user: confirmedUser } }))
      onLocationSet(data.user)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save this address. You can still skip saving.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoadingAddresses) return <section className="location-prompt location-prompt--loading" aria-busy="true"><span className="location-prompt-skel" /><span className="location-prompt-skel location-prompt-skel--row" /></section>

  return <section className="location-prompt" aria-labelledby="location-prompt-title">
    <div className="location-prompt-head">
      <MapPin size={16} strokeWidth={1.5} aria-hidden="true" />
      <h2 id="location-prompt-title">{view === 'save-choice' ? 'Save this address?' : view === 'new' ? 'Set delivery location' : 'Choose delivery location'}</h2>
    </div>
    {view !== 'save-choice' && <p className="location-prompt-sub">Share your location to get a feed sorted by what's close and highly rated.</p>}

    {view === 'pick' && <div className="location-prompt-body">
      <div className="location-prompt-options" role="radiogroup" aria-label="Saved addresses">
        {savedAddresses.map(item => {
          const isSelected = item._id === selectedSavedId
          const isActive = sameSpot(currentCoordinates, item)
          return <button key={item._id} type="button" role="radio" aria-checked={isSelected} className={`location-prompt-option ${isSelected ? 'is-selected' : ''}`} onClick={() => setSelectedSavedId(item._id)}>
            <span className="location-prompt-option__text">
              <span className="location-prompt-option__title">Saved · {labelText(item)}{areaOf(item.address) ? ` (${areaOf(item.address)})` : ''}</span>
              <span className="location-prompt-option__sub">{item.address}</span>
            </span>
            {isActive ? <span className="location-prompt-option__tag">Active</span> : isSelected ? <span className="location-prompt-option__tag">Selected</span> : null}
          </button>
        })}
        <button type="button" className="location-prompt-option" onClick={() => setView('new')}>
          <span className="location-prompt-option__title">Add new address</span>
          <Plus size={16} strokeWidth={1.5} className="location-prompt-option__plus" aria-hidden="true" />
        </button>
      </div>
      <div className="location-prompt-actions">
        <button type="button" className="location-prompt-btn" onClick={useSavedAddress} disabled={isSubmitting}>{isSubmitting ? 'Setting...' : 'Deliver here'}</button>
        {onSkip && <button type="button" className="location-prompt-link" onClick={onSkip}>Maybe later</button>}
      </div>
    </div>}

    {view === 'new' && <div className="location-prompt-body">
      <AddressFields value={newLocation} onChange={setNewLocation} idPrefix="home-location" />
      <label className="location-prompt-check">
        <input type="checkbox" checked={shouldSave} onChange={event => setShouldSave(event.target.checked)} />
        <span>Save this location for future orders</span>
      </label>
      <div className="location-prompt-actions">
        <button type="button" className="location-prompt-btn" onClick={confirmNewLocation} disabled={isSubmitting || !hasNewPin}>{isSubmitting ? 'Setting...' : 'Use this location'}</button>
        {savedAddresses.length > 0 && <button type="button" className="location-prompt-link location-prompt-link--icon" onClick={() => setView('pick')}><ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />Saved addresses</button>}
        {onSkip && <button type="button" className="location-prompt-link" onClick={onSkip}>Maybe later</button>}
      </div>
    </div>}

    {view === 'save-choice' && <div className="location-prompt-body">
      <p className="location-prompt-sub">Your location is set. Save this address for later?</p>
      <div className="location-prompt-options" role="radiogroup" aria-label="How to save">
        {savedAddresses.length > 0 && <label className={`location-prompt-option ${saveMode === 'existing' ? 'is-selected' : ''}`}>
          <span className="location-prompt-option__title">Update an existing address</span>
          <input type="radio" name="save-mode" checked={saveMode === 'existing'} onChange={() => setSaveMode('existing')} />
        </label>}
        {saveMode === 'existing' && savedAddresses.length > 0 && <div className="field-group">
          <select value={overwriteId} onChange={event => setOverwriteId(event.target.value)} aria-label="Address to update">
            {savedAddresses.map(item => <option key={item._id} value={item._id}>{labelText(item)} — {item.address}</option>)}
          </select>
        </div>}
        <label className={`location-prompt-option ${saveMode === 'new' ? 'is-selected' : ''}`}>
          <span className="location-prompt-option__title">Save as a new address</span>
          <input type="radio" name="save-mode" checked={saveMode === 'new'} onChange={() => setSaveMode('new')} />
        </label>
      </div>
      {saveMode === 'new' && <div className="location-prompt-labels">
        <div className="location-prompt-chips" role="radiogroup" aria-label="Address label">
          {ADDRESS_LABELS.map(item => <button key={item} type="button" role="radio" aria-checked={newLabel === item} className={`location-prompt-chip ${newLabel === item ? 'is-selected' : ''}`} onClick={() => setNewLabel(item)}>{item}</button>)}
        </div>
        {newLabel === 'Other' && <div className="field-group">
          <input value={newCustomLabel} onChange={event => setNewCustomLabel(event.target.value)} placeholder="e.g. Office" aria-label="Custom label" />
        </div>}
      </div>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="location-prompt-actions">
        <button type="button" className="location-prompt-btn" onClick={saveAddress} disabled={isSubmitting}>{isSubmitting ? 'Saving...' : 'Save address'}</button>
        <button type="button" className="location-prompt-btn location-prompt-btn--soft" onClick={skipSaving} disabled={isSubmitting}>Just use it this once</button>
      </div>
    </div>}

    {error && view !== 'save-choice' && <p className="error-text" role="alert">{error}</p>}
  </section>
}

export default LocationPrompt
