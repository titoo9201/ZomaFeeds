import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Star, Check, Bike } from 'lucide-react'
import api from '../config/api'
import '../styles/rating.css'

const shortOrderId = id => String(id || '').slice(-6).toUpperCase()
const firstName = name => (name || '').trim().split(/\s+/)[0] || ''

const StarRow = ({ value, onChange, disabled, size = 'md', label }) => <div className={`rt-stars rt-stars--${size}`} role="radiogroup" aria-label={label}>
  {[1, 2, 3, 4, 5].map(star => <button key={star} type="button" role="radio" aria-checked={star === value} className={`rt-star ${star <= value ? 'is-filled' : ''}`} onClick={() => onChange(star)} disabled={disabled} aria-label={`${star} star${star > 1 ? 's' : ''}`}>
    <Star strokeWidth={1.5} fill={star <= value ? 'currentColor' : 'none'} aria-hidden="true" />
  </button>)}
</div>

// Post-delivery rating (Stitch c_17_rating_review_sheet_*): a bottom sheet over the dimmed
// tracking page on mobile, a full two-card page on desktop. Food stars are required; the
// restaurant and rider stars + notes are optional. Dish reviews go to POST /api/reviews, the
// restaurant/rider ratings and notes to PATCH /api/orders/:id/rate.
const OrderConfirmModal = ({ order, onDone, onRated }) => {
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')
  const [foodPartnerRating, setFoodPartnerRating] = useState(0)
  const [foodPartnerReviewText, setFoodPartnerReviewText] = useState('')
  const [riderRating, setRiderRating] = useState(0)
  const [riderReviewText, setRiderReviewText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const navigate = useNavigate()

  const restaurantName = order.items?.[0]?.food?.foodPartner?.name || 'The restaurant'
  const rider = order.rider && typeof order.rider === 'object' ? order.rider : null
  const riderFirst = firstName(rider?.name)
  const orderCode = shortOrderId(order._id)
  const subtitle = [restaurantName, rider?.name].filter(Boolean).join(' · ')

  const submitReview = async event => {
    event.preventDefault()
    if (!rating) return
    const ratingPatch = {
      ...(foodPartnerRating ? { foodPartnerRating } : {}),
      ...(riderRating ? { riderRating } : {}),
      ...(foodPartnerReviewText.trim() ? { foodPartnerReviewText: foodPartnerReviewText.trim() } : {}),
      ...(rider && riderReviewText.trim() ? { riderReviewText: riderReviewText.trim() } : {})
    }
    try {
      setIsSubmitting(true)
      setError('')
      await Promise.all([
        ...(order.items || []).filter(item => item.food?._id).map(item => api.post('/api/reviews', { food: item.food._id, rating, text })),
        Object.keys(ratingPatch).length ? api.patch(`/api/orders/${order._id}/rate`, ratingPatch) : Promise.resolve()
      ])
      setSubmitted(true)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not save your review.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const finish = () => {
    onRated?.({ foodPartnerRating: foodPartnerRating || undefined, riderRating: riderRating || undefined, rated: true })
    onDone()
  }

  const riderAvatar = rider && (rider.profilePicture
    ? <img className="rt-avatar" src={rider.profilePicture} alt="" />
    : <span className="rt-avatar rt-avatar--icon" aria-hidden="true"><Bike size={18} strokeWidth={1.5} /></span>)

  const foodCard = <div className="rt-food">
    <div className="rt-food__head">
      <h2>Food quality</h2>
      <span className="rt-required">Required</span>
    </div>
    <StarRow value={rating} onChange={setRating} disabled={isSubmitting} size="lg" label="Food rating" />
    <textarea className="rt-textarea" rows={2} value={text} onChange={event => setText(event.target.value)} placeholder="Tell us about the taste, spice, or portion..." aria-label="Food review (optional — the restaurant will see this)" maxLength={500} disabled={isSubmitting} />
  </div>

  const restaurantBlock = <div className="rt-block rt-block--restaurant">
    <div className="rt-block__row">
      <h2><span className="rt-only-mobile">Restaurant packaging</span><span className="rt-only-desktop">Restaurant packaging &amp; prep</span></h2>
      <StarRow value={foodPartnerRating} onChange={setFoodPartnerRating} disabled={isSubmitting} label={`Rate ${restaurantName}`} />
    </div>
    <input className="rt-input" type="text" value={foodPartnerReviewText} onChange={event => setFoodPartnerReviewText(event.target.value)} placeholder={`Optional note for ${restaurantName}...`} aria-label="Restaurant review" maxLength={500} disabled={isSubmitting} />
  </div>

  const riderBlock = rider && <div className="rt-block rt-block--rider">
    <div className="rt-block__row">
      <div className="rt-rider">
        {riderAvatar}
        <div className="rt-rider__text">
          <h2>Delivery by {riderFirst || 'your rider'}<span className="rt-only-desktop">{rider.name && rider.name !== riderFirst ? rider.name.slice(riderFirst.length) : ''}</span></h2>
          <span className="rt-rider__meta">Delivered{order.distanceKm != null ? ` · ${Number(order.distanceKm).toFixed(1)} km` : ''}</span>
        </div>
      </div>
      <StarRow value={riderRating} onChange={setRiderRating} disabled={isSubmitting} label="Rate your delivery partner" />
    </div>
    <input className="rt-input" type="text" value={riderReviewText} onChange={event => setRiderReviewText(event.target.value)} placeholder={`Optional compliment for ${riderFirst || 'your rider'}...`} aria-label="Rider review" maxLength={500} disabled={isSubmitting} />
  </div>

  const submitButton = <button type="submit" className="rt-submit" disabled={!rating || isSubmitting}>{isSubmitting ? 'Saving...' : 'Submit review'}</button>

  return <div className="rt-root" role="dialog" aria-modal="true" aria-labelledby="rt-title">
    <div className="rt-scrim" aria-hidden="true" onClick={submitted ? finish : onDone} />

    <div className="rt-topbar">
      <div className="rt-topbar__inner">
        <button type="button" className="rt-back" onClick={submitted ? finish : onDone} aria-label="Back to order"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
        <span className="rt-topbar__title rt-only-mobile">Delivered · Order #{orderCode}</span>
        <h1 className="rt-topbar__title rt-only-desktop">Rate your order · #{orderCode}</h1>
        <span className="rt-topbar__end">
          <span className="rt-only-desktop rt-topbar__meta">{restaurantName}</span>
          {!submitted && <button type="button" className="rt-skip rt-only-desktop" onClick={onDone} disabled={isSubmitting}>Skip</button>}
          <span className="rt-only-mobile rt-topbar__spacer" />
        </span>
      </div>
    </div>

    <section className="rt-sheet" aria-label="Rate your order">
      <span className="rt-sheet__handle" aria-hidden="true" />

      {!submitted && <form className="rt-form" onSubmit={submitReview}>
        <header className="rt-form__head">
          <div>
            <h1 id="rt-title">How was your meal?</h1>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="rt-skip" onClick={onDone} disabled={isSubmitting}>Skip</button>
        </header>

        <div className="rt-grid">
          <div className="rt-col rt-col--left">
            {foodCard}
            {restaurantBlock}
          </div>
          <div className="rt-col rt-col--right">
            {riderBlock}
            {error && <p className="error-text" role="alert">{error}</p>}
            {submitButton}
          </div>
        </div>
      </form>}

      {submitted && <div className="rt-thanks" role="status">
        <span className="rt-thanks__icon" aria-hidden="true"><Check size={28} strokeWidth={2} /></span>
        <div className="rt-thanks__copy">
          <h2 id="rt-title">Thanks for your feedback</h2>
          <p>Your rating helps {restaurantName}{rider?.name ? ` and ${riderFirst}` : ''} serve better.</p>
        </div>
        <button type="button" className="rt-submit" onClick={() => { finish(); navigate('/home') }}>Back to Home</button>
        <button type="button" className="rt-skip" onClick={finish}>View order</button>
      </div>}
    </section>
  </div>
}

export default OrderConfirmModal
