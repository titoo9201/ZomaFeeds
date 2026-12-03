import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, MapPin, MapPinOff, AlertTriangle, Camera, Store, Check } from 'lucide-react'
import { MapContainer, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import api from '../../config/api'
import '../../styles/partner.css'
import '../../styles/locationPrompt.css'
import '../../styles/partner-profile.css'
import LoadingState from '../../components/LoadingState'
import { PartnerSubHeader } from '../../components/PartnerBottomNav'
import { clearCart, clearActiveOrderId } from '../../config/cart'
import AddressFields from '../../components/AddressFields'
import { EMPTY_ADDRESS } from '../../config/address'
import { CUISINES, MAX_CUISINES } from '../../config/cuisines'

const RESTAURANT_TYPES = ['Veg', 'Non-Veg', 'Both']
const MIN_PREP = 5
const MAX_PREP = 120

const fieldsFromProfile = profile => ({
  name: profile?.name || '',
  contactName: profile?.contactName || '',
  phone: profile?.phone || '',
  email: profile?.email || '',
  restaurantType: profile?.restaurantType || 'Both',
  packagingCharge: profile?.packagingCharge || 0,
  prepTimeMinutes: profile?.prepTimeMinutes || 20,
  cuisines: Array.isArray(profile?.cuisines) ? profile.cuisines : [],
})

const serializeFields = value => JSON.stringify(Object.entries(value).map(([key, item]) => [key, Array.isArray(item) ? [...item].sort() : String(item).trim()]))

const formatCompact = value => {
  const number = Number(value || 0)
  if (number >= 100000) return `${(number / 100000).toFixed(1).replace(/\.0$/, '')}L`
  if (number >= 1000) return `${(number / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(number)
}

// R-08 / R-09 — kitchen profile (Stitch r_08): header with Logout · stats · kitchen settings form
// (always visible; Cancel resets to the saved values).
const Profile = () => {
  const [profile, setProfile] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState(fieldsFromProfile(null))
  const [addressFields, setAddressFields] = useState(EMPTY_ADDRESS)
  const [picture, setPicture] = useState(null)
  const [picturePreview, setPicturePreview] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [savedAt, setSavedAt] = useState(0)
  const locationRef = useRef(null)
  const pictureInputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    api.get('/api/food-partner/me').then(({ data }) => {
      setProfile(data.foodPartner)
      setFields(fieldsFromProfile(data.foodPartner))
    }).catch(() => setError('Unable to load this profile.')).finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    if (!picture) { setPicturePreview(''); return undefined }
    const url = URL.createObjectURL(picture)
    setPicturePreview(url)
    return () => URL.revokeObjectURL(url)
  }, [picture])

  const logout = async () => {
    try { setIsLoggingOut(true); await api.get('/api/auth/food-partner/logout'); clearCart(); clearActiveOrderId(); navigate('/', { replace: true }) } catch { setError('Unable to log out right now.'); setIsLoggingOut(false) }
  }

  const updateField = (field, value) => { setFields(previous => ({ ...previous, [field]: value })); setSavedAt(0) }
  const toggleCuisine = cuisine => setFields(previous => {
    const has = previous.cuisines.includes(cuisine)
    if (!has && previous.cuisines.length >= MAX_CUISINES) return previous
    setSavedAt(0)
    return { ...previous, cuisines: has ? previous.cuisines.filter(item => item !== cuisine) : [...previous.cuisines, cuisine] }
  })

  const hasNewPin = Number.isFinite(addressFields.lat) && Number.isFinite(addressFields.lng)
  const savedFields = useMemo(() => fieldsFromProfile(profile), [profile])
  const isDirty = Boolean(picture) || hasNewPin || serializeFields(fields) !== serializeFields(savedFields)
  const prepNumber = Number(fields.prepTimeMinutes)
  const prepError = !Number.isFinite(prepNumber) || prepNumber < MIN_PREP || prepNumber > MAX_PREP ? `Preparation time must be between ${MIN_PREP} and ${MAX_PREP} minutes.` : ''

  const reset = () => {
    setFields(savedFields)
    setAddressFields(EMPTY_ADDRESS)
    setPicture(null)
    setSaveError('')
  }

  const saveProfile = async event => {
    event.preventDefault()
    if (prepError) { setSaveError(prepError); return }
    try {
      setIsSaving(true)
      setSaveError('')
      const formData = new FormData()
      const { cuisines, ...rest } = fields
      Object.entries(rest).forEach(([key, value]) => formData.append(key, value))
      formData.append('cuisines', JSON.stringify(cuisines))
      if (hasNewPin) {
        formData.append('lat', addressFields.lat)
        formData.append('lng', addressFields.lng)
        if (addressFields.address?.trim()) formData.append('address', addressFields.address.trim())
      }
      if (picture) formData.append('profilePicture', picture)
      const { data } = await api.patch('/api/food-partner/me', formData)
      const next = { ...profile, ...data.foodPartner }
      setProfile(next)
      setFields(fieldsFromProfile(next))
      setAddressFields(EMPTY_ADDRESS)
      setPicture(null)
      setSavedAt(Date.now())
    } catch (requestError) {
      setSaveError(requestError.response?.data?.message || 'Could not save changes.')
    } finally {
      setIsSaving(false)
    }
  }

  const coordinates = profile?.location?.coordinates
  const mapCenter = Array.isArray(coordinates) && coordinates.length === 2 ? [coordinates[1], coordinates[0]] : null
  const avatar = picturePreview || profile?.profilePicture

  const header = <PartnerSubHeader title="Kitchen profile" right={<button type="button" className="pt-btn pp-logout" onClick={logout} disabled={isLoggingOut}><LogOut size={16} strokeWidth={1.5} aria-hidden="true" />{isLoggingOut ? 'Logging out...' : 'Logout'}</button>} />

  if (isLoading) return <div className="pp-page">{header}<main className="pp-layout"><LoadingState label="Loading restaurant profile..." /></main></div>
  if (!profile) return <div className="pp-page">{header}<main className="pp-layout"><div className="pt-alert" role="alert"><AlertTriangle size={20} strokeWidth={1.5} aria-hidden="true" />{error || 'Unable to load this profile.'}</div></main></div>

  return <div className="pp-page">
    {header}
    <main className="pp-layout">
      {error && <div className="pt-alert" role="alert"><AlertTriangle size={20} strokeWidth={1.5} aria-hidden="true" />{error}</div>}

      {!profile.location && <div className="location-reminder-banner pp-banner" role="status">
        <span><MapPinOff size={20} strokeWidth={1.5} aria-hidden="true" />Your restaurant isn't geolocated yet — nearby customers won't see you in their feed.</span>
        <button type="button" onClick={() => locationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Set location now</button>
      </div>}

      <section className="pp-stats" aria-label="Kitchen stats">
        <div className="pt-card pp-stat"><span className="pt-headline-md pt-tabular">{formatCompact(profile.customersServed)}</span><span className="pt-label-sm pt-muted">Customers served</span></div>
        <div className="pt-card pp-stat"><span className="pt-headline-md pt-tabular">{formatCompact(profile.foodItemsServed)}</span><span className="pt-label-sm pt-muted">Food items served</span></div>
        <div className="pt-card pp-stat"><span className={`pt-headline-md pt-tabular ${profile.reviewCount ? 'pp-stat__rating' : ''}`}>{profile.reviewCount ? `${profile.averageRating || 0} ★` : '–'}</span><span className="pt-label-sm pt-muted">{profile.reviewCount ? `Kitchen rating · ${profile.reviewCount} review${profile.reviewCount === 1 ? '' : 's'}` : 'No ratings yet'}</span></div>
      </section>

      <form className="pt-card pp-settings" onSubmit={saveProfile} noValidate>
        <h2 className="pt-title-lg">Kitchen settings</h2>

        <div className="pp-avatar-row">
          {avatar ? <img className="pp-avatar" src={avatar} alt="" /> : <span className="pp-avatar pp-avatar--fallback" aria-hidden="true">{profile.name?.trim()?.slice(0, 1)?.toUpperCase() || <Store size={20} strokeWidth={1.5} />}</span>}
          <div className="pp-avatar-row__text">
            <span className="pt-label-lg">Profile picture</span>
            <span className="pt-label-sm pt-muted">{picture ? picture.name : 'Shown on your store page and story ring'}</span>
          </div>
          <input ref={pictureInputRef} id="editPicture" className="pp-file-input" type="file" accept="image/*" onChange={event => { setPicture(event.target.files?.[0] || null); setSavedAt(0) }} tabIndex={-1} aria-hidden="true" />
          <button type="button" className="pt-btn pt-btn--soft" onClick={() => pictureInputRef.current?.click()}><Camera size={16} strokeWidth={1.5} aria-hidden="true" />{avatar ? 'Change' : 'Upload'}</button>
        </div>

        <div className="pp-grid">
          <label className="pt-field"><span className="pt-field__label">Business name</span><input id="editBizName" className="pt-input" type="text" value={fields.name} onChange={event => updateField('name', event.target.value)} required /></label>
          <label className="pt-field"><span className="pt-field__label">Contact name</span><input id="editContactName" className="pt-input" type="text" value={fields.contactName} onChange={event => updateField('contactName', event.target.value)} required /></label>
          <label className="pt-field"><span className="pt-field__label">Phone</span><input id="editPhone" className="pt-input pt-tabular" type="tel" value={fields.phone} onChange={event => updateField('phone', event.target.value)} required /></label>
          <label className="pt-field"><span className="pt-field__label">Email</span><input id="editEmail" className="pt-input" type="email" value={fields.email} onChange={event => updateField('email', event.target.value)} required /></label>
          <label className="pt-field">
            <span className="pt-field__label">Packaging charge</span>
            <span className="pp-affix"><span aria-hidden="true">₹</span><input id="editPackagingCharge" className="pt-input pt-tabular" type="number" min="0" step="1" value={fields.packagingCharge} onChange={event => updateField('packagingCharge', event.target.value)} /></span>
            <span className="pt-field__hint">Added to every bill as its own line. Leave at 0 if you don't charge for packaging.</span>
          </label>
          <label className="pt-field">
            <span className="pt-field__label">Preparation time</span>
            <span className="pp-affix pp-affix--suffix"><input id="editPrepTime" className="pt-input pt-tabular" type="number" min={MIN_PREP} max={MAX_PREP} step="1" value={fields.prepTimeMinutes} onChange={event => updateField('prepTimeMinutes', event.target.value)} aria-invalid={Boolean(prepError)} /><span aria-hidden="true">min</span></span>
            <span className={`pt-field__hint ${prepError ? 'pp-hint--error' : ''}`}>{prepError || `Typical time to get an order ready (${MIN_PREP}–${MAX_PREP} min). Used for delivery ETAs.`}</span>
          </label>
        </div>

        <div className="pt-field">
          <span className="pt-field__label" id="pp-type-label">Kitchen type</span>
          <div className="pp-type" role="radiogroup" aria-labelledby="pp-type-label">
            {RESTAURANT_TYPES.map(type => <button key={type} type="button" role="radio" aria-checked={fields.restaurantType === type} className={`pt-chip pp-type__chip ${fields.restaurantType === type ? 'is-selected' : ''}`} onClick={() => updateField('restaurantType', type)}>{type}</button>)}
          </div>
        </div>

        <div className="pt-field">
          <div className="pp-field-head"><span className="pt-field__label" id="pp-cuisines-label">Cuisines</span><span className="pt-label-sm pt-muted pt-tabular">{fields.cuisines.length}/{MAX_CUISINES} selected</span></div>
          <div className="pt-chips" role="group" aria-labelledby="pp-cuisines-label">
            {CUISINES.map(cuisine => {
              const isSelected = fields.cuisines.includes(cuisine)
              return <button key={cuisine} type="button" aria-pressed={isSelected} className={`pt-chip ${isSelected ? 'is-selected' : ''}`} onClick={() => toggleCuisine(cuisine)} disabled={!isSelected && fields.cuisines.length >= MAX_CUISINES}>{isSelected && <Check size={12} strokeWidth={2} aria-hidden="true" />}{cuisine}</button>
            })}
          </div>
        </div>

        <div className="pt-field" ref={locationRef}>
          <span className="pt-field__label">Location</span>
          {mapCenter
            ? <div className="pp-map">
              <MapContainer key={mapCenter.join(',')} center={mapCenter} zoom={16} className="pp-map__canvas" zoomControl={false} dragging={false} scrollWheelZoom={false} doubleClickZoom={false} touchZoom={false} boxZoom={false} keyboard={false} attributionControl={false}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              </MapContainer>
              <span className="pp-map__pin" aria-hidden="true"><MapPin size={20} strokeWidth={1.5} /></span>
              {profile.address && <span className="pp-map__address pt-label-sm">{profile.address}</span>}
            </div>
            : <div className="pp-map pp-map--empty"><MapPinOff size={24} strokeWidth={1.5} aria-hidden="true" /><span className="pt-label-md">No location pinned yet</span></div>}
          <AddressFields value={addressFields} onChange={setAddressFields} idPrefix="edit-address" />
          <p className="pt-field__hint">{hasNewPin ? 'New pin ready — save to update your location.' : 'Set a new pin only if you want to update your location — leave it to keep your current one.'}</p>
        </div>

        {saveError && <div className="pt-alert" role="alert"><AlertTriangle size={20} strokeWidth={1.5} aria-hidden="true" />{saveError}</div>}

        <div className="pp-actions">
          {savedAt > 0 && !isDirty && <span className="pp-saved pt-label-md" role="status"><Check size={16} strokeWidth={1.75} aria-hidden="true" />Saved</span>}
          <button type="button" className="pt-btn pt-btn--soft pt-btn--lg" onClick={reset} disabled={isSaving || !isDirty}>Cancel</button>
          <button className="pt-btn pt-btn--primary pt-btn--lg" type="submit" disabled={isSaving || !isDirty}>{isSaving ? 'Saving...' : 'Save kitchen profile'}</button>
        </div>
      </form>
    </main>
  </div>
}

export default Profile
