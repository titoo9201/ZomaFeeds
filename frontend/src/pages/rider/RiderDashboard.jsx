import { useCallback, useEffect, useState } from 'react'
import { Radio, Power, MapPinOff, LocateFixed, BellRing, Play, Navigation, Package, Banknote, ChevronRight, Check } from 'lucide-react'
import { useRefreshOnReturn, useSocketEvent } from '../../config/live'
import api from '../../config/api'
import '../../styles/rider-shell.css'
import '../../styles/rider-dashboard.css'
import LoadingState from '../../components/LoadingState'
import NewOrderCard from '../../components/rider/NewOrderCard'
import RiderReachScreen from '../../components/rider/RiderReachScreen'
import RiderOrderScreen from '../../components/rider/RiderOrderScreen'
import { formatRupees, useRiderLocation } from '../../components/rider/useRiderLocation'

// Client-side accept window for a new request; when it runs out the request is denied locally
// exactly like tapping "Deny order" (the order stays available for other riders).
const OFFER_WINDOW_MS = 30000

const OnlineSwitch = ({ isOnline, onToggle, disabled }) => <button type="button" className={`rd-switch${isOnline ? ' is-on' : ''}`} onClick={onToggle} disabled={disabled} role="switch" aria-checked={Boolean(isOnline)} aria-label="Toggle online status" />

// RD-01 / RD-02 · Stitch rd_01_dashboard_online_offline: duty-state pills, online / offline /
// GPS-error card, today's tiles and (during a trip) the trip-flow shortcuts. Delivery steps open
// as full-screen overlays on top (RD-03 … RD-07).
const RiderDashboard = () => {
  const [profile, setProfile] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [isTogglingOnline, setIsTogglingOnline] = useState(false)
  const [availableOrders, setAvailableOrders] = useState([])
  const [pickupRadius, setPickupRadius] = useState({ radiusKm: 10, hasRiderLocation: true })
  const [deniedIds, setDeniedIds] = useState([])
  const [offerDeadlines, setOfferDeadlines] = useState({})
  const [minimizedOfferId, setMinimizedOfferId] = useState('')
  const [activeOrder, setActiveOrder] = useState(null)
  const [isTripMinimized, setIsTripMinimized] = useState(false)
  const [acceptingId, setAcceptingId] = useState('')
  const [isUpdatingDelivery, setIsUpdatingDelivery] = useState(false)
  const [reachedPickup, setReachedPickup] = useState(false)
  const [reachedDrop, setReachedDrop] = useState(false)

  const isOnline = Boolean(profile?.isOnline)
  const { position: riderPos, error: locationError, retry: retryLocation } = useRiderLocation({ enabled: isOnline, orderId: activeOrder?._id })

  const loadProfile = useCallback(() => api.get('/api/rider/me').then(({ data }) => setProfile(data.rider)).catch(() => setError('Unable to load your profile.')).finally(() => setIsLoading(false)), [])
  useEffect(() => { loadProfile() }, [loadProfile])

  const loadAvailable = useCallback(() => api.get('/api/orders/rider/available').then(({ data }) => {
    setAvailableOrders(data.orders)
    if (data.radiusKm) setPickupRadius({ radiusKm: data.radiusKm, hasRiderLocation: data.hasRiderLocation !== false })
  }).catch(() => {}), [])
  const loadActive = useCallback(() => api.get('/api/orders/rider/active').then(({ data }) => setActiveOrder(data.order)).catch(() => {}), [])

  useEffect(() => { loadAvailable(); loadActive() }, [loadAvailable, loadActive])

  useEffect(() => {
    const interval = window.setInterval(() => { loadAvailable(); loadActive() }, 6000)
    return () => window.clearInterval(interval)
  }, [loadAvailable, loadActive])

  // Live: new nearby orders, orders claimed by someone else, and any change to the active order
  // (or to an available one, e.g. cancelled) refresh the lists instantly.
  useSocketEvent('order:new', order => setAvailableOrders(previous => previous.some(item => item._id === order._id) ? previous : [order, ...previous]))
  useSocketEvent('order:assigned', ({ orderId }) => setAvailableOrders(previous => previous.filter(item => item._id !== orderId)))
  useSocketEvent('order:changed', () => { loadAvailable(); loadActive() })
  useRefreshOnReturn(() => { loadAvailable(); loadActive() })

  useEffect(() => {
    setReachedPickup(false)
    setReachedDrop(false)
    setIsTripMinimized(false)
  }, [activeOrder?._id])

  const toggleOnline = async () => {
    try {
      setIsTogglingOnline(true)
      setError('')
      const { data } = await api.patch('/api/rider/status', { isOnline: !profile.isOnline })
      setProfile(previous => ({ ...previous, ...data.rider }))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update your status.')
    } finally {
      setIsTogglingOnline(false)
    }
  }

  const acceptOrder = async orderId => {
    try {
      setAcceptingId(orderId)
      setError('')
      const { data } = await api.patch(`/api/orders/${orderId}/accept-delivery`)
      setActiveOrder(data.order)
      setAvailableOrders(previous => previous.filter(item => item._id !== orderId))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'This order was already claimed.')
      loadAvailable()
    } finally {
      setAcceptingId('')
    }
  }

  const denyOrder = useCallback(orderId => setDeniedIds(previous => previous.includes(orderId) ? previous : [...previous, orderId]), [])

  const confirmPickedOrder = async () => {
    try {
      setIsUpdatingDelivery(true)
      setError('')
      await api.patch(`/api/orders/${activeOrder._id}/pickup`)
      const { data } = await api.patch(`/api/orders/${activeOrder._id}/start-delivery`)
      setActiveOrder(data.order)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this delivery.')
    } finally {
      setIsUpdatingDelivery(false)
    }
  }

  const markDelivered = async () => {
    try {
      setIsUpdatingDelivery(true)
      setError('')
      await api.patch(`/api/orders/${activeOrder._id}/deliver`)
      setActiveOrder(null)
      loadAvailable()
      loadProfile()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this delivery.')
    } finally {
      setIsUpdatingDelivery(false)
    }
  }

  const nextAvailableOrder = isOnline && !activeOrder ? availableOrders.find(item => !deniedIds.includes(item._id)) : null
  const offerId = nextAvailableOrder?._id
  const offerDeadline = offerId ? offerDeadlines[offerId] : null

  // Start the accept window the first time a request is offered, and auto-deny when it runs out
  // (also while the overlay is minimised).
  useEffect(() => {
    if (!offerId || offerDeadlines[offerId]) return
    setOfferDeadlines(previous => ({ ...previous, [offerId]: Date.now() + OFFER_WINDOW_MS }))
  }, [offerId, offerDeadlines])

  useEffect(() => {
    if (!offerId || !offerDeadline || acceptingId) return
    const timeout = window.setTimeout(() => denyOrder(offerId), Math.max(0, offerDeadline - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [offerId, offerDeadline, acceptingId, denyOrder])

  const isOfferOpen = Boolean(nextAvailableOrder) && minimizedOfferId !== offerId
  const isTripOpen = Boolean(activeOrder) && !isTripMinimized
  const leg = !activeOrder ? null : activeOrder.riderStatus === 'assigned' ? (reachedPickup ? 'pick' : 'pickup') : (reachedDrop ? 'drop' : 'reachDrop')
  const hasGpsError = isOnline && Boolean(locationError)
  const today = profile?.stats?.today
  const todayTrips = today?.deliveries ?? 0

  const dutyState = !isOnline ? 'offline' : hasGpsError ? 'gps' : 'online'
  const gpsTabLabel = hasGpsError ? 'GPS error' : !isOnline ? 'GPS off' : riderPos ? 'GPS on' : 'Locating...'
  const goOnline = () => { if (!isOnline) toggleOnline() }
  const goOffline = () => { if (isOnline) toggleOnline() }

  const tripSteps = [
    { key: 'pickup', label: 'Reach pickup', Icon: Navigation },
    { key: 'pick', label: 'Pick order', Icon: Package },
    { key: 'drop', label: 'Drop order', Icon: Banknote, tone: 'success' }
  ]
  const currentStepIndex = leg === 'pickup' ? 0 : leg === 'pick' ? 1 : leg ? 2 : -1

  const headline = activeOrder ? 'Trip in progress' : nextAvailableOrder ? 'New delivery request' : 'Scanning nearby kitchens'
  const pillText = activeOrder ? 'Online · On a trip' : 'Online · Waiting'

  return <main className="rd-page">
    {isLoading ? <LoadingState label="Loading your dashboard..." /> : <>
      {error && !isOfferOpen && !isTripOpen && <p className="rx-alert rx-alert--page" role="alert">{error}</p>}

      <div className="rd-grid">
        <div className="rd-main">
          <div className="rd-tabs" role="group" aria-label="Duty status">
            <button type="button" className={`rd-tab${dutyState === 'online' ? ' is-active' : ''}`} aria-pressed={isOnline} onClick={goOnline} disabled={isTogglingOnline}>Online</button>
            <button type="button" className={`rd-tab${dutyState === 'offline' ? ' is-active' : ''}`} aria-pressed={!isOnline} onClick={goOffline} disabled={isTogglingOnline}>Offline</button>
            <button type="button" className={`rd-tab${dutyState === 'gps' ? ' is-active' : ''}`} onClick={retryLocation} disabled={!isOnline} aria-label={`${gpsTabLabel} — retry location`}>{gpsTabLabel}</button>
          </div>

          {dutyState === 'online' && <section className="rd-card rd-card--online" aria-label="Online">
            <div className="rd-card__head">
              <span className="rd-pill rd-pill--success"><Radio size={16} strokeWidth={1.5} aria-hidden="true" />{pillText}</span>
              <OnlineSwitch isOnline={isOnline} onToggle={toggleOnline} disabled={isTogglingOnline} />
            </div>
            <div className="rd-card__copy">
              <h1 className="rd-card__title">{headline}</h1>
              {!activeOrder && !nextAvailableOrder && pickupRadius.hasRiderLocation && <p className="rd-card__text">No deliveries within {pickupRadius.radiusKm} km of you right now.</p>}
              {!activeOrder && nextAvailableOrder && <p className="rd-card__text">A restaurant near you needs a rider — respond before the request expires.</p>}
              {activeOrder && <p className="rd-card__text">{leg === 'pickup' ? 'Head to the restaurant to pick up the order.' : leg === 'pick' ? 'Collect the order at the restaurant.' : 'Deliver the order to the customer.'}</p>}
            </div>
            {!activeOrder && !nextAvailableOrder && !pickupRadius.hasRiderLocation && <div className="rd-hint">
              <LocateFixed size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Waiting for your location — you'll see orders from restaurants within {pickupRadius.radiusKm} km once it's detected.</span>
            </div>}
            {activeOrder && isTripMinimized && <button type="button" className="rd-cta rd-cta--primary" onClick={() => setIsTripMinimized(false)}><Navigation size={20} strokeWidth={1.5} aria-hidden="true" />Resume trip</button>}
            {!activeOrder && nextAvailableOrder && !isOfferOpen && <button type="button" className="rd-cta rd-cta--primary" onClick={() => setMinimizedOfferId('')}><BellRing size={20} strokeWidth={1.5} aria-hidden="true" />Preview incoming order</button>}
          </section>}

          {dutyState === 'offline' && <section className="rd-card rd-card--offline" aria-label="Offline">
            <div className="rd-card__head">
              <span className="rd-offline-label rd-only-mobile"><Power size={20} strokeWidth={1.5} aria-hidden="true" />You are offline</span>
              <span className="rd-pill rd-pill--muted rd-only-desktop"><Power size={16} strokeWidth={1.5} aria-hidden="true" />Offline</span>
              <OnlineSwitch isOnline={isOnline} onToggle={toggleOnline} disabled={isTogglingOnline} />
            </div>
            <h2 className="rd-card__title rd-only-desktop">You are off duty</h2>
            <p className="rd-card__text">Go online to see delivery requests.</p>
            <button type="button" className="rd-cta rd-cta--success" onClick={toggleOnline} disabled={isTogglingOnline}><Play size={20} strokeWidth={1.5} fill="currentColor" aria-hidden="true" />{isTogglingOnline ? 'Going online...' : 'Go online'}</button>
          </section>}

          {dutyState === 'gps' && <section className="rd-card rd-card--gps" aria-label="Location error">
            <div className="rd-card__head">
              <span className="rd-gps-title rd-only-mobile"><MapPinOff size={24} strokeWidth={1.5} aria-hidden="true" />Location signal lost</span>
              <span className="rd-pill rd-pill--error rd-only-desktop"><MapPinOff size={16} strokeWidth={1.5} aria-hidden="true" />Location error</span>
              <OnlineSwitch isOnline={isOnline} onToggle={toggleOnline} disabled={isTogglingOnline} />
            </div>
            <h2 className="rd-card__title rd-only-desktop">GPS signal unavailable</h2>
            <p className="rd-card__text" role="alert">{locationError}</p>
            <button type="button" className="rd-cta rd-cta--error" onClick={retryLocation}><LocateFixed size={20} strokeWidth={1.5} aria-hidden="true" /><span className="rd-only-mobile">Enable GPS</span><span className="rd-only-desktop">Retry location</span></button>
          </section>}
        </div>

        <aside className="rd-aside">
          <section className="rd-stats" aria-label="Today's summary">
            <article className="rd-stat">
              <span className="rd-stat__label">Today's earnings</span>
              <strong className="rd-stat__value rd-stat__value--money">{formatRupees(today?.earnings)}</strong>
            </article>
            <article className="rd-stat">
              <span className="rd-stat__label">Deliveries</span>
              <strong className="rd-stat__value">{todayTrips} trip{todayTrips === 1 ? '' : 's'}</strong>
            </article>
          </section>

          {activeOrder && <section className="rd-flow" aria-label="Active trip">
            <h2 className="rd-flow__title">Trip flow</h2>
            <div className="rd-flow__list">
              {tripSteps.map((step, index) => {
                const StepIcon = step.Icon
                const isDone = index < currentStepIndex
                const isCurrent = index === currentStepIndex
                return <button key={step.key} type="button" className={`rd-flow__item${isCurrent ? ' is-current' : ''}${isDone ? ' is-done' : ''}${step.tone ? ` rd-flow__item--${step.tone}` : ''}`} onClick={() => setIsTripMinimized(false)} disabled={!isCurrent} aria-current={isCurrent ? 'step' : undefined}>
                  <span className="rd-flow__label">{isDone ? <Check size={20} strokeWidth={1.5} aria-hidden="true" /> : <StepIcon size={20} strokeWidth={1.5} aria-hidden="true" />}{step.label}</span>
                  <ChevronRight size={20} strokeWidth={1.5} aria-hidden="true" className="rd-flow__chevron" />
                </button>
              })}
            </div>
          </section>}
        </aside>
      </div>
    </>}

    {isTripOpen && leg === 'pickup' && <RiderReachScreen order={activeOrder} riderPos={riderPos} mode="pickup" onReached={() => setReachedPickup(true)} onBack={() => setIsTripMinimized(true)} error={error} />}
    {isTripOpen && leg === 'pick' && <RiderOrderScreen order={activeOrder} riderPos={riderPos} mode="pick" onConfirm={confirmPickedOrder} isConfirming={isUpdatingDelivery} onBack={() => setReachedPickup(false)} error={error} />}
    {isTripOpen && leg === 'reachDrop' && <RiderReachScreen order={activeOrder} riderPos={riderPos} mode="drop" onReached={() => setReachedDrop(true)} onBack={() => setIsTripMinimized(true)} error={error} />}
    {isTripOpen && leg === 'drop' && <RiderOrderScreen order={activeOrder} riderPos={riderPos} mode="drop" onConfirm={markDelivered} isConfirming={isUpdatingDelivery} onBack={() => setReachedDrop(false)} error={error} />}

    {isOfferOpen && <NewOrderCard key={offerId} order={nextAvailableOrder} riderPos={riderPos} radiusKm={pickupRadius.radiusKm} deadline={offerDeadline} onAccept={() => acceptOrder(offerId)} onDeny={() => denyOrder(offerId)} onBack={() => setMinimizedOfferId(offerId)} isAccepting={Boolean(acceptingId)} error={error} />}
  </main>
}

export default RiderDashboard
