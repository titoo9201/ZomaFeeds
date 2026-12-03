import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Trash2, Minus, Plus, PlusCircle, MapPin, ChevronDown, ChevronRight, Info, Wallet, ShoppingBag, BellRing } from 'lucide-react'
import api from '../../config/api'
import '../../styles/cart.css'
import LoadingState from '../../components/LoadingState'
import AddressPickerSheet from '../../components/AddressPickerSheet'
import PaymentMethodSheet from '../../components/PaymentMethodSheet'
import { useSession } from '../../components/SessionContext'
import { getCart, updateCartItemQuantity, clearCart, setActiveOrderId, CART_EVENT } from '../../config/cart'
import { PAYMENT_OPTIONS } from '../../config/paymentOptions'
import { PLATFORM_FEE } from '../../config/pricing'
import { formatRupees } from '../../config/cartMoney'
import { addressLabelOf, addressLineOf, orderAddressOf } from '../../config/addressDraft'

// Veg / non-veg mark only when it is actually known: a pure-veg restaurant, or a dish filed under
// the explicit "Main Course - Veg / Non Veg" categories. Anything else shows no mark.
const dietOf = (food, restaurantType) => {
  if (restaurantType === 'Veg') return 'veg'
  if (food?.category === 'Main Course - Veg') return 'veg'
  if (food?.category === 'Main Course - Non Veg') return 'non-veg'
  return null
}

// "18:00" → "6:00 PM"
const formatClock = time => {
  const [hours, minutes] = String(time || '').split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return time
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`
}

const CartPage = () => {
  const [cart, setCart] = useState(getCart)
  const [foodPartner, setFoodPartner] = useState(null)
  const [selectedAddress, setSelectedAddress] = useState(null)
  const [selectedPayment, setSelectedPayment] = useState(PAYMENT_OPTIONS[0])
  const [activeSheet, setActiveSheet] = useState(null)
  const [message, setMessage] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deliveryQuote, setDeliveryQuote] = useState(null)
  const [isQuoting, setIsQuoting] = useState(false)
  const [quoteError, setQuoteError] = useState('')
  const [notifyState, setNotifyState] = useState('idle')
  const navigate = useNavigate()
  const session = useSession()

  useEffect(() => {
    const sync = () => setCart(getCart())
    window.addEventListener(CART_EVENT, sync)
    return () => window.removeEventListener(CART_EVENT, sync)
  }, [])

  useEffect(() => {
    if (!cart.foodPartnerId) { setIsLoading(false); return }
    api.get(`/api/food-partner/${cart.foodPartnerId}`).then(({ data }) => setFoodPartner(data.foodPartner)).catch(() => setMessage('Unable to load restaurant details.')).finally(() => setIsLoading(false))
  }, [cart.foodPartnerId])

  const items = cart.items
  const itemsTotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)
  const isClosed = foodPartner?.isOpen === false
  const canOrder = Boolean(foodPartner) && !isClosed && items.length > 0
  const itemsKey = items.map(item => `${item.foodId}:${item.quantity}`).join(',')
  const menuById = new Map((foodPartner?.foodItems || []).map(food => [String(food._id), food]))

  useEffect(() => {
    if (!selectedAddress || items.length === 0) { setDeliveryQuote(null); return }
    let cancelled = false
    setIsQuoting(true)
    setQuoteError('')
    api.post('/api/orders/quote', {
      items: items.map(item => ({ food: item.foodId, quantity: item.quantity })),
      address: orderAddressOf(selectedAddress), lat: selectedAddress.lat, lng: selectedAddress.lng, paymentMethod: selectedPayment.method
    }).then(({ data }) => {
      if (cancelled) return
      setDeliveryQuote(data.bill)
    }).catch(error => {
      if (cancelled) return
      setDeliveryQuote(null)
      setQuoteError(error.response?.data?.message || 'Could not calculate the delivery fee for this address.')
    }).finally(() => { if (!cancelled) setIsQuoting(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAddress, itemsKey, selectedPayment.method])

  const bill = deliveryQuote

  const placeOrder = async () => {
    if (!selectedAddress) { setActiveSheet('address'); return }
    if (!canOrder || !bill) return
    try {
      setIsSubmitting(true)
      setMessage('')
      const { data } = await api.post('/api/orders', {
        items: items.map(item => ({ food: item.foodId, quantity: item.quantity })),
        address: orderAddressOf(selectedAddress), lat: selectedAddress.lat, lng: selectedAddress.lng
      })
      const newOrderId = data.order._id
      await api.patch(`/api/orders/${newOrderId}/pay`, { paymentMethod: selectedPayment.method })
      clearCart()
      setActiveOrderId(newOrderId)
      navigate(`/payment/${newOrderId}`)
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not place order.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const notifyWhenOpen = async () => {
    try { setNotifyState('saving'); await api.post(`/api/food-partner/${cart.foodPartnerId}/notify-me`); setNotifyState('done') } catch { setNotifyState('error') }
  }

  const goBack = () => { if (window.history.state?.idx > 0) navigate(-1); else navigate(cart.foodPartnerId ? `/food-partner/${cart.foodPartnerId}` : '/home') }

  const restaurantName = foodPartner?.name || cart.foodPartnerName || 'Restaurant'
  const etaMin = bill?.etaMinMinutes ?? foodPartner?.etaMinMinutes
  const etaMax = bill?.etaMaxMinutes ?? foodPartner?.etaMaxMinutes
  const etaText = Number.isFinite(etaMin) && Number.isFinite(etaMax) ? `${etaMin}–${etaMax} mins` : ''
  const areaText = selectedAddress ? (addressLineOf(selectedAddress) || addressLabelOf(selectedAddress)) : (session?.account?.locationLabel || '')
  const headerMeta = [etaText, areaText].filter(Boolean).join(' · ')
  const addressSummary = selectedAddress ? [addressLabelOf(selectedAddress), addressLineOf(selectedAddress)].filter(Boolean).join(' · ') : ''
  const grandTotalText = bill ? formatRupees(bill.grandTotal) : ''
  const ctaText = isSubmitting ? 'Placing...' : isQuoting ? 'Calculating...' : bill ? `Place Order · ${grandTotalText}` : selectedAddress ? 'Place Order' : 'Select address'
  const ctaDisabled = isSubmitting || isQuoting || (Boolean(selectedAddress) && !bill) || !canOrder

  const header = <header className="ct-header">
    <div className="ct-header__inner">
      <div className="ct-header__lead">
        <button type="button" className="ct-back" onClick={goBack} aria-label="Go back"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
        <div className="ct-header__text">
          <h1>{items.length === 0 && !isLoading ? 'Cart' : restaurantName}</h1>
          {items.length > 0 && headerMeta && <span>{headerMeta}</span>}
        </div>
      </div>
      <span className="ct-header__note">Dummy checkout, no real money is charged.</span>
    </div>
  </header>

  if (!isLoading && items.length === 0) return <div className="ct-page ct-page--empty">
    {header}
    <main className="ct-main ct-main--empty">
      <section className="ct-empty" aria-label="Empty cart">
        <ShoppingBag size={24} strokeWidth={1.5} aria-hidden="true" />
        <h2>Your cart is empty</h2>
        <p>Browse restaurants and add something tasty!</p>
        <div className="ct-empty__links">
          <button type="button" onClick={() => navigate('/reels')}>Explore reels</button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => navigate('/home')}>Browse restaurants</button>
        </div>
      </section>
    </main>
  </div>

  const hasDietMarks = items.some(item => dietOf(menuById.get(String(item.foodId)), foodPartner?.restaurantType))

  return <div className="ct-page">
    {header}
    {isLoading ? <LoadingState label="Loading cart..." /> : <main className="ct-main">
      <div className="ct-col">
        {isClosed && <section className="ct-card ct-closed" aria-label="Restaurant closed">
          <div className="ct-closed__text">
            <strong>{restaurantName} · Closed</strong>
            <span>{foodPartner?.isWithinHours === false && foodPartner?.openingTime ? `Outside opening hours · Opens at ${formatClock(foodPartner.openingTime)}. ` : ''}Your items are saved — you can place this order once they reopen.</span>
          </div>
          <button type="button" className="ct-closed__btn" onClick={notifyWhenOpen} disabled={notifyState === 'saving' || notifyState === 'done'}>
            <BellRing size={16} strokeWidth={1.5} aria-hidden="true" />{notifyState === 'done' ? "We'll notify you" : notifyState === 'saving' ? 'Saving...' : 'Notify me when open'}
          </button>
          {notifyState === 'error' && <p className="error-text" role="alert">Could not save your request. Please try again.</p>}
        </section>}

        <section className="ct-card ct-items" aria-label="Cart items">
          {items.map(item => {
            const food = menuById.get(String(item.foodId))
            const diet = dietOf(food, foodPartner?.restaurantType)
            const isUnavailable = food?.isAvailable === false
            return <div className="ct-item" key={item.foodId}>
              <div className="ct-item__info">
                {hasDietMarks && <span className={`ct-diet ${diet ? `ct-diet--${diet}` : 'ct-diet--none'}`} role={diet ? 'img' : undefined} aria-label={diet === 'veg' ? 'Veg' : diet === 'non-veg' ? 'Non-veg' : undefined} aria-hidden={diet ? undefined : 'true'}><span /></span>}
                <div className="ct-item__text">
                  <span className="ct-item__name">{item.name}</span>
                  <span className="ct-item__price">{formatRupees(item.price * item.quantity)}{item.quantity > 1 ? ` · ${formatRupees(item.price)} each` : ''}</span>
                  {isUnavailable && <span className="ct-item__warn">Currently unavailable</span>}
                </div>
              </div>
              <div className="ct-stepper">
                <button type="button" className={item.quantity <= 1 ? 'is-remove' : ''} onClick={() => updateCartItemQuantity(item.foodId, item.quantity - 1)} aria-label={item.quantity <= 1 ? `Remove ${item.name}` : `Decrease ${item.name} quantity`}>{item.quantity <= 1 ? <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" /> : <Minus size={16} strokeWidth={1.5} aria-hidden="true" />}</button>
                <span aria-live="polite">{item.quantity}</span>
                <button type="button" className="is-add" onClick={() => updateCartItemQuantity(item.foodId, Math.min(50, item.quantity + 1))} disabled={item.quantity >= 50} aria-label={`Increase ${item.name} quantity`}><Plus size={16} strokeWidth={1.5} aria-hidden="true" /></button>
              </div>
            </div>
          })}
          {cart.foodPartnerId && <div className="ct-items__more">
            <button type="button" className="ct-add-more" onClick={() => navigate(`/food-partner/${cart.foodPartnerId}`)}><PlusCircle size={16} strokeWidth={1.5} aria-hidden="true" />Add more items</button>
          </div>}
        </section>

        {!isClosed && <div className="ct-selectors">
          <button type="button" className="ct-card ct-selector" onClick={() => setActiveSheet('address')}>
            <span className="ct-selector__lead">
              <MapPin size={20} strokeWidth={1.5} aria-hidden="true" />
              <span className="ct-selector__text"><small>Deliver to</small><strong>{addressSummary || 'Select delivery address'}</strong></span>
            </span>
            <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button type="button" className="ct-card ct-selector" onClick={() => setActiveSheet('payment')}>
            <span className="ct-selector__lead">
              <Wallet size={20} strokeWidth={1.5} aria-hidden="true" />
              <span className="ct-selector__text"><small>Payment method</small><strong>{selectedPayment.label}</strong></span>
            </span>
            <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>}
      </div>

      <aside className="ct-aside">
        <section className="ct-card ct-bill" aria-label="Bill summary">
          <h2>Bill summary</h2>
          <div className="ct-bill__row"><span>Item total</span><span>{formatRupees(itemsTotal)}</span></div>
          {bill && <div className="ct-bill__row"><span>Restaurant GST</span><span>{formatRupees(bill.restaurantGST)}</span></div>}
          {bill && bill.packagingCharge > 0 && <div className="ct-bill__row"><span>Packaging</span><span>{formatRupees(bill.packagingCharge)}</span></div>}
          {!selectedAddress
            ? <div className="ct-bill__row"><span>Delivery fee</span><span className="ct-bill__muted">Select an address</span></div>
            : isQuoting
              ? <div className="ct-bill__row"><span>Delivery fee</span><span className="ct-bill__muted">Calculating...</span></div>
              : quoteError
                ? <p className="error-text" role="alert">{quoteError}</p>
                : bill && <div className="ct-bill__row"><span>Delivery fee{bill.distanceKm != null ? ` (${bill.distanceKm}km)` : ''}</span><span>{formatRupees(bill.deliveryFee)}</span></div>}
          <div className="ct-bill__row"><span>Platform fee</span><span>{formatRupees(bill?.platformFee ?? PLATFORM_FEE)}</span></div>
          {bill && <div className="ct-bill__row"><span>GST on fees</span><span>{formatRupees(bill.serviceGST)}</span></div>}
          {bill && bill.roundOff !== 0 && <div className="ct-bill__row"><span>Round off (COD only)</span><span className={bill.roundOff < 0 ? 'ct-bill__saving' : ''}>{bill.roundOff > 0 ? '+' : ''}{formatRupees(bill.roundOff)}</span></div>}
          <div className="ct-bill__total"><span>Grand total</span><span>{bill ? grandTotalText : '—'}</span></div>
          {!isClosed && <button type="button" className="ct-cta ct-cta--aside" onClick={placeOrder} disabled={ctaDisabled}>{ctaText}</button>}
          {message && <p className="error-text ct-aside__error" role="alert">{message}</p>}
        </section>
      </aside>

      <p className="ct-note"><Info size={16} strokeWidth={1.5} aria-hidden="true" />Dummy checkout, no real money is charged.</p>
    </main>}

    {!isLoading && items.length > 0 && !isClosed && <div className="ct-footer">
      <div className="ct-footer__inner">
        <div className="ct-footer__links">
          <button type="button" className="ct-footer__address" onClick={() => setActiveSheet('address')}>
            <MapPin size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>{addressSummary || 'Select delivery address'}</span>
            <ChevronDown size={12} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button type="button" className="ct-footer__payment" onClick={() => setActiveSheet('payment')}>
            <Wallet size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>{selectedPayment.label}</span>
            <ChevronDown size={12} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        <button type="button" className="ct-cta ct-cta--footer" onClick={placeOrder} disabled={ctaDisabled}>{ctaText}</button>
      </div>
    </div>}

    {activeSheet === 'address' && <AddressPickerSheet selectedId={selectedAddress?._id} onSelect={setSelectedAddress} onClose={() => setActiveSheet(null)} />}
    {activeSheet === 'payment' && <PaymentMethodSheet selected={selectedPayment} onSelect={setSelectedPayment} onClose={() => setActiveSheet(null)} bill={bill} restaurantName={restaurantName} itemCount={itemCount} itemsTotal={itemsTotal} />}
  </div>
}

export default CartPage
