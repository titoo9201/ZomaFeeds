import { useState } from 'react'
import { distanceMeters, ARRIVAL_THRESHOLD_METERS } from '../../config/geo'
import { ArrowLeft, ChevronDown, Phone, Navigation, Banknote, CircleCheck, Circle, Lock, LockOpen, MapPin, CircleAlert } from 'lucide-react'
import SwipeToConfirm from './SwipeToConfirm'
import { formatDistance, formatRupees, mapsDirectionsUrl, orderCode } from './useRiderLocation'
import '../../styles/rider-shell.css'
import '../../styles/rider-flow.css'

const Collapsible = ({ title, children, defaultOpen = false, className = '' }) => {
  const [isOpen, setIsOpen] = useState(defaultOpen)
  return <section className={`ro-collapsible ${className}`}>
    <button type="button" className="ro-collapsible__header" onClick={() => setIsOpen(previous => !previous)} aria-expanded={isOpen}>
      <span>{title}</span><ChevronDown size={20} strokeWidth={1.5} aria-hidden="true" />
    </button>
    {isOpen && <div className="ro-collapsible__body">{children}</div>}
  </section>
}

const ContactButtons = ({ phone, location }) => {
  const mapsUrl = mapsDirectionsUrl(location)
  return <div className="rx-contact">
    {phone ? <a className="rx-contact__btn" href={`tel:${phone}`}><Phone size={20} strokeWidth={1.5} aria-hidden="true" />Call</a> : <span className="rx-contact__btn is-disabled" aria-disabled="true"><Phone size={20} strokeWidth={1.5} aria-hidden="true" />No phone</span>}
    {mapsUrl ? <a className="rx-contact__btn" href={mapsUrl} target="_blank" rel="noopener noreferrer"><Navigation size={20} strokeWidth={1.5} aria-hidden="true" />Navigate</a> : <span className="rx-contact__btn is-disabled" aria-disabled="true"><Navigation size={20} strokeWidth={1.5} aria-hidden="true" />Navigate</span>}
  </div>
}

const itemKey = (item, index) => `${item.food?._id || 'item'}-${index}`
const itemLabel = item => `${item.quantity}× ${item.food?.name || 'Item'}`

// RD-05 · Stitch rd_05_pick_order_confirm_pickup — kitchen code, items checklist (client-side
// ticks), customer details, restaurant Call/Navigate, "Picked order" swipe.
const PickOrder = ({ order, onConfirm, isConfirming, onBack, error }) => {
  const [checked, setChecked] = useState({})
  const restaurant = order.items?.[0]?.food?.foodPartner
  const items = order.items || []
  const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 0), 0)
  const checkedCount = items.filter((item, index) => checked[itemKey(item, index)]).length
  const allChecked = items.length > 0 && checkedCount === items.length
  const isCod = order.paymentMethod === 'cod' && order.paymentStatus !== 'paid'
  const customerMeta = [order.address, isCod ? `COD ${formatRupees(order.total)}` : 'Paid online'].filter(Boolean).join(' · ')
  const statusPill = <span className={`rx-status-pill${allChecked ? ' is-success' : ''}`}>{allChecked ? 'Verified' : `${checkedCount}/${items.length} checked`}</span>
  const toggle = key => setChecked(previous => ({ ...previous, [key]: !previous[key] }))

  return <div className="rider-flow-overlay ro-overlay" role="dialog" aria-modal="true" aria-label="Pick up order">
    <header className="ro-header">
      <div className="ro-header__inner">
        <div className="ro-header__lead">
          <button type="button" className="rx-back" onClick={onBack} aria-label="Back to navigation"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
          <h1 className="ro-header__title">Pick up order</h1>
        </div>
        <span className="rd-only-desktop">{statusPill}</span>
        <span className="ro-header__spacer rd-only-mobile" aria-hidden="true" />
      </div>
    </header>

    <main className="ro-body ro-body--pick">
      <div className="ro-col ro-col--main pk-card">
        <section className="pk-code">
          <div className="pk-code__text">
            <span className="pk-code__label">Show kitchen code</span>
            <strong className="pk-code__value">{orderCode(order._id)}</strong>
          </div>
          <span className="rd-only-mobile">{statusPill}</span>
          <span className="pk-code__restaurant rd-only-desktop">{restaurant?.name || 'Restaurant'}</span>
        </section>

        <section className="pk-items" aria-label="Order items">
          <h2 className="pk-items__title">Verify {totalQuantity} item{totalQuantity === 1 ? '' : 's'}</h2>
          <ul className="pk-items__list">
            {items.map((item, index) => {
              const key = itemKey(item, index)
              const isChecked = Boolean(checked[key])
              return <li key={key}>
                <button type="button" className={`pk-item${isChecked ? ' is-checked' : ''}`} onClick={() => toggle(key)} aria-pressed={isChecked}>
                  <span>{itemLabel(item)}</span>
                  {isChecked ? <CircleCheck size={24} strokeWidth={1.5} aria-hidden="true" /> : <Circle size={24} strokeWidth={1.5} aria-hidden="true" />}
                </button>
              </li>
            })}
          </ul>
        </section>
      </div>

      <div className="ro-col ro-col--aside">
        <Collapsible title="Customer details" defaultOpen className="pk-customer">
          <span className="ro-person">{order.user?.fullName || 'Customer'}</span>
          <p className="ro-muted">{customerMeta}</p>
        </Collapsible>

        <section className="ro-card ro-card--contact" aria-label="Restaurant">
          <div>
            <h2 className="ro-card__title">{restaurant?.name || 'Restaurant'}</h2>
            {restaurant?.address && <p className="ro-muted">{restaurant.address}</p>}
          </div>
          <ContactButtons phone={restaurant?.phone} location={order.pickupLocation} />
        </section>

        {error && <div className="rx-alert" role="alert"><CircleAlert size={16} strokeWidth={1.5} aria-hidden="true" /><span>{error}</span></div>}
        <div className="ro-swipe">
          <SwipeToConfirm label="Swipe — Picked order" confirmingLabel="Confirming pickup..." onConfirm={onConfirm} isConfirming={isConfirming} />
        </div>
      </div>
    </main>
  </div>
}

// RD-07 · Stitch rd_07_drop_order_cod_swipe — COD / prepaid banner, live geofence lock around the
// drop (the swipe unlocks within 200 m), customer Call/Navigate and the order details.
const DropOrder = ({ order, riderPos, onConfirm, isConfirming, onBack, error }) => {
  const restaurant = order.items?.[0]?.food?.foodPartner
  const meters = distanceMeters(riderPos, order.dropLocation)
  const hasFix = Number.isFinite(meters)
  const hasArrived = meters <= ARRIVAL_THRESHOLD_METERS
  // The rider confirms cash collection directly now (Zomato/Swiggy pattern) — one swipe both
  // completes the delivery and settles the payment, instead of waiting on the customer.
  const isCod = order.paymentMethod === 'cod' && order.paymentStatus !== 'paid'
  const code = orderCode(order._id)

  const swipeLabel = !hasArrived ? 'Get to the customer' : isCod ? 'Cash collected · deliver' : 'Swipe to deliver'
  const fenceText = !hasFix ? 'Waiting for your location...' : hasArrived ? `Within ${ARRIVAL_THRESHOLD_METERS}m geofence (${formatDistance(meters)} away)` : `Beyond ${ARRIVAL_THRESHOLD_METERS}m geofence (${formatDistance(meters)} away)`

  return <div className="rider-flow-overlay ro-overlay" role="dialog" aria-modal="true" aria-label={`Drop order ${code}`}>
    <header className="ro-header">
      <div className="ro-header__inner">
        <div className="ro-header__lead">
          <button type="button" className="rx-back" onClick={onBack} aria-label="Back to navigation"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
          <h1 className="ro-header__title">Drop order {code}</h1>
        </div>
        <div className="rx-legs rx-legs--solid rd-only-desktop" aria-label="Payment">
          <span className={`rx-leg${isCod ? ' is-active' : ''}`}>Cash on delivery</span>
          <span className={`rx-leg${!isCod ? ' is-active is-success' : ''}`}>Prepaid</span>
        </div>
        <span className="ro-header__spacer rd-only-mobile" aria-hidden="true" />
      </div>
    </header>

    <main className="ro-body ro-body--drop">
      <div className="ro-col ro-col--half">
        <div className="rx-legs rx-legs--solid rx-legs--grid rd-only-mobile" aria-label="Payment">
          <span className={`rx-leg${isCod ? ' is-active' : ''}`}>Cash on delivery</span>
          <span className={`rx-leg${!isCod ? ' is-active is-success' : ''}`}>Prepaid</span>
        </div>

        {isCod
          ? <section className="dr-banner dr-banner--cod">
            <div className="dr-banner__text"><span>Cash on Delivery</span><strong>Collect {formatRupees(order.total)} cash</strong></div>
            <Banknote strokeWidth={1.5} aria-hidden="true" />
          </section>
          : <section className="dr-banner dr-banner--paid">
            <div className="dr-banner__text"><span>Prepaid order</span><strong className="dr-banner__paid">Paid online · ₹0 to collect</strong></div>
            <CircleCheck strokeWidth={1.5} aria-hidden="true" />
          </section>}

        <section className={`dr-fence${hasArrived ? ' is-open' : ''}`} aria-label="Distance lock">
          <div className="dr-fence__row" aria-live="polite">
            <span>{fenceText}</span>
            {hasArrived ? <LockOpen size={16} strokeWidth={1.5} aria-hidden="true" /> : <Lock size={16} strokeWidth={1.5} aria-hidden="true" />}
          </div>
          {error && <div className="rx-alert" role="alert"><CircleAlert size={16} strokeWidth={1.5} aria-hidden="true" /><span>{error}</span></div>}
          <SwipeToConfirm label={swipeLabel} confirmingLabel="Completing delivery..." onConfirm={onConfirm} disabled={!hasArrived} isConfirming={isConfirming} lockedIcon={MapPin} />
        </section>
      </div>

      <div className="ro-col ro-col--half">
        <section className="ro-card ro-card--contact" aria-label="Customer">
          <div>
            <h2 className="ro-card__title">{order.user?.fullName || 'Customer'}</h2>
            <p className="ro-muted">{order.address}</p>
          </div>
          <ContactButtons phone={order.user?.phone} location={order.dropLocation} />
        </section>

        <Collapsible title={`Order details — ${restaurant?.name || 'Restaurant'}`} className="dr-details">
          <ul className="ro-lines">
            {(order.items || []).map((item, index) => <li key={itemKey(item, index)}>{itemLabel(item)}</li>)}
          </ul>
          <div className="ro-total"><span>Grand total</span><strong>{formatRupees(order.total)}</strong></div>
        </Collapsible>
      </div>
    </main>
  </div>
}

const RiderOrderScreen = ({ mode, ...props }) => mode === 'pick' ? <PickOrder {...props} /> : <DropOrder {...props} />

export default RiderOrderScreen
