import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, Flame, Phone, AlertCircle, CircleCheck, Bike } from 'lucide-react'
import api from '../../config/api'
import { useOrderRoom, useRefreshOnReturn, useSocketEvent } from '../../config/live'
import '../../styles/tracking.css'
import LoadingState from '../../components/LoadingState'
import OrderConfirmModal from '../../components/OrderConfirmModal'
import RiderTrackingMap from '../../components/RiderTrackingMap'
import OrderRouteMap from '../../components/OrderRouteMap'
import { setActiveOrderId, clearActiveOrderId } from '../../config/cart'

const STEPS = ['Placed', 'Accepted', 'Cooking', 'On way', 'Delivered']
const RATING_SKIPPED_KEY = 'zomafeeds-rating-skipped'

const shortOrderId = id => String(id || '').slice(-6).toUpperCase()
const initialsOf = name => (name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?'
const formatRupees = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const PAYMENT_LABEL = { upi: 'UPI', card: 'Card', cod: 'Cash on delivery' }

const readSkipped = () => { try { return JSON.parse(window.localStorage.getItem(RATING_SKIPPED_KEY) || '[]') } catch { return [] } }
const rememberSkipped = id => { try { window.localStorage.setItem(RATING_SKIPPED_KEY, JSON.stringify([...new Set([...readSkipped(), id])].slice(-50))) } catch (err) { void err } }

// Socket payloads aren't decorated like GET /api/orders/:id — keep the extra fields we already have.
const mergeOrder = (previous, next) => {
  if (!previous || !next) return next
  const merged = { ...next }
  if (next.status === 'pending' && !next.autoCancelAt && previous.autoCancelAt) merged.autoCancelAt = previous.autoCancelAt
  if (next.rider && previous.rider && String(next.rider._id || next.rider) === String(previous.rider._id) && next.rider.averageRating === undefined) {
    merged.rider = { ...previous.rider, ...(typeof next.rider === 'object' ? next.rider : {}), averageRating: previous.rider.averageRating, ratingCount: previous.rider.ratingCount }
  }
  return merged
}

const useCountdown = target => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!target) return
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [target])
  if (!target) return null
  const remaining = Math.max(0, Math.floor((new Date(target).getTime() - now) / 1000))
  return `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`
}

const DESKTOP_QUERY = '(min-width: 960px)'
const useIsDesktop = () => {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches)
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY)
    const onChange = () => setIsDesktop(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return isDesktop
}

const Avatar = ({ src, name, className = '' }) => src
  ? <img className={`tk-avatar ${className}`} src={src} alt="" />
  : <span className={`tk-avatar tk-avatar--initials ${className}`} aria-hidden="true">{initialsOf(name)}</span>

const PaymentPage = () => {
  const { orderId } = useParams()
  const [order, setOrder] = useState(null)
  const [message, setMessage] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [ratingOpen, setRatingOpen] = useState(false)
  const [riderEta, setRiderEta] = useState(null)
  const navigate = useNavigate()
  const isDesktop = useIsDesktop()

  const refreshOrder = useCallback(() => api.get(`/api/orders/${orderId}`).then(({ data }) => setOrder(data.order)).catch(() => {}), [orderId])
  useEffect(() => { api.get(`/api/orders/${orderId}`).then(({ data }) => setOrder(data.order)).catch(() => setMessage('Order not found.')).finally(() => setIsLoading(false)) }, [orderId])

  const isAwaitingRestaurant = Boolean(order?.paymentMethod) && order?.status === 'pending'
  const isInProgress = Boolean(order) && !['delivered', 'cancelled'].includes(order.status)

  // Live: the order's own room pushes every change (accept, cooking, rider steps, auto-cancel,
  // delivered). Polling stays as a safety net — fast while waiting for the restaurant, slower after.
  useOrderRoom(order?._id)
  const applyLive = updatedOrder => { if (String(updatedOrder?._id) === String(orderId)) setOrder(previous => mergeOrder(previous, updatedOrder)) }
  useSocketEvent('order:updated', applyLive)
  useSocketEvent('order:delivered', applyLive)
  useSocketEvent('order:changed', change => { if (change?.orderId === String(orderId)) refreshOrder() })
  useRefreshOnReturn(refreshOrder)

  useEffect(() => {
    if (!isInProgress) return undefined
    const interval = window.setInterval(refreshOrder, isAwaitingRestaurant ? 3000 : 5000)
    return () => window.clearInterval(interval)
  }, [isInProgress, isAwaitingRestaurant, refreshOrder])

  const isRejected = order?.status === 'cancelled'
  const isDelivered = order?.status === 'delivered'
  const isActive = Boolean(order) && !isRejected && !isDelivered
  const hasRiderAssigned = Boolean(order?.rider) && ['assigned', 'picked_up', 'out_for_delivery'].includes(order?.riderStatus)
  const isOnTheWay = isActive && (['picked_up', 'out_for_delivery'].includes(order?.riderStatus) || order?.status === 'out_for_delivery')
  const isUnrated = isDelivered && !order?.foodPartnerRating && !order?.riderRating

  useEffect(() => {
    if (!order) return
    if (isDelivered || isRejected) clearActiveOrderId()
    else setActiveOrderId(order._id)
  }, [order, isDelivered, isRejected])

  // A freshly delivered, unrated order opens the rating sheet once (Skip remembers the choice).
  useEffect(() => {
    if (isUnrated && order?._id && !readSkipped().includes(order._id)) setRatingOpen(true)
  }, [isUnrated, order?._id])

  const handleEta = useCallback(minutes => setRiderEta(minutes), [])
  const countdown = useCountdown(isAwaitingRestaurant ? order?.autoCancelAt : null)

  const restaurant = order?.items?.[0]?.food?.foodPartner
  const restaurantName = restaurant?.name || 'the restaurant'
  const itemsSummary = (order?.items || []).filter(item => item.food?.name).map(item => `${item.quantity}× ${item.food.name}`).join(' · ')
  const orderCode = shortOrderId(order?._id)
  const kitchenEta = order?.etaMinMinutes && order?.etaMaxMinutes ? `${order.etaMinMinutes}–${order.etaMaxMinutes} mins` : null

  const currentStep = isDelivered ? 5 : isOnTheWay ? 4 : isAwaitingRestaurant || order?.status === 'pending' ? 1 : 3

  const statusLabel = isDelivered ? 'Delivered'
    : isAwaitingRestaurant ? 'Order placed'
      : order?.riderStatus === 'out_for_delivery' || order?.status === 'out_for_delivery' ? 'Out for delivery'
        : order?.riderStatus === 'picked_up' ? 'Picked up — starting delivery'
          : order?.riderStatus === 'assigned' ? 'Delivery partner assigned'
            : 'Preparing your order'

  const etaPillText = riderEta != null
    ? (order?.riderStatus === 'assigned' ? `At the restaurant in ${riderEta} min${riderEta === 1 ? '' : 's'}` : `Arriving in ${riderEta} min${riderEta === 1 ? '' : 's'}`)
    : null

  // Desktop status-card headline (Stitch: "Arriving in 14 mins" / "Preparing your order · 18 mins").
  const statusHeadline = isDelivered ? 'Delivered'
    : isAwaitingRestaurant ? `Waiting for ${restaurantName}...`
      : hasRiderAssigned ? (etaPillText || statusLabel)
        : kitchenEta ? `Preparing your order · ${kitchenEta}` : statusLabel

  const waitingNote = order?.paymentMethod === 'cod' ? `You'll pay ${formatRupees(order?.total)} in cash once this is accepted.` : 'Your payment is complete — this screen updates automatically.'

  const closeRating = () => { if (order?._id) rememberSkipped(order._id); setRatingOpen(false) }
  const onRated = ratings => setOrder(previous => ({ ...previous, ...ratings }))

  const goBack = () => { if (window.history.length > 1) navigate(-1); else navigate('/home') }

  const header = <header className="tk-header">
    <div className="tk-header__inner">
      <button type="button" className="tk-icon-btn" onClick={goBack} aria-label="Go back"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
      <div className="tk-header__title">
        <h1>{order ? `Order #${orderCode}` : 'Track order'}</h1>
        {restaurant?.name && <span>{restaurant.name}</span>}
      </div>
      {isUnrated && !ratingOpen
        ? <button type="button" className="tk-rate-pill" onClick={() => setRatingOpen(true)}><span className="tk-only-mobile">Rate</span><span className="tk-only-desktop">Rate order</span></button>
        : <span className="tk-header__spacer" aria-hidden="true" />}
    </div>
  </header>

  if (isLoading) return <div className="tk-page">{header}<LoadingState label="Loading order..." /></div>
  if (!order) return <div className="tk-page">{header}<p className="error-text tk-error" role="alert">{message || 'Order not found.'}</p></div>

  const progressCard = !isRejected && <section className="tk-card tk-progress" aria-label="Order progress">
    <div className="tk-progress__head">
      <h2 className="tk-progress__title tk-only-mobile">{statusLabel}</h2>
      <h2 className="tk-progress__title tk-progress__title--lg tk-only-desktop">{statusHeadline}</h2>
      <span className="tk-progress__step">Step {currentStep} of 5</span>
    </div>
    <ol className="tk-steps">
      {STEPS.map((step, index) => {
        const stepNumber = index + 1
        const state = isDelivered || stepNumber < currentStep ? 'done' : stepNumber === currentStep ? 'current' : 'todo'
        return <li key={step} className={`tk-step is-${state}`} aria-current={state === 'current' ? 'step' : undefined}><span className="tk-step__bar" /><span className="tk-step__label">{step}</span></li>
      })}
    </ol>
  </section>

  const riderCard = (hasRiderAssigned || isDelivered) && order.rider && typeof order.rider === 'object' && <section className="tk-card tk-row-card" aria-label="Your delivery partner">
    <div className="tk-row-card__who">
      {order.rider.profilePicture ? <img className="tk-avatar tk-avatar--lg" src={order.rider.profilePicture} alt="" /> : <span className="tk-avatar tk-avatar--lg tk-avatar--icon" aria-hidden="true"><Bike size={22} strokeWidth={1.5} /></span>}
      <div className="tk-row-card__text">
        <strong className="tk-title-md">{order.rider.name || 'Delivery partner'}</strong>
        <span className="tk-label-sm">{[order.rider.vehicleNumber, order.rider.ratingCount > 0 ? `${Number(order.rider.averageRating).toFixed(1)} ★` : null].filter(Boolean).join(' · ')}</span>
      </div>
    </div>
    {hasRiderAssigned && order.rider.phone && <a className="tk-call" href={`tel:${order.rider.phone}`} aria-label="Call delivery partner"><Phone size={20} strokeWidth={1.5} aria-hidden="true" /><span className="tk-only-desktop">Call</span></a>}
  </section>

  const restaurantMeta = [restaurant?.address, order.distanceKm != null ? `${Number(order.distanceKm).toFixed(1)} km` : null].filter(Boolean).join(' · ')
  const restaurantCard = restaurant && <section className="tk-card tk-row-card" aria-label="Restaurant">
    <div className="tk-row-card__who">
      <Avatar src={restaurant.profilePicture} name={restaurant.name} />
      <div className="tk-row-card__text">
        <strong className="tk-label-lg">{restaurant.name}</strong>
        {restaurantMeta && <span className="tk-label-sm">{restaurantMeta}</span>}
      </div>
    </div>
    <div className="tk-row-card__actions">
      {restaurant.phone && <a className="tk-pill-btn tk-pill-btn--icon" href={`tel:${restaurant.phone}`} aria-label="Call restaurant"><Phone size={16} strokeWidth={1.5} aria-hidden="true" /></a>}
      {restaurant._id && <Link className="tk-pill-btn" to={`/food-partner/${restaurant._id}`}>Store</Link>}
    </div>
  </section>

  const detailsCard = <section className="tk-card tk-details" aria-label="Order details">
    <div className="tk-details__head"><h2 className="tk-label-lg">Order details</h2><span className="tk-label-lg tk-num">{formatRupees(order.total)}</span></div>
    {itemsSummary && <p className="tk-details__items">{itemsSummary}</p>}
    <dl className="tk-details__rows">
      <div><dt>Delivery address</dt><dd>{order.address}</dd></div>
      <div><dt>Payment</dt><dd>{PAYMENT_LABEL[order.paymentMethod] || order.paymentMethod?.toUpperCase() || '—'} · <span className={`tk-pay is-${order.paymentStatus}`}>{order.paymentStatus}</span></dd></div>
      <div className="tk-details__total"><dt>Grand total</dt><dd className="tk-num">{formatRupees(order.total)}</dd></div>
    </dl>
  </section>

  const timerCard = isAwaitingRestaurant && countdown && <div className="tk-card tk-timer">
    <span className="tk-label-md tk-muted">Auto-cancel timer</span>
    <span className="tk-timer__value tk-num" role="timer" aria-live="off">{countdown}</span>
  </div>

  const mapFrame = (variant) => {
    if (!isActive) return null
    if (hasRiderAssigned) return <div className={`tk-map-frame tk-map-frame--${variant}`}>
      <RiderTrackingMap order={order} onEta={handleEta} />
      {etaPillText && <p className="tk-eta-pill"><Clock size={16} strokeWidth={1.5} aria-hidden="true" /><span>{etaPillText}</span></p>}
    </div>
    return <div className={`tk-map-frame tk-map-frame--${variant}`}>
      <OrderRouteMap pickupLocation={order.pickupLocation} dropLocation={order.dropLocation} muted />
      <p className="tk-chip-pill">{isAwaitingRestaurant ? `Waiting for ${restaurantName}` : `Kitchen preparing${kitchenEta ? ` · ${kitchenEta}` : ''}`}</p>
    </div>
  }

  // ---- Mobile body (Stitch c_16 mobile: one panel per state) ----
  let mobileBody
  if (isRejected) {
    mobileBody = null
  } else if (isAwaitingRestaurant) {
    mobileBody = <div className="tk-m-pad">
      <section className="tk-waiting">
        <span className="tk-waiting__icon" aria-hidden="true"><Clock size={32} strokeWidth={1.5} /></span>
        <div className="tk-waiting__copy">
          <h2>Waiting for {restaurantName}</h2>
          <p>We sent your order #{orderCode} to the kitchen. {waitingNote}</p>
        </div>
        {timerCard}
      </section>
      {progressCard}{restaurantCard}{detailsCard}
    </div>
  } else if (isActive && hasRiderAssigned) {
    mobileBody = <>
      {mapFrame('bleed')}
      <div className="tk-sheet">
        <span className="tk-sheet__handle" aria-hidden="true" />
        {progressCard}{riderCard}{restaurantCard}{detailsCard}
      </div>
    </>
  } else if (isActive) {
    mobileBody = <div className="tk-m-pad">
      {mapFrame('card')}
      <section className="tk-card tk-chef">
        <span className="tk-chef__icon" aria-hidden="true"><Flame size={20} strokeWidth={1.5} /></span>
        <div><h2 className="tk-title-md">Chef is firing your order</h2><p>{restaurant?.name || 'The restaurant'} is preparing it now. We'll assign a nearby delivery partner as soon as packing starts.</p></div>
      </section>
      {progressCard}{restaurantCard}{detailsCard}
    </div>
  } else {
    mobileBody = <div className="tk-m-pad">
      <section className="tk-card tk-chef tk-chef--done">
        <span className="tk-chef__icon" aria-hidden="true"><CircleCheck size={22} strokeWidth={1.5} /></span>
        <div><h2 className="tk-title-md">Delivered</h2><p>Enjoy your meal — thanks for ordering with ZomaFeeds.</p></div>
      </section>
      {progressCard}{riderCard}{restaurantCard}{detailsCard}
    </div>
  }

  const rejectedDialog = isRejected && <section className="tk-rejected" role="alertdialog" aria-labelledby="tk-rejected-title" aria-describedby="tk-rejected-copy">
    <div className="tk-rejected__head">
      <span className="tk-rejected__icon" aria-hidden="true"><AlertCircle size={20} strokeWidth={1.5} /></span>
      <div>
        <h2 id="tk-rejected-title">Order rejected</h2>
        <p id="tk-rejected-copy">{restaurant?.name || 'The restaurant'} couldn't take this order{order.cancellationReason ? `: “${order.cancellationReason}”` : '.'}</p>
      </div>
    </div>
    {order.paymentStatus === 'refunded' && <div className="tk-rejected__refund"><span>Your {formatRupees(order.total)} has been refunded.</span><strong className="tk-num">{formatRupees(order.total)}</strong></div>}
    <button type="button" className="tk-primary-btn" onClick={() => navigate('/reels')}>Back to Reels</button>
  </section>

  return <div className={`tk-page ${ratingOpen ? 'is-rating' : ''}`}>
    {header}
    {message && <p className="error-text tk-error" role="alert">{message}</p>}

    {isRejected
      ? <main className="tk-rejected-wrap">{rejectedDialog}{detailsCard}</main>
      : <>
        {!isDesktop && <main className="tk-mobile">{mobileBody}</main>}
        {isDesktop && <main className="tk-desktop">
          <section className="tk-desktop__map">
            {isActive ? mapFrame('tall') : <div className="tk-map-frame tk-map-frame--tall">
              <OrderRouteMap pickupLocation={order.pickupLocation} dropLocation={order.dropLocation} />
              <p className="tk-eta-pill tk-eta-pill--done"><CircleCheck size={16} strokeWidth={1.5} aria-hidden="true" /><span>Delivered — enjoy your meal</span></p>
            </div>}
          </section>
          <aside className="tk-desktop__aside">
            {progressCard}
            {timerCard && <div className="tk-desktop__note">{timerCard}<p className="tk-muted tk-body-md">{waitingNote}</p></div>}
            {riderCard}
            {restaurantCard}
            {detailsCard}
          </aside>
        </main>}
      </>}

    {isDelivered && ratingOpen && <OrderConfirmModal order={order} onDone={closeRating} onRated={onRated} />}
  </div>
}
export default PaymentPage
