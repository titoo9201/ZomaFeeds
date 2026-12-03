import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import api from '../config/api'
import { formatShortDate, getInitials } from './reelTime'
import '../styles/reviews.css'

const Stars = ({ value }) => {
  const rounded = Math.round(Number(value) || 0)
  return <span className="rv-stars" role="img" aria-label={`${rounded} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(star => <span key={star} aria-hidden="true">{star <= rounded ? '★' : '☆'}</span>)}
  </span>
}

// G-14 — read-only list of a dish's reviews (star rating + optional written text), newest first,
// with loading / error (tap to retry) / empty states. Shown to customers next to a reel's
// comments and to the restaurant on its dashboard.
const ReviewList = ({ foodId }) => {
  const [reviews, setReviews] = useState([])
  const [average, setAverage] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError('')
    api.get(`/api/reviews/${foodId}`)
      .then(({ data }) => { if (!cancelled) { setReviews(data.reviews || []); setAverage(Number(data.average) || 0) } })
      .catch(requestError => { if (!cancelled) setError(requestError.response?.data?.message || 'Could not load reviews.') })
      .finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [foodId, reloadKey])

  if (isLoading) return <div className="rv-state rv-state--loading" role="status"><LoaderCircle size={16} strokeWidth={1.5} className="rv-spin" aria-hidden="true" /><span>Loading reviews...</span></div>
  if (error) return <button type="button" className="rv-state rv-state--error" role="alert" onClick={() => setReloadKey(key => key + 1)}>{error} Tap to retry.</button>
  if (reviews.length === 0) return <div className="rv-state rv-state--empty"><p>No reviews yet. Reviews appear here once customers rate this dish after delivery.</p></div>

  return <div className="rv-list">
    <div className="rv-summary">
      <div className="rv-summary__score">
        <strong>★ {average.toFixed(1)}</strong>
        <span>{reviews.length} review{reviews.length === 1 ? '' : 's'}</span>
      </div>
      <span className="rv-summary__sort">Newest first</span>
    </div>
    <div className="rv-items">
      {reviews.map(review => <article className="rv-item" key={review._id}>
        <div className="rv-item__head">
          <div className="rv-item__who">
            {review.user?.profilePicture
              ? <img className="rv-avatar" src={review.user.profilePicture} alt="" />
              : <span className="rv-avatar rv-avatar--initials" aria-hidden="true">{getInitials(review.user?.fullName || 'Customer')}</span>}
            <span className="rv-item__name">{review.user?.fullName || 'Customer'}</span>
          </div>
          <time className="rv-item__date" dateTime={review.updatedAt || review.createdAt}>{formatShortDate(review.updatedAt || review.createdAt)}</time>
        </div>
        <Stars value={review.rating} />
        {review.text ? <p className="rv-item__text">{review.text}</p> : <p className="rv-item__text rv-item__text--none">No written review</p>}
      </article>)}
    </div>
  </div>
}

export default ReviewList
