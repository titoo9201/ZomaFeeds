import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, X, ImageOff } from 'lucide-react'
import api from '../../config/api'
import '../../styles/restaurant.css'
import { addToCart } from '../../config/cart'

// This page is just the entry point from an "Order now" / "ADD" tap while browsing — it adds the
// tapped dish to the cart (warning first if that would replace a different restaurant's cart) and
// hands off straight to /cart, which is the real multi-item checkout screen.
const OrderPage = () => {
  const { foodId } = useParams()
  const navigate = useNavigate()
  const [food, setFood] = useState(null)
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState(null)
  const keepButtonRef = useRef(null)

  const cartItemOf = item => ({
    foodId: item._id,
    name: item.name,
    price: item.price ?? 1,
    quantity: 1,
    foodPartnerId: item.foodPartner?._id,
    foodPartnerName: item.foodPartner?.name || 'Restaurant'
  })

  const tryAdd = (item, force = false) => {
    const result = addToCart(cartItemOf(item), { force })
    if (result.needsConfirmation) { setConflict({ food: item, previousRestaurantName: result.previousRestaurantName }); return }
    navigate('/cart', { replace: true })
  }

  const goBack = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate(food?.foodPartner?._id ? `/food-partner/${food.foodPartner._id}` : '/home', { replace: true })
  }

  useEffect(() => {
    let cancelled = false
    api.get('/api/food').then(({ data }) => {
      if (cancelled) return
      const item = data.foodItems.find(entry => entry._id === foodId)
      if (!item) { setMessage('Food not found.'); return }
      setFood(item)
      if (item.foodPartner?.isOpen === false) { setMessage('This restaurant is currently closed.'); return }
      if (item.isAvailable === false) { setMessage('This item is currently unavailable.'); return }
      tryAdd(item)
    }).catch(() => { if (!cancelled) setMessage('Unable to load this food.') })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foodId])

  useEffect(() => {
    if (!conflict) return undefined
    keepButtonRef.current?.focus()
    const onKey = event => { if (event.key === 'Escape') goBack() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conflict])

  const partnerId = food?.foodPartner?._id
  const newRestaurantName = conflict?.food.foodPartner?.name || 'this restaurant'

  return <main className="rst-order">
    <header className="rst-header">
      <button type="button" className="rst-icon-btn" onClick={goBack} aria-label="Go back"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
      <span className="rst-header__title">Add to cart</span>
      <button type="button" className="rst-icon-btn" onClick={() => navigate('/home')} aria-label="Close"><X size={20} strokeWidth={1.5} aria-hidden="true" /></button>
    </header>

    {food && <div className="rst-order__food">
      {food.video
        ? food.mediaType === 'image'
          ? <img className="rst-card__thumb" src={food.video} alt="" />
          : <video className="rst-card__thumb" src={`${food.video}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" />
        : <span className="rst-card__thumb rst-media-empty" aria-hidden="true"><ImageOff size={20} strokeWidth={1.5} /></span>}
      <div className="rst-order__food-text">
        <span className="rst-order__food-name">{food.name}</span>
        <span className="rst-order__food-meta">{food.foodPartner?.name ? `${food.foodPartner.name} · ` : ''}₹{Number(food.price ?? 1).toLocaleString('en-IN')}</span>
      </div>
    </div>}

    {message
      ? <div className="rst-order__message" role="alert">
        <div className="rst-order__message-text"><strong>{message}</strong><span>{!partnerId ? 'Find something else on your feed.' : food?.foodPartner?.isOpen === false ? 'See when it opens and get notified.' : 'Browse the rest of the menu instead.'}</span></div>
        <Link className="rst-btn rst-btn--primary rst-btn--sm" to={partnerId ? `/food-partner/${partnerId}` : '/home'} replace>{partnerId ? 'View menu' : 'Back to home'}</Link>
      </div>
      : !conflict && <p className="rst-order__status" role="status" aria-live="polite"><span className="rst-spinner" aria-hidden="true" />Adding to cart...</p>}

    {conflict && <div className="rst-dialog-backdrop" onClick={event => { if (event.target === event.currentTarget) goBack() }}>
      <div className="rst-dialog" role="alertdialog" aria-modal="true" aria-labelledby="rst-replace-title" aria-describedby="rst-replace-text">
        <h2 id="rst-replace-title" className="rst-dialog__title">Start a new cart?</h2>
        <p id="rst-replace-text" className="rst-dialog__text">Your cart has items from <strong>{conflict.previousRestaurantName || 'another restaurant'}</strong>. Discard them and add from <strong>{newRestaurantName}</strong>? You can only order from one restaurant at a time.</p>
        <div className="rst-dialog__actions">
          <button ref={keepButtonRef} type="button" className="rst-btn rst-btn--soft" onClick={goBack}>Keep current</button>
          <button type="button" className="rst-btn rst-btn--primary" onClick={() => tryAdd(conflict.food, true)}>Replace cart</button>
        </div>
      </div>
    </div>}
  </main>
}

export default OrderPage
