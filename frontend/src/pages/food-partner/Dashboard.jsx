import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, MessageCircle, Star, MapPinOff, Phone, Power, Search, Bike } from 'lucide-react'
import { useRefreshOnReturn, useSocketEvent } from '../../config/live'
import api from '../../config/api'
import '../../styles/partner.css'
import '../../styles/dashboard.css'
import '../../styles/locationPrompt.css'
import '../../styles/reviews.css'
import LoadingState from '../../components/LoadingState'
import ReviewList from '../../components/ReviewList'
import StoriesManager from '../../components/partner/StoriesManager'

const EMPTY_STATS = { served: 0, revenue: 0 }
const SUPPORT_EMAIL = 'zomafeeds@gmail.com'
const HISTORY_LABEL = { 30: '30 days', 180: '6 months' }
const ACTIVE_STATUSES = ['pending', 'preparing', 'out_for_delivery']

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`
const formatRupees = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const formatCompact = value => {
  const number = Number(value || 0)
  if (number >= 100000) return `${(number / 100000).toFixed(1).replace(/\.0$/, '')}L`
  if (number >= 1000) return `${(number / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(number)
}
const timeAgo = value => {
  if (!value) return ''
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000))
  if (!Number.isFinite(seconds)) return ''
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

// Customer filter: matches name, email or phone (phone compared digits-only too).
const matchesCustomer = (order, query) => {
  if (!query) return true
  const user = order.user || {}
  const haystack = `${user.fullName || ''} ${user.email || ''} ${user.phone || ''}`.toLowerCase()
  if (haystack.includes(query)) return true
  const digits = query.replace(/\D/g, '')
  return digits.length >= 3 && String(user.phone || '').replace(/\D/g, '').includes(digits)
}

const Dashboard = () => {
  const [profile, setProfile] = useState(null)
  const [videos, setVideos] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [orderData, setOrderData] = useState({ today: [], yesterday: [], past: [], stats: { today: EMPTY_STATS, yesterday: EMPTY_STATS, last30Days: EMPTY_STATS } })
  const [historyDays, setHistoryDays] = useState(30)
  const [customerFilter, setCustomerFilter] = useState('')
  const [respondingId, setRespondingId] = useState('')
  const [rejectDraftId, setRejectDraftId] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [isSavingHours, setIsSavingHours] = useState(false)
  const [openingDraft, setOpeningDraft] = useState('09:00')
  const [closingDraft, setClosingDraft] = useState('22:00')
  const [activeComments, setActiveComments] = useState(null)
  const [panelTab, setPanelTab] = useState('comments')
  const [comments, setComments] = useState([])
  const [isCommentsLoading, setIsCommentsLoading] = useState(false)
  const [commentsError, setCommentsError] = useState('')

  const openComments = useCallback(async (video, tab = 'comments') => {
    setActiveComments(video)
    setPanelTab(tab)
    setCommentsError('')
    setIsCommentsLoading(true)
    try {
      const { data } = await api.get(`/api/comments/${video._id}`)
      setComments(data.comments || [])
    } catch (requestError) {
      setCommentsError(requestError.response?.data?.message || 'Could not load comments.')
    } finally {
      setIsCommentsLoading(false)
    }
  }, [])

  const loadProfile = useCallback(() => api.get('/api/food-partner/me').then(({ data }) => {
    const items = data.foodPartner.foodItems || []
    setProfile(data.foodPartner)
    setVideos(items)
    setOpeningDraft(data.foodPartner.openingTime || '09:00')
    setClosingDraft(data.foodPartner.closingTime || '22:00')
    // The comments / reviews aside always shows one dish (Stitch r_02) — start with the first.
    if (items.length > 0) openComments(items[0])
  }).catch(() => setError('Unable to load your dashboard.')).finally(() => setIsLoading(false)), [openComments])

  useEffect(() => { loadProfile() }, [loadProfile])

  const reloadIncoming = useCallback(() => api.get(`/api/orders/partner/incoming?days=${historyDays}`).then(({ data }) => setOrderData(data)).catch(() => {}), [historyDays])

  useEffect(() => {
    reloadIncoming()
    const interval = window.setInterval(reloadIncoming, 8000)
    return () => window.clearInterval(interval)
  }, [reloadIncoming])
  // Live: new paid orders, rider claims/pickups/deliveries, cancellations land instantly.
  useSocketEvent('order:changed', () => { reloadIncoming() })
  // Live: a new comment / review / rating refreshes the menu stats and the open comments panel
  // in place — hours being edited and the selected dish are left alone.
  const [reviewsKey, setReviewsKey] = useState(0)
  const refreshActivity = foodId => {
    api.get('/api/food-partner/me').then(({ data }) => {
      const items = data.foodPartner.foodItems || []
      setProfile(data.foodPartner)
      setVideos(items)
      setActiveComments(previous => previous ? items.find(item => item._id === previous._id) || previous : previous)
    }).catch(() => {})
    if (activeComments && (!foodId || foodId === activeComments._id)) {
      api.get(`/api/comments/${activeComments._id}`).then(({ data }) => setComments(data.comments || [])).catch(() => {})
      setReviewsKey(value => value + 1)
    }
  }
  useSocketEvent('partner:activity', change => refreshActivity(change?.foodId))
  useRefreshOnReturn(() => { reloadIncoming(); refreshActivity() })

  const respondToOrder = async (orderId, decision, reason) => {
    try {
      setRespondingId(orderId)
      await api.patch(`/api/orders/${orderId}/respond`, { decision, reason })
      setRejectDraftId('')
      setRejectReason('')
      reloadIncoming()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this order.')
    } finally {
      setRespondingId('')
    }
  }

  const advanceOrder = async orderId => {
    try {
      setRespondingId(orderId)
      await api.patch(`/api/orders/${orderId}/advance`)
      reloadIncoming()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this order.')
    } finally {
      setRespondingId('')
    }
  }

  const toggleOpen = async () => {
    try {
      setIsSavingHours(true)
      const { data } = await api.patch('/api/food-partner/me/hours', { isOpen: !profile.isOpen })
      setProfile(previous => ({ ...previous, ...data.foodPartner }))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update restaurant status.')
    } finally {
      setIsSavingHours(false)
    }
  }

  const saveHours = async event => {
    event.preventDefault()
    try {
      setIsSavingHours(true)
      const { data } = await api.patch('/api/food-partner/me/hours', { openingTime: openingDraft, closingTime: closingDraft })
      setProfile(previous => ({ ...previous, ...data.foodPartner }))
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update hours.')
    } finally {
      setIsSavingHours(false)
    }
  }

  const query = customerFilter.trim().toLowerCase()
  const buckets = useMemo(() => ({
    today: (orderData.today || []).filter(order => matchesCustomer(order, query)),
    yesterday: (orderData.yesterday || []).filter(order => matchesCustomer(order, query)),
    past: (orderData.past || []).filter(order => matchesCustomer(order, query)),
  }), [orderData, query])
  const activeToday = buckets.today.filter(order => ACTIVE_STATUSES.includes(order.status)).length

  const cardProps = order => ({
    order, respondingId, rejectDraftId, rejectReason,
    onSetRejectReason: setRejectReason,
    onStartReject: () => { setRejectDraftId(order._id); setRejectReason('') },
    onCancelReject: () => { setRejectDraftId(''); setRejectReason('') },
    onRespond: respondToOrder,
    onAdvance: advanceOrder,
  })

  const kitchenState = !profile?.isOpen ? 'closed' : profile?.isOpenNow === false ? 'outside' : 'open'
  const emptyText = text => query ? `No orders match “${customerFilter.trim()}”.` : text

  if (isLoading) return <div className="pd-page"><LoadingState label="Loading your dashboard..." /></div>

  return <div className="pd-page">
    {error && <p className="pd-error" role="alert">{error}</p>}

    {profile && !profile.location && <div className="location-reminder-banner pd-banner" role="status">
      <span><MapPinOff size={20} strokeWidth={1.5} aria-hidden="true" />Your restaurant isn't geolocated yet — nearby customers won't see you in their feed.</span>
      <Link to="/profile">Set address now</Link>
    </div>}

    <section className="pd-status-row" aria-label="Kitchen status and metrics">
      <div className={`pt-card pd-kitchen pd-kitchen--${kitchenState}`}>
        <div className="pd-kitchen__head">
          <div className="pd-kitchen__titles">
            <h1 className="pt-headline-md">Kitchen status</h1>
            <span className="pd-kitchen__state pt-label-lg">{kitchenState === 'closed' ? 'Closed' : kitchenState === 'outside' ? 'Closed — outside your hours' : 'Open for orders'}</span>
            <span className="pt-label-sm pt-muted">{kitchenState === 'closed' ? 'Customers will be told to check back later' : kitchenState === 'outside' ? `Orders open automatically at ${profile.openingTime}` : 'Customers can order right now'}</span>
          </div>
          <div className="pd-switch">
            <Power size={16} strokeWidth={1.5} aria-hidden="true" />
            <span className="pt-label-md">{profile?.isOpen ? 'Open' : 'Closed'}</span>
            <button type="button" className={`open-switch ${profile?.isOpen ? 'is-on' : ''}`} onClick={toggleOpen} disabled={isSavingHours} role="switch" aria-checked={Boolean(profile?.isOpen)} aria-label="Toggle restaurant open status" />
          </div>
        </div>
        <form className="pd-hours" onSubmit={saveHours}>
          <label className="pd-hours__field"><span className="pt-label-sm pt-muted">Opens</span><input className="pt-input pd-hours__input" type="time" value={openingDraft} onChange={event => setOpeningDraft(event.target.value)} /></label>
          <label className="pd-hours__field"><span className="pt-label-sm pt-muted">Closes</span><input className="pt-input pd-hours__input" type="time" value={closingDraft} onChange={event => setClosingDraft(event.target.value)} /></label>
          <button className="pt-btn pt-btn--primary pd-hours__save" type="submit" disabled={isSavingHours}>{isSavingHours ? 'Saving...' : 'Save hours'}</button>
        </form>
        <p className="pt-label-sm pt-muted pd-kitchen__note">Customers can order only while the switch is on and the time is between your opening and closing hours (closing earlier than opening means you're open past midnight).</p>
      </div>

      <div className="pd-stats">
        <StatCard label="Today" stats={orderData.stats?.today || EMPTY_STATS} highlight />
        <StatCard label="Yesterday" stats={orderData.stats?.yesterday || EMPTY_STATS} />
        <StatCard label="Last 30 days" stats={orderData.stats?.last30Days || EMPTY_STATS} />
      </div>
    </section>

    <section className="pd-board" aria-label="Orders board">
      <div className="pd-board__head">
        <div className="pd-board__titlebar">
          <h2 className="pt-title-lg">Order queue &amp; history</h2>
          <div className="pd-board__controls">
            <select className="pd-select pt-label-md" value={historyDays} onChange={event => {
              const value = event.target.value
              if (value === 'contact') { window.location.href = buildHistoryRequestMailto(profile); return }
              setHistoryDays(Number(value))
            }} aria-label="Choose order history range">
              <option value={30}>Last 30 days</option>
              <option value={180}>Last 6 months</option>
              <option value="contact">Up to 1 year — email us</option>
            </select>
            <label className="pd-filter">
              <Search size={16} strokeWidth={1.5} aria-hidden="true" />
              <input type="search" value={customerFilter} onChange={event => setCustomerFilter(event.target.value)} placeholder="Filter by customer..." aria-label="Filter orders by customer name, email or phone" />
            </label>
          </div>
        </div>
        <p className="pt-label-sm pt-muted">Need history older than 1 year? Email {SUPPORT_EMAIL} directly.</p>
      </div>

      <div className="pd-board__cols">
        <OrderColumn title="Today" badge={activeToday > 0 ? <span className="pt-pill pt-pill--primary">{activeToday} active</span> : <span className="pt-label-sm pt-muted pt-tabular">{plural(buckets.today.length, 'order')}</span>} orders={buckets.today} emptyText={emptyText('No orders yet today.')} cardProps={cardProps} />
        <OrderColumn title="Yesterday" badge={<span className="pt-label-sm pt-muted pt-tabular">{plural(buckets.yesterday.length, 'order')}</span>} orders={buckets.yesterday} emptyText={emptyText('No orders yesterday.')} cardProps={cardProps} />
        <OrderColumn title="Past" badge={<span className="pt-label-sm pt-muted">{HISTORY_LABEL[historyDays] || `${historyDays} days`}</span>} orders={buckets.past} emptyText={emptyText('No orders in this range.')} cardProps={cardProps} />
      </div>
    </section>

    <StoriesManager partner={profile} />

    <section className="pd-menu-row">
      <div className="pd-menu">
        <h2 className="pt-title-lg">Menu reels</h2>
        {videos.length > 0
          ? <div className="pd-menu__grid">{videos.map(video => <MenuTile key={video._id} video={video} isActive={activeComments?._id === video._id} onViewComments={openComments} />)}</div>
          : <div className="pt-card pd-empty"><p className="pt-muted">No menu reels yet — add your first item.</p><Link className="pt-btn pt-btn--primary" to="/create-food">New item</Link></div>}
      </div>

      {activeComments && <aside className="pt-card pd-aside" aria-label="Item comments and reviews">
        <h2 className="pd-aside__title">{activeComments.name}</h2>
        <div className="panel-tabs pd-aside__tabs" role="tablist">
          <button type="button" role="tab" aria-selected={panelTab === 'comments'} className={panelTab === 'comments' ? 'is-active' : ''} onClick={() => setPanelTab('comments')}>Comments ({isCommentsLoading ? activeComments.commentsCount || 0 : comments.length})</button>
          <button type="button" role="tab" aria-selected={panelTab === 'reviews'} className={panelTab === 'reviews' ? 'is-active' : ''} onClick={() => setPanelTab('reviews')}>Reviews ({activeComments.reviewCount || 0})</button>
        </div>
        <div className="pd-aside__list">
          {panelTab === 'reviews' ? <ReviewList key={`${activeComments._id}-${reviewsKey}`} foodId={activeComments._id} />
            : isCommentsLoading ? <p className="pt-muted pd-aside__state" role="status"><span className="loading-spinner" aria-hidden="true" />Loading comments...</p>
              : commentsError ? <p className="error-text" role="alert">{commentsError}</p>
                : comments.length === 0 ? <p className="pt-muted pd-aside__state">No comments yet.</p>
                  : comments.map(comment => <div className="pd-comment" key={comment._id}>
                    <div className="pd-comment__head"><span className="pt-label-md">{comment.user?.fullName || 'Customer'}</span><span className="pt-label-sm pt-muted">{timeAgo(comment.createdAt)}</span></div>
                    <p className="pd-comment__text">{comment.text}</p>
                  </div>)}
        </div>
        <p className="pt-label-sm pt-muted pd-aside__note">{panelTab === 'reviews' ? 'Reviews come from customers whose order was delivered.' : 'Read-only — only customers can post comments.'}</p>
      </aside>}
    </section>
  </div>
}

const buildHistoryRequestMailto = profile => {
  const subject = `Order history request (up to 1 year) — ${profile?.name || 'Restaurant'}`
  const body = [
    'Hi ZomaFeeds team,',
    '',
    'We would like to request order history older than 6 months (up to 1 year) for our account.',
    '',
    `Restaurant name: ${profile?.name || ''}`,
    `Partner ID: ${profile?._id || ''}`,
    `Registered email: ${profile?.email || ''}`,
    `Contact person: ${profile?.contactName || ''}`,
    `Phone: ${profile?.phone || ''}`,
    `Address: ${profile?.address || ''}`,
    '',
    'Thank you.'
  ].join('\n')
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

const StatCard = ({ label, stats, highlight }) => <article className="pt-card pd-stat">
  <span className="pt-label-md pt-muted">{label}</span>
  <strong className="pt-headline-md pt-tabular pd-stat__value">{formatRupees(stats.revenue)}</strong>
  <span className={`pt-label-md pt-tabular ${highlight && stats.served > 0 ? 'pd-stat__served--up' : 'pt-muted'}`}>{Number(stats.served || 0).toLocaleString('en-IN')} {stats.served === 1 ? 'order' : 'orders'}<span className="pd-stat__suffix"> served</span></span>
</article>

const OrderColumn = ({ title, badge, orders, emptyText, cardProps }) => <div className="pd-col">
  <div className="pd-col__head"><h3 className="pt-title-md">{title}</h3>{badge}</div>
  {orders.length === 0 ? <p className="pt-label-md pt-muted pd-col__empty">{emptyText}</p> : orders.map(order => <OrderCard key={order._id} {...cardProps(order)} />)}
</div>

const ORDER_PILL = {
  pending: ['Pending', 'warning'],
  preparing: ['Preparing', 'soft'],
  out_for_delivery: ['Out for delivery', 'primary'],
  delivered: ['Delivered', 'success'],
  cancelled: ['Rejected', 'error'],
}
const PAYMENT_METHOD_LABEL = { upi: 'UPI', card: 'Card', cod: 'Cash on delivery' }
const PAYMENT_STATUS_LABEL = { paid: 'Paid', unpaid: 'Unpaid', refunded: 'Refunded' }

const formatOrderTime = value => {
  if (!value) return ''
  const date = new Date(value)
  const isToday = date.toDateString() === new Date().toDateString()
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return isToday ? time : `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`
}

const OrderCard = ({ order, respondingId, rejectDraftId, rejectReason, onSetRejectReason, onStartReject, onCancelReject, onRespond, onAdvance }) => {
  const isBusy = respondingId === order._id
  const [pillLabel, pillTone] = ORDER_PILL[order.status] || [order.status, 'soft']
  const itemCount = (order.items || []).reduce((sum, item) => sum + item.quantity, 0)
  const isActive = ACTIVE_STATUSES.includes(order.status)
  return <article className={`pd-order ${isActive ? 'pd-order--active' : ''}`}>
    <div className="pd-order__title"><span className="pt-title-md">{(order.items || []).map(item => item.food?.name).filter(Boolean).join(', ') || 'Order'}</span><span className={`pt-pill pt-pill--${pillTone}`}>{pillLabel}</span></div>
    <p className="pd-order__customer pt-label-md">
      <span>{itemCount} item{itemCount === 1 ? '' : 's'} · {order.user?.fullName || 'Customer'}{order.user?.phone ? `, ${order.user.phone}` : ''}</span>
      {order.user?.phone && <a className="pd-call" href={`tel:${order.user.phone}`} aria-label="Call customer"><Phone size={12} strokeWidth={1.75} /></a>}
    </p>
    {order.address && <p className="pt-label-sm pt-muted pd-order__address">{order.address}</p>}
    <div className="pd-order__meta">
      <span className="pt-label-sm pt-muted pt-tabular">#{String(order._id).slice(-6).toUpperCase()} · {formatOrderTime(order.createdAt)}</span>
      <span className="pt-label-sm pt-tabular">{formatRupees(order.billBreakdown?.itemsTotal ?? order.total)} items · {formatRupees(order.total)} bill</span>
      <span className={`pd-pay pd-pay--${order.paymentStatus}`}>{PAYMENT_METHOD_LABEL[order.paymentMethod] || order.paymentMethod} · {PAYMENT_STATUS_LABEL[order.paymentStatus] || order.paymentStatus}</span>
    </div>
    {order.status === 'cancelled' && order.cancellationReason && <p className="pt-label-sm pt-muted pd-order__reason">Reason: {order.cancellationReason}</p>}
    {order.status === 'pending' ? (
      rejectDraftId === order._id ? <div className="pd-reject">
        <input className="pt-input" value={rejectReason} onChange={event => onSetRejectReason(event.target.value)} placeholder="Reason for rejecting" aria-label="Reason for rejecting" autoFocus />
        <div className="pd-order__actions">
          <button type="button" className="pt-btn pt-btn--soft" onClick={onCancelReject} disabled={isBusy}>Cancel</button>
          <button type="button" className="pt-btn pt-btn--danger" onClick={() => onRespond(order._id, 'reject', rejectReason)} disabled={isBusy || !rejectReason.trim()}>{isBusy ? 'Sending...' : 'Confirm reject'}</button>
        </div>
      </div>
        : <div className="pd-order__actions">
          <button type="button" className="pt-btn pt-btn--outline-danger" onClick={onStartReject} disabled={Boolean(respondingId)}>Reject</button>
          <button type="button" className="pt-btn pt-btn--primary" onClick={() => onRespond(order._id, 'accept')} disabled={Boolean(respondingId)}>{isBusy ? 'Accepting...' : 'Accept'}</button>
        </div>
    ) : order.status === 'preparing' || order.status === 'out_for_delivery' ? (
      order.rider
        ? <div className="pd-rider pt-label-md">
          <Bike size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>{order.riderStatus === 'assigned' ? `Rider ${order.rider.name} is heading here for pickup` : `Out for delivery with ${order.rider.name}`}</span>
          {order.rider.phone && <a className="pd-call" href={`tel:${order.rider.phone}`} aria-label="Call rider"><Phone size={12} strokeWidth={1.75} /></a>}
        </div>
        : <button type="button" className={`pt-btn pt-btn--block ${order.status === 'preparing' ? 'pt-btn--soft' : 'pt-btn--success'}`} onClick={() => onAdvance(order._id)} disabled={Boolean(respondingId)}>{isBusy ? 'Updating...' : order.status === 'preparing' ? 'Mark out for delivery' : 'Mark delivered'}</button>
    ) : null}
  </article>
}

const MenuTile = ({ video, isActive, onViewComments }) => {
  const isUnavailable = video.isAvailable === false
  return <Link className={`pt-card pd-tile ${isUnavailable ? 'is-unavailable' : ''} ${isActive ? 'is-active' : ''}`} to={`/manage-food/${video._id}`}>
    {video.mediaType === 'image' ? <img className="pd-tile__thumb" src={video.video} alt="" /> : <video className="pd-tile__thumb" src={video.video} muted playsInline preload="metadata" />}
    <div className="pd-tile__body">
      <div className="pd-tile__title"><span className="pt-title-md">{video.name}</span>{isUnavailable && <span className="pt-pill pt-pill--error">Unavailable</span>}</div>
      <span className={`pt-label-md pt-tabular ${isUnavailable ? 'pt-muted' : ''}`}>{formatRupees(video.price ?? 1)} · {video.category}</span>
      <div className="pd-tile__stats">
        <span className="pd-stat-pill" aria-label={`${video.likeCount || 0} likes`}><Heart size={12} strokeWidth={1.75} fill="currentColor" aria-hidden="true" />{formatCompact(video.likeCount)}</span>
        <button type="button" className="pd-stat-pill pd-stat-pill--btn" aria-label={`View ${video.commentsCount || 0} comments`} onClick={event => { event.preventDefault(); event.stopPropagation(); onViewComments(video, 'comments') }}><MessageCircle size={12} strokeWidth={1.75} aria-hidden="true" />{formatCompact(video.commentsCount)}</button>
        <button type="button" className="pd-stat-pill pd-stat-pill--btn pd-stat-pill--rating" aria-label={`View ${video.reviewCount || 0} reviews`} onClick={event => { event.preventDefault(); event.stopPropagation(); onViewComments(video, 'reviews') }}><Star size={12} strokeWidth={1.75} fill="currentColor" aria-hidden="true" />{video.averageRating || 0} ({video.reviewCount || 0})</button>
      </div>
    </div>
  </Link>
}

export default Dashboard
