import { useEffect, useState } from 'react'
import { House, MapPin, Plus, Pencil, Trash2 } from 'lucide-react'
import api from '../config/api'
import useCurrentLocation from '../hooks/useCurrentLocation'
import { LocationMap, MapsLinkInput } from './AddressLocation'
import AddressDetailsForm from './AddressDetailsForm'
import { EMPTY_DRAFT, draftFrom, draftPayload, hasPin, addressLabelOf, addressLineOf } from '../config/addressDraft'
import '../styles/saved-addresses.css'
import '../styles/edit-profile.css'

// Saved-address list + add/edit form (customer profile uses `showDelete`; `selectable` adds a
// "Deliver here" button per card). Cards and the form follow the Stitch C-12 address styling.
const SavedAddresses = ({ selectable = false, onSelect, showDelete = false }) => {
  const [addresses, setAddresses] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isAdding, setIsAdding] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const gps = useCurrentLocation(({ lat, lng }) => setDraft(current => ({ ...current, lat, lng })))

  useEffect(() => {
    api.get('/api/user/addresses').then(({ data }) => setAddresses(data.addresses)).catch(() => {}).finally(() => setIsLoading(false))
  }, [])

  const startEditing = item => {
    setEditingId(item._id)
    setDraft(draftFrom(item))
    setError('')
    setIsAdding(true)
  }

  const cancelForm = () => {
    setIsAdding(false)
    setEditingId(null)
    setDraft(EMPTY_DRAFT)
  }

  const saveAddress = async event => {
    event.preventDefault()
    if (!hasPin(draft)) {
      setError('Use GPS or paste a Google Maps link to set your exact location.')
      return
    }
    try {
      setIsSaving(true)
      setError('')
      const payload = draftPayload(draft)
      const { data } = editingId
        ? await api.patch(`/api/user/addresses/${editingId}`, payload)
        : await api.post('/api/user/addresses', payload)
      setAddresses(data.addresses)
      const savedItem = editingId ? data.addresses.find(item => item._id === editingId) : data.addresses[data.addresses.length - 1]
      cancelForm()
      if (selectable && savedItem) onSelect(savedItem)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save this address.')
    } finally {
      setIsSaving(false)
    }
  }

  const deleteAddress = async id => {
    try {
      const { data } = await api.delete(`/api/user/addresses/${id}`)
      setAddresses(data.addresses)
      if (editingId === id) cancelForm()
    } catch {
      setError('Could not remove this address.')
    }
  }

  if (isLoading) return null

  return <div className="saved-addresses">
    {addresses.length > 0 && <div className="saved-addresses-list">
      {addresses.map(item => <div className={`saved-address-card ${editingId === item._id ? 'is-editing' : ''}`} key={item._id}>
        <span className="saved-address-card__icon" aria-hidden="true">{item.label === 'Home' ? <House size={16} strokeWidth={1.5} /> : <MapPin size={16} strokeWidth={1.5} />}</span>
        <div className="saved-address-card__body">
          <strong>{addressLabelOf(item)}</strong>
          <p>{addressLineOf(item) || 'Pinned location'}</p>
          {item.landmark && <small>Landmark: {item.landmark}</small>}
        </div>
        <div className="saved-address-actions">
          {selectable && <button type="button" className="btn-primary" onClick={() => onSelect(item)}>Deliver here</button>}
          {showDelete && <button type="button" className="saved-address-icon-btn" onClick={() => startEditing(item)} aria-label={`Edit ${addressLabelOf(item)} address`}><Pencil size={16} strokeWidth={1.5} /></button>}
          {showDelete && <button type="button" className="saved-address-icon-btn saved-address-icon-btn--danger" onClick={() => deleteAddress(item._id)} aria-label={`Remove ${addressLabelOf(item)} address`}><Trash2 size={16} strokeWidth={1.5} /></button>}
        </div>
      </div>)}
    </div>}

    {error && !isAdding && <p className="error-text" role="alert">{error}</p>}

    {!isAdding
      ? <button type="button" className="saved-address-add-btn" onClick={() => { setError(''); setIsAdding(true) }}><Plus size={16} strokeWidth={1.5} aria-hidden="true" />Add {addresses.length > 0 ? 'another' : 'an'} address</button>
      : <form className="edit-profile-form saved-address-form" onSubmit={saveAddress}>
        <h3 className="saved-address-form__title">{editingId ? 'Edit address' : 'Add new address'}</h3>
        <LocationMap
          position={hasPin(draft) ? { lat: draft.lat, lng: draft.lng } : null}
          onPinMove={({ lat, lng }) => setDraft(current => ({ ...current, lat, lng }))}
          onLocate={gps.locate}
          isLocating={gps.isLocating}
          hint="Drag pin to adjust"
          showNote={false}
        />
        {gps.error && <p className="error-text" role="alert">{gps.error}</p>}
        <MapsLinkInput idPrefix="saved-addr" onFound={({ lat, lng, placeAddress }) => setDraft(current => ({ ...current, lat, lng, address: placeAddress || current.address }))} />
        <AddressDetailsForm value={draft} onChange={setDraft} idPrefix="saved-addr" />
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="btn-primary" type="submit" disabled={isSaving}>{isSaving ? 'Saving...' : editingId ? 'Update address' : 'Save address'}</button>
          <button type="button" className="btn-ghost" onClick={cancelForm} disabled={isSaving}>Cancel</button>
        </div>
      </form>}
  </div>
}

export default SavedAddresses
