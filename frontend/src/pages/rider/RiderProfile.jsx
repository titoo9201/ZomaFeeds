import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, LogOut, Camera, Star } from 'lucide-react'
import api from '../../config/api'
import '../../styles/rider-shell.css'
import '../../styles/rider-profile.css'
import LoadingState from '../../components/LoadingState'
import { formatRupees } from '../../components/rider/useRiderLocation'

const PERIODS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'past', label: 'Past 30 days' },
]

const fieldsFrom = profile => ({ name: profile?.name || '', email: profile?.email || '', phone: profile?.phone || '', vehicleNumber: profile?.vehicleNumber || '' })
const initialsOf = name => String(name || 'R').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
const trips = count => `${count} trip${count === 1 ? '' : 's'}`

// RD-09 / RD-10 · Stitch rd_08_profile_earnings: header (back · title · logout), period tiles,
// lifetime totals, profile card with rating and the editable rider details.
const RiderProfile = () => {
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [editFields, setEditFields] = useState(fieldsFrom(null))
  const [editPicture, setEditPicture] = useState(null)
  const [editPreview, setEditPreview] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [editError, setEditError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const fileInputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    api.get('/api/rider/me').then(({ data }) => { setProfile(data.rider); setEditFields(fieldsFrom(data.rider)) }).catch(() => setError('Unable to load your profile.')).finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    if (!editPicture) { setEditPreview(''); return }
    const url = URL.createObjectURL(editPicture)
    setEditPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [editPicture])

  const logout = async () => {
    try { setIsLoggingOut(true); await api.get('/api/rider/logout'); navigate('/', { replace: true }) } catch { setError('Unable to log out right now.'); setIsLoggingOut(false) }
  }

  const original = fieldsFrom(profile)
  const isDirty = Boolean(editPicture) || Object.keys(original).some(key => original[key] !== editFields[key])
  const updateField = (field, value) => { setSavedMessage(''); setEditFields(previous => ({ ...previous, [field]: value })) }
  const cancelEditing = () => { setEditFields(fieldsFrom(profile)); setEditPicture(null); setEditError(''); if (fileInputRef.current) fileInputRef.current.value = '' }

  const saveProfile = async event => {
    event.preventDefault()
    try {
      setIsSaving(true)
      setEditError('')
      setSavedMessage('')
      const formData = new FormData()
      Object.entries(editFields).forEach(([key, value]) => formData.append(key, value))
      if (editPicture) formData.append('profilePicture', editPicture)
      const { data } = await api.patch('/api/rider/me', formData)
      setProfile(data.rider)
      setEditFields(fieldsFrom(data.rider))
      setEditPicture(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setSavedMessage('Profile saved.')
    } catch (requestError) {
      setEditError(requestError.response?.data?.message || 'Could not save changes.')
    } finally {
      setIsSaving(false)
    }
  }

  const avatarSrc = editPreview || profile?.profilePicture
  const ratingCount = profile?.ratingCount || 0

  return <div className="rp-page">
    <header className="rp-header">
      <div className="rp-header__inner">
        <div className="rp-header__lead">
          <Link to="/rider/dashboard" className="rx-back" aria-label="Back to Duty"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></Link>
          <h1 className="rp-header__title"><span className="rd-only-mobile">Rider profile</span><span className="rd-only-desktop">Rider profile &amp; earnings</span></h1>
        </div>
        <button type="button" className="rp-logout" onClick={logout} disabled={isLoggingOut} aria-label={isLoggingOut ? 'Logging out' : 'Log out'}>
          <LogOut size={20} strokeWidth={1.5} aria-hidden="true" /><span className="rd-only-desktop">{isLoggingOut ? 'Logging out...' : 'Logout'}</span>
        </button>
      </div>
    </header>

    {isLoading ? <LoadingState label="Loading your profile..." /> : <main className="rp-main">
      {error && <p className="rx-alert rx-alert--page rp-error" role="alert">{error}</p>}

      <div className="rp-col rp-col--stats">
        <section className="rp-periods" aria-label="Earnings breakdown">
          {PERIODS.map(period => {
            const stats = profile?.stats?.[period.key]
            return <article key={period.key} className="rp-period">
              <span className="rp-period__label">{period.label}</span>
              <strong className="rp-period__value">{formatRupees(stats?.earnings)}</strong>
              <span className="rp-period__sub">{trips(stats?.deliveries ?? 0)}</span>
            </article>
          })}
        </section>

        <section className="rp-lifetime" aria-label="Lifetime totals">
          <div className="rp-lifetime__money">
            <span className="rp-lifetime__label">Lifetime totals</span>
            <strong>{formatRupees(profile?.totalRevenue)}</strong>
          </div>
          <div className="rp-lifetime__count">
            <strong>{Number(profile?.deliveriesCompleted || 0).toLocaleString('en-IN')}</strong>
            <span>deliveries</span>
          </div>
        </section>
      </div>

      <form className="rp-card" onSubmit={saveProfile} aria-label="Rider details">
        <div className="rp-identity">
          <button type="button" className="rp-avatar" onClick={() => fileInputRef.current?.click()} aria-label="Change profile picture">
            {avatarSrc ? <img src={avatarSrc} alt="" /> : <span className="rp-avatar__initials" aria-hidden="true">{initialsOf(profile?.name)}</span>}
            <span className="rp-avatar__badge" aria-hidden="true"><Camera size={14} strokeWidth={1.5} /></span>
          </button>
          <input ref={fileInputRef} id="riderPicture" className="rp-file" type="file" accept="image/*" onChange={event => { setSavedMessage(''); setEditPicture(event.target.files?.[0] || null) }} />
          <div className="rp-identity__text">
            <span className="rp-identity__name">{profile?.name || 'Your profile'}</span>
            {ratingCount > 0
              ? <span className="rp-rating"><span className="tabular">{Number(profile.averageRating).toFixed(1)}</span><Star size={12} strokeWidth={1.5} fill="currentColor" aria-hidden="true" />Rider Rating · {ratingCount} rating{ratingCount === 1 ? '' : 's'}</span>
              : <span className="rp-rating rp-rating--empty">No ratings yet</span>}
          </div>
        </div>

        <input className="rp-input" type="text" value={editFields.name} onChange={event => updateField('name', event.target.value)} aria-label="Rider name" placeholder="Full name" autoComplete="name" required />
        <input className="rp-input" type="email" value={editFields.email} onChange={event => updateField('email', event.target.value)} aria-label="Email" placeholder="Email" autoComplete="email" required />
        <input className="rp-input tabular" type="tel" value={editFields.phone} onChange={event => updateField('phone', event.target.value)} aria-label="Phone number" placeholder="Phone number" autoComplete="tel" required />
        <input className="rp-input rp-input--upper tabular" type="text" value={editFields.vehicleNumber} onChange={event => updateField('vehicleNumber', event.target.value)} aria-label="Vehicle number" placeholder="Vehicle number" required />

        {editPicture && <p className="rp-note">New picture selected — save to apply it.</p>}
        {editError && <p className="rx-alert" role="alert">{editError}</p>}
        {savedMessage && !isDirty && <p className="rp-note rp-note--success" role="status">{savedMessage}</p>}

        <button className="rp-save" type="submit" disabled={isSaving}>{isSaving ? 'Saving...' : 'Save rider profile'}</button>
        {isDirty && <button type="button" className="rp-cancel" onClick={cancelEditing} disabled={isSaving}>Cancel</button>}
      </form>
    </main>}
  </div>
}

export default RiderProfile
