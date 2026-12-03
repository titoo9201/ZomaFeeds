import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Trash2, AlertTriangle, Power } from 'lucide-react'
import api from '../../config/api'
import '../../styles/partner.css'
import '../../styles/dashboard.css'
import '../../styles/create-food.css'
import '../../styles/manage-food.css'
import LoadingState from '../../components/LoadingState'
import { PartnerSubHeader } from '../../components/PartnerBottomNav'
import SongPicker from '../../components/SongPicker'
import CategoryChips from '../../components/partner/CategoryChips'

// R-07 — manage a dish (Stitch r_07): availability card · edit details · danger zone.
const ManageFood = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const [food, setFood] = useState(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState(1)
  const [category, setCategory] = useState('')
  const [isAvailable, setIsAvailable] = useState(true)
  const [song, setSong] = useState(null)
  const [videoDuration, setVideoDuration] = useState(null)
  const videoRef = useRef(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    api.get('/api/food-partner/me').then(({ data }) => {
      const item = (data.foodPartner.foodItems || []).find(video => video._id === id)
      if (!item) { setMessage('Item not found.'); return }
      setFood(item)
      setName(item.name)
      setDescription(item.description || '')
      setPrice(item.price ?? 1)
      setCategory(item.category)
      setIsAvailable(item.isAvailable !== false)
      setSong(item.song || null)
    }).catch(() => setMessage('Unable to load this item.')).finally(() => setIsLoading(false))
  }, [id])

  const save = async event => {
    event.preventDefault()
    try {
      setIsSaving(true)
      setMessage('')
      const body = { name, description, price, category, isAvailable, removeSong: !song }
      if (song) body.song = song
      await api.patch(`/api/food/${id}`, body)
      navigate('/dashboard')
    } catch (requestError) {
      setMessage(requestError.response?.data?.message || 'Could not save changes.')
    } finally {
      setIsSaving(false)
    }
  }

  const remove = async () => {
    try {
      setIsDeleting(true)
      await api.delete(`/api/food/${id}`)
      navigate('/dashboard')
    } catch (requestError) {
      setMessage(requestError.response?.data?.message || 'Could not delete this item.')
      setIsDeleting(false)
      setIsConfirmingDelete(false)
    }
  }

  const availabilityChanged = food && isAvailable !== (food.isAvailable !== false)

  return <div className="pc-page">
    <PartnerSubHeader title="Manage dish" />
    <main className="pmf-layout">
      {isLoading ? <LoadingState label="Loading item..." /> : !food ? <div className="pt-alert" role="alert"><AlertTriangle size={20} strokeWidth={1.5} aria-hidden="true" />{message}</div> : <>
        <section className={`pt-card pmf-availability ${isAvailable ? 'is-on' : 'is-off'}`} aria-label="Availability">
          <div className="pmf-availability__info">
            {food.mediaType === 'image'
              ? <img className="pmf-thumb" src={food.video} alt="" />
              : <video ref={videoRef} className="pmf-thumb" src={food.video} muted playsInline preload="metadata" onLoadedMetadata={() => setVideoDuration(videoRef.current?.duration || null)} />}
            <div className="pmf-availability__text">
              <h2 className="pt-title-lg">{food.name}</h2>
              <span className="pt-label-md pmf-availability__status">{isAvailable ? 'Currently available on menu' : 'Currently not available'}</span>
              <span className="pt-label-sm pt-muted">{availabilityChanged ? 'Save changes to apply' : isAvailable ? 'Customers can order this item' : 'Hidden from ordering until you turn it back on'}</span>
            </div>
          </div>
          <div className="pd-switch pmf-switch">
            <Power size={16} strokeWidth={1.5} aria-hidden="true" />
            <span className="pt-label-md">{isAvailable ? 'Available' : 'Unavailable'}</span>
            <button type="button" className={`open-switch ${isAvailable ? 'is-on' : ''}`} onClick={() => setIsAvailable(current => !current)} role="switch" aria-checked={isAvailable} aria-label="Toggle item availability" />
          </div>
        </section>

        <form className="pt-card pc-card" onSubmit={save} aria-label="Edit details">
          <h2 className="pt-title-md">Edit details</h2>
          <div className="pc-row">
            <input id="foodName" className="pt-input" type="text" value={name} onChange={event => setName(event.target.value)} placeholder="Dish name" aria-label="Dish name" required />
            <label className="pc-price">
              <span aria-hidden="true">₹</span>
              <input id="foodPrice" className="pt-input pt-tabular" type="number" min="0" step="1" value={price} onChange={event => setPrice(event.target.value)} aria-label="Price in rupees" required />
            </label>
          </div>
          <textarea id="foodDesc" className="pt-input" rows={3} value={description} onChange={event => setDescription(event.target.value)} placeholder="Describe the flavour, portion, and sides..." aria-label="Description" />
          <CategoryChips value={category} onChange={setCategory} idPrefix="manage-category" />
          <div className="pt-field">
            <div className="pc-card__head">
              <span className="pt-field__label">Song</span>
              {song ? <span className="pt-pill pt-pill--success">Selected · {song.clipDuration || 30}s clip</span> : <span className="pt-label-sm pt-muted">Optional</span>}
            </div>
            <SongPicker selectedSong={song} onSelect={setSong} onRemove={() => setSong(null)} videoDuration={food.mediaType === 'image' ? undefined : videoDuration} mediaUrl={food.video} mediaType={food.mediaType === 'image' ? 'image' : 'video'} />
          </div>
          {message && <div className="pt-alert" role="alert"><AlertTriangle size={20} strokeWidth={1.5} aria-hidden="true" />{message}</div>}
          <div className="pmf-actions">
            <button className="pt-btn pt-btn--primary pt-btn--lg" type="submit" disabled={isSaving || !name.trim() || !category}>{isSaving ? 'Saving...' : 'Save changes'}</button>
          </div>
        </form>

        <section className="pt-card pmf-danger" aria-label="Danger zone">
          <div className="pmf-danger__copy">
            <h2 className="pt-title-md">Delete danger zone</h2>
            <p>{isConfirmingDelete ? 'Delete this dish permanently? Its reel, likes and saves are removed and this cannot be undone.' : 'Removing this item deletes it permanently, along with its likes and saves.'}</p>
          </div>
          {isConfirmingDelete
            ? <div className="pmf-danger__actions">
              <button type="button" className="pt-btn pt-btn--soft" onClick={() => setIsConfirmingDelete(false)} disabled={isDeleting}>Cancel</button>
              <button type="button" className="pt-btn pt-btn--danger" onClick={remove} disabled={isDeleting}><Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />{isDeleting ? 'Deleting...' : 'Yes, delete'}</button>
            </div>
            : <button type="button" className="pt-btn pt-btn--danger pmf-danger__btn" onClick={() => setIsConfirmingDelete(true)}>Delete item</button>}
        </section>
      </>}
    </main>
  </div>
}

export default ManageFood
