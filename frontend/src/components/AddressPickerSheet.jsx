import { useEffect, useRef, useState } from 'react'
import { LocateFixed, House, Heart, Users, HeartHandshake, MapPin, Plus, Pencil, Trash2 } from 'lucide-react'
import api from '../config/api'
import useCurrentLocation from '../hooks/useCurrentLocation'
import CheckoutSheet from './CheckoutSheet'
import { LocationMap, MapsLinkInput } from './AddressLocation'
import AddressDetailsForm from './AddressDetailsForm'
import LoadingState from './LoadingState'
import { EMPTY_DRAFT, draftFrom, draftPayload, sameDraft, hasPin, addressLabelOf, addressLineOf } from '../config/addressDraft'

const LABEL_ICONS = { Home: House, Girlfriend: Heart, Boyfriend: Heart, Friend: Users, Relative: HeartHandshake }

// C-12 address selector. The form always shows the details of the selected saved address (or a
// new one); editing any detail or dragging its pin turns the CTA into "Save & deliver here".
// GPS / a pasted Maps link while a saved address is merely selected starts a NEW address instead
// of silently moving that saved one.
const AddressPickerSheet = ({ onSelect, onClose, selectedId: initialSelectedId = null }) => {
  const [addresses, setAddresses] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [original, setOriginal] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const formRef = useRef(null)

  const isNew = selectedId === 'new'
  const isDirty = isNew || !sameDraft(draft, original)

  const selectSaved = item => {
    const next = draftFrom(item)
    setSelectedId(item._id)
    setDraft(next)
    setOriginal(next)
    setIsEditing(false)
    setError('')
  }

  const startNew = (patch = {}) => {
    setSelectedId('new')
    setDraft({ ...EMPTY_DRAFT, ...patch })
    setOriginal(null)
    setIsEditing(true)
    setError('')
  }

  useEffect(() => {
    api.get('/api/user/addresses').then(({ data }) => {
      setAddresses(data.addresses)
      const initial = data.addresses.find(item => item._id === initialSelectedId) || data.addresses[0]
      if (initial) { const next = draftFrom(initial); setSelectedId(initial._id); setDraft(next); setOriginal(next) } else { setSelectedId('new'); setIsEditing(true) }
    }).catch(() => {
      setError('Could not load your saved addresses. You can still add a new one.')
      setSelectedId('new')
      setIsEditing(true)
    }).finally(() => setIsLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const applyLocation = ({ lat, lng, placeAddress = '' }) => {
    if (!isNew && !isEditing) startNew({ lat, lng, address: placeAddress })
    else setDraft(current => ({ ...current, lat, lng, address: placeAddress || current.address }))
  }
  const gps = useCurrentLocation(applyLocation)

  const updateDetails = next => { setDraft(next); setIsEditing(true) }
  const movePin = ({ lat, lng }) => { setDraft(current => ({ ...current, lat, lng })); setIsEditing(true) }

  const editSaved = item => {
    selectSaved(item)
    setIsEditing(true)
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      formRef.current?.querySelector('input')?.focus({ preventScroll: true })
    })
  }

  const removeSaved = async item => {
    if (!window.confirm(`Remove the "${addressLabelOf(item)}" address?`)) return
    try {
      const { data } = await api.delete(`/api/user/addresses/${item._id}`)
      setAddresses(data.addresses)
      if (selectedId === item._id) {
        if (data.addresses[0]) selectSaved(data.addresses[0])
        else startNew()
      }
    } catch {
      setError('Could not remove this address.')
    }
  }

  const confirm = async event => {
    event?.preventDefault()
    if (isSaving || isLoading) return
    setError('')
    if (!hasPin(draft)) { setError('Use GPS or paste a Google Maps link to set your exact location.'); return }
    if (!isDirty) {
      const item = addresses.find(address => address._id === selectedId)
      if (item) { onSelect(item); onClose() }
      return
    }
    try {
      setIsSaving(true)
      const payload = draftPayload(draft)
      const { data } = isNew
        ? await api.post('/api/user/addresses', payload)
        : await api.patch(`/api/user/addresses/${selectedId}`, payload)
      setAddresses(data.addresses)
      const savedItem = isNew ? data.addresses[data.addresses.length - 1] : data.addresses.find(item => item._id === selectedId)
      if (savedItem) { onSelect(savedItem); onClose() }
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save this address.')
    } finally {
      setIsSaving(false)
    }
  }

  const ctaLabel = isSaving ? 'Saving...' : isDirty ? 'Save & deliver here' : 'Deliver here'
  const locateLabel = gps.isLocating ? 'Locating...' : 'Use my location'

  return <CheckoutSheet
    label="Select delivery address"
    title="Delivery address"
    desktopTitle="Delivery addresses"
    onClose={onClose}
    className="ap-sheet"
    headerRight={<button type="button" className="ap-header-locate cs-only-desktop" onClick={gps.locate} disabled={gps.isLocating}><LocateFixed size={16} strokeWidth={1.5} aria-hidden="true" />{locateLabel}</button>}
    footer={<button type="submit" form="ap-form" className="cs-cta" disabled={isSaving || isLoading}>{ctaLabel}</button>}
  >
    <div className="ap-main">
      <section className="ap-location" aria-label="Pin location on map">
        <LocationMap
          position={hasPin(draft) ? { lat: draft.lat, lng: draft.lng } : null}
          onPinMove={movePin}
          onLocate={gps.locate}
          isLocating={gps.isLocating}
          hint="Drag pin to adjust"
          showNote={false}
          className="ap-map"
        />
        {gps.error && <p className="error-text" role="alert">{gps.error}</p>}
        <MapsLinkInput idPrefix="ap" onFound={applyLocation} />
      </section>

      <div className="ap-side">
        {isLoading ? <LoadingState label="Loading saved addresses..." /> : <section className="ap-saved" aria-label="Saved addresses">
          {addresses.length > 0 && <h2 className="ap-saved__title">Saved addresses</h2>}
          {addresses.map(item => {
            const isSelected = selectedId === item._id
            const LabelIcon = LABEL_ICONS[item.label] || MapPin
            return <div className={`ap-card ${isSelected ? 'is-selected' : ''}`} key={item._id}>
              <label className="ap-card__main">
                <input type="radio" name="ap-address" className="cs-radio ap-card__radio" checked={isSelected} onChange={() => selectSaved(item)} />
                <span className="ap-card__body">
                  <span className="ap-card__top">
                    <span className="ap-card__name"><LabelIcon size={16} strokeWidth={1.5} aria-hidden="true" />{addressLabelOf(item)}</span>
                    {isSelected && <span className="ap-chip">Selected</span>}
                  </span>
                  <span className="ap-card__address">{addressLineOf(item) || 'Pinned location'}</span>
                  {item.landmark && <span className="ap-card__meta">Landmark: {item.landmark}</span>}
                </span>
              </label>
              <div className="ap-card__actions">
                <button type="button" className="ap-icon-btn" onClick={() => editSaved(item)} aria-label={`Edit ${addressLabelOf(item)} address`}><Pencil size={16} strokeWidth={1.5} aria-hidden="true" /></button>
                <button type="button" className="ap-icon-btn ap-icon-btn--danger" onClick={() => removeSaved(item)} aria-label={`Remove ${addressLabelOf(item)} address`}><Trash2 size={16} strokeWidth={1.5} aria-hidden="true" /></button>
              </div>
            </div>
          })}
          {addresses.length > 0 && <div className={`ap-card ap-card--new ${isNew ? 'is-selected' : ''}`}>
            <label className="ap-card__main">
              <input type="radio" name="ap-address" className="cs-radio ap-card__radio" checked={isNew} onChange={() => startNew()} />
              <span className="ap-card__body">
                <span className="ap-card__top">
                  <span className="ap-card__name"><Plus size={16} strokeWidth={1.5} aria-hidden="true" />Add new address</span>
                  {isNew && <span className="ap-chip">Selected</span>}
                </span>
              </span>
            </label>
          </div>}
        </section>}

        <form id="ap-form" className="ap-form" ref={formRef} onSubmit={confirm}>
          <h2 className="ap-form__title">{isNew ? 'Add new address' : 'Add / edit details'}</h2>
          <AddressDetailsForm value={draft} onChange={updateDetails} idPrefix="ap" />
          {error && <p className="error-text" role="alert">{error}</p>}
          <button type="submit" className="cs-cta cs-only-desktop" disabled={isSaving || isLoading}>{ctaLabel}</button>
        </form>
      </div>
    </div>
  </CheckoutSheet>
}

export default AddressPickerSheet
