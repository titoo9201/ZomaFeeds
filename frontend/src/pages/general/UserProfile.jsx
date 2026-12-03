import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Camera, LogOut, Pencil } from 'lucide-react'
import ThemeToggle from '../../components/ThemeToggle'
import { useRefreshOnReturn, useSocketEvent } from '../../config/live'
import api from '../../config/api'
import '../../styles/customer-profile.css'
import LoadingState from '../../components/LoadingState'
import SavedAddresses from '../../components/SavedAddresses'
import { addToCart, clearCart, clearActiveOrderId } from '../../config/cart'
import { refreshNotificationBadge } from '../../config/notifications'

const ORDER_STATUS_LABEL = { pending: 'Waiting', preparing: 'Preparing', out_for_delivery: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled' }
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

const initialsOf = name => (name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U'
const shortOrderId = id => String(id || '').slice(-6).toUpperCase()
const formatRupees = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const formatDate = value => {
  if (!value) return ''
  const date = new Date(value)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), hour: 'numeric', minute: '2-digit' })
}

const timeAgo = value => {
  if (!value) return ''
  const seconds = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000)
  if (seconds < 60) return 'Just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d ago`
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

const UserProfile = () => {
  const [profile, setProfile] = useState(null)
  const [orders, setOrders] = useState([])
  const [notifications, setNotifications] = useState([])
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editPicture, setEditPicture] = useState(null)
  const [editPreview, setEditPreview] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [editError, setEditError] = useState('')
  const [editSaved, setEditSaved] = useState(false)
  const [reorderConfirm, setReorderConfirm] = useState(null)
  const [isMarkingAll, setIsMarkingAll] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const isDesktop = useIsDesktop()

  const resetForm = user => {
    setEditName(user?.fullName || '')
    setEditEmail(user?.email || '')
    setEditPhone(user?.phone || '')
    setEditPicture(null)
    setEditError('')
  }

  useEffect(() => {
    Promise.all([api.get('/api/auth/user/profile'), api.get('/api/orders/my'), api.get('/api/notifications/my')])
      .then(([profileResponse, ordersResponse, notificationsResponse]) => {
        setProfile(profileResponse.data.user)
        resetForm(profileResponse.data.user)
        setOrders(ordersResponse.data.orders)
        setNotifications(notificationsResponse.data.notifications)
      })
      .catch(() => setError('Unable to load your profile.'))
      .finally(() => setIsLoading(false))
  }, [])

  // Live: order status + new notifications without a reload.
  const reloadActivity = () => Promise.all([api.get('/api/orders/my'), api.get('/api/notifications/my')])
    .then(([ordersResponse, notificationsResponse]) => { setOrders(ordersResponse.data.orders); setNotifications(notificationsResponse.data.notifications) })
    .catch(() => {})
  useSocketEvent('order:changed', reloadActivity)
  useSocketEvent('notification:new', reloadActivity)
  useRefreshOnReturn(reloadActivity)

  // The bell links to /user-profile#notifications — scroll there once the page has content.
  useEffect(() => {
    if (isLoading || location.hash !== '#notifications') return
    window.requestAnimationFrame(() => document.getElementById('notifications')?.scrollIntoView({ block: 'start' }))
  }, [isLoading, location.hash])

  useEffect(() => {
    if (!editPicture) { setEditPreview(''); return }
    const url = URL.createObjectURL(editPicture)
    setEditPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [editPicture])

  const logout = async () => {
    try { setIsLoggingOut(true); await api.get('/api/auth/user/logout'); clearCart(); clearActiveOrderId(); navigate('/', { replace: true }) } catch { setError('Unable to log out right now.'); setIsLoggingOut(false) }
  }

  const markNotificationRead = async notificationId => {
    setNotifications(previous => previous.map(item => item._id === notificationId ? { ...item, read: true } : item))
    try { await api.patch(`/api/notifications/${notificationId}/read`) } catch (err) { void err }
    refreshNotificationBadge()
  }

  const markAllRead = async () => {
    try {
      setIsMarkingAll(true)
      await api.patch('/api/notifications/read-all')
      setNotifications(previous => previous.map(item => ({ ...item, read: true })))
    } catch {
      setError('Could not mark notifications as read.')
    } finally {
      setIsMarkingAll(false)
      refreshNotificationBadge()
    }
  }

  const isDirty = Boolean(profile) && (editName !== (profile.fullName || '') || editEmail !== (profile.email || '') || editPhone !== (profile.phone || '') || Boolean(editPicture))

  const saveProfile = async event => {
    event.preventDefault()
    try {
      setIsSaving(true)
      setEditError('')
      setEditSaved(false)
      const formData = new FormData()
      formData.append('fullName', editName)
      formData.append('email', editEmail)
      formData.append('phone', editPhone)
      if (editPicture) formData.append('profilePicture', editPicture)
      const { data } = await api.patch('/api/auth/user/profile', formData)
      setProfile(data.user)
      resetForm(data.user)
      setIsEditing(false)
      setEditSaved(true)
    } catch (requestError) {
      setEditError(requestError.response?.data?.message || 'Could not save changes.')
    } finally {
      setIsSaving(false)
    }
  }

  const reorder = (order, force = false) => {
    const items = (order.items || []).filter(item => item.food?._id)
    if (items.length === 0) { setError('These dishes are no longer available to reorder.'); return }
    const partner = items[0].food.foodPartner
    const toCartItem = item => ({ foodId: item.food._id, name: item.food.name, price: item.food.price, quantity: item.quantity, foodPartnerId: partner?._id || partner, foodPartnerName: partner?.name || '' })
    const first = addToCart(toCartItem(items[0]), { force })
    if (first.needsConfirmation) { setReorderConfirm({ order, previousRestaurantName: first.previousRestaurantName }); return }
    items.slice(1).forEach(item => addToCart(toCartItem(item)))
    setReorderConfirm(null)
    navigate('/cart')
  }

  const unreadCount = useMemo(() => notifications.filter(item => !item.read).length, [notifications])
  const visibleNotifications = notifications.slice(0, 20)
  const avatarSrc = editPreview || profile?.profilePicture

  const header = isDesktop
    ? <header className="cp-header">
      <div className="cp-header__inner">
        <button type="button" className="cp-icon-btn" onClick={() => navigate('/home')} aria-label="Back to Home"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
        <h1>My profile</h1>
        <button type="button" className="cp-logout-pill" onClick={logout} disabled={isLoggingOut}><LogOut size={16} strokeWidth={1.5} aria-hidden="true" />{isLoggingOut ? 'Logging out...' : 'Logout'}</button>
      </div>
    </header>
    : <header className="cp-header">
      <div className="cp-header__inner">
        <h1>Profile</h1>
        <ThemeToggle />
      </div>
    </header>

  if (isLoading) return <main className="cp-page">{header}<LoadingState label="Loading your profile..." /></main>

  const showForm = !isDesktop || isEditing
  const accountCard = <section className={`cp-card cp-account ${isEditing ? 'is-editing' : ''}`} aria-label="Account details">
    <div className="cp-account__who">
      <label className="cp-avatar" htmlFor="editPicture" title="Change profile photo">
        {avatarSrc ? <img src={avatarSrc} alt="" /> : <span aria-hidden="true">{initialsOf(profile?.fullName)}</span>}
        {showForm && <span className="cp-avatar__cam" aria-hidden="true"><Camera size={14} strokeWidth={1.5} /></span>}
        <span className="cp-sr">Change profile photo</span>
      </label>
      <div className="cp-account__text">
        <h2>{profile?.fullName || 'Your profile'}</h2>
        <span>{isDesktop ? profile?.email : (profile?.phone || profile?.email)}</span>
      </div>
      {isDesktop && !isEditing && <button type="button" className="cp-pill" onClick={() => { resetForm(profile); setEditSaved(false); setIsEditing(true) }}><Pencil size={14} strokeWidth={1.5} aria-hidden="true" />Edit</button>}
    </div>

    {showForm && <form className="cp-form" onSubmit={saveProfile}>
      <input id="editPicture" className="cp-sr" type="file" accept="image/*" onChange={event => setEditPicture(event.target.files?.[0] || null)} />
      <input className="cp-input" type="text" value={editName} onChange={event => setEditName(event.target.value)} aria-label="Full name" placeholder="Full name" autoComplete="name" required />
      <input className="cp-input" type="email" value={editEmail} onChange={event => setEditEmail(event.target.value)} aria-label="Email address" placeholder="Email address" autoComplete="email" required />
      <input className="cp-input" type="tel" value={editPhone} onChange={event => setEditPhone(event.target.value)} aria-label="Phone (so your delivery partner can reach you)" placeholder="Phone · so your delivery partner can reach you" autoComplete="tel" />
      {editPicture && <p className="cp-hint">New photo selected: {editPicture.name}</p>}
      {editError && <p className="error-text" role="alert">{editError}</p>}
      {editSaved && !isDirty && <p className="cp-hint cp-hint--ok" role="status">Profile saved.</p>}
      <div className="cp-form__actions">
        {isDesktop && <button type="button" className="cp-pill" onClick={() => { resetForm(profile); setIsEditing(false) }} disabled={isSaving}>Cancel</button>}
        <button className="cp-primary" type="submit" disabled={isSaving || !isDirty}>{isSaving ? 'Saving...' : 'Save profile'}</button>
      </div>
    </form>}
  </section>

  const notificationsSection = <section className="cp-section cp-section--notifications" id="notifications" aria-labelledby="cp-notifications-title">
    <div className="cp-section__head">
      <div className="cp-section__title">
        <h2 id="cp-notifications-title">Notifications</h2>
        {unreadCount > 0 && <span className="cp-count">{unreadCount} unread</span>}
      </div>
      {unreadCount > 0 && <button type="button" className="cp-link" onClick={markAllRead} disabled={isMarkingAll}>{isMarkingAll ? 'Marking...' : 'Mark all read'}</button>}
    </div>
    <div className="cp-section__body cp-notes">
      {visibleNotifications.length === 0
        ? <p className="cp-empty">You're all caught up — order updates and restaurant news will show up here.</p>
        : visibleNotifications.map(item => {
          const content = <>
            <span className={`cp-note__dot ${item.read ? '' : 'is-unread'}`} aria-hidden="true" />
            <span className="cp-note__text">
              <span className="cp-note__message">{item.message}</span>
              <span className="cp-note__time">{timeAgo(item.createdAt)}</span>
            </span>
          </>
          return item.read
            ? <div className="cp-note is-read" key={item._id}>{content}</div>
            : <button type="button" className="cp-note" key={item._id} onClick={() => markNotificationRead(item._id)} aria-label={`${item.message} — mark as read`}>{content}</button>
        })}
    </div>
  </section>

  const addressesSection = <section className="cp-section cp-section--addresses" aria-labelledby="cp-addresses-title">
    <div className="cp-section__head"><h2 id="cp-addresses-title">Saved addresses</h2></div>
    <div className="cp-section__body cp-addresses"><SavedAddresses showDelete /></div>
  </section>

  const ordersSection = <section className="cp-section cp-section--orders" aria-labelledby="cp-orders-title">
    <div className="cp-section__head">
      <h2 id="cp-orders-title">Order history</h2>
      <span className="cp-meta">{orders.length} {orders.length === 1 ? 'order' : 'orders'}</span>
    </div>
    <div className="cp-orders">
      {orders.length === 0 ? <p className="cp-empty cp-card">Your orders will appear here.</p> : orders.map(order => {
        const restaurant = order.items?.[0]?.food?.foodPartner
        const items = (order.items || []).filter(item => item.food?.name).map(item => `${item.quantity}× ${item.food.name}`).join(', ') || 'Food order'
        const tone = order.status === 'delivered' ? 'success' : order.status === 'cancelled' ? 'error' : 'primary'
        return <article className="cp-order" key={order._id}>
          <div className="cp-order__main">
            <div className="cp-order__head">
              <h3>{restaurant?.name || 'Restaurant'}<span className="cp-order__code"> · #{shortOrderId(order._id)}</span></h3>
              <span className={`cp-status cp-status--${tone}`}>{ORDER_STATUS_LABEL[order.status] || order.status}</span>
            </div>
            <div className="cp-order__line">
              <span className="cp-order__items">{items}</span>
              <span className="cp-order__total">{formatRupees(order.total)}</span>
            </div>
            {order.status === 'cancelled' && order.cancellationReason && <p className="cp-order__reason">Rejected: {order.cancellationReason}</p>}
          </div>
          <div className="cp-order__foot">
          <span className="cp-order__date">{formatDate(order.createdAt)}{order.paymentMethod ? ` · ${order.paymentMethod.toUpperCase()}` : ''}</span>
          <div className="cp-order__actions">
            <button type="button" className="cp-pill cp-pill--surface" onClick={() => navigate(`/payment/${order._id}`)}>Track</button>
            <button type="button" className="cp-primary cp-primary--sm" onClick={() => reorder(order)}>Reorder</button>
          </div>
          </div>
        </article>
      })}
    </div>
  </section>

  const reorderDialog = reorderConfirm && <div className="cp-dialog-backdrop" role="presentation" onClick={() => setReorderConfirm(null)}>
    <div className="cp-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cp-replace-title" onClick={event => event.stopPropagation()}>
      <h2 id="cp-replace-title">Replace your cart?</h2>
      <p>Your cart has items from {reorderConfirm.previousRestaurantName || 'another restaurant'}. Reordering will replace them with this order's dishes.</p>
      <div className="cp-dialog__actions">
        <button type="button" className="cp-pill" onClick={() => setReorderConfirm(null)}>Keep cart</button>
        <button type="button" className="cp-primary" onClick={() => reorder(reorderConfirm.order, true)}>Replace cart</button>
      </div>
    </div>
  </div>

  return <main className="cp-page">
    {header}
    {error && <p className="error-text cp-error" role="alert">{error}</p>}
    {isDesktop
      ? <div className="cp-grid">
        <aside className="cp-grid__aside">{accountCard}{addressesSection}</aside>
        <div className="cp-grid__main">{notificationsSection}{ordersSection}</div>
      </div>
      : <div className="cp-stack">
        {accountCard}
        {notificationsSection}
        {addressesSection}
        {ordersSection}
        <button type="button" className="cp-logout" onClick={logout} disabled={isLoggingOut}><LogOut size={18} strokeWidth={1.5} aria-hidden="true" />{isLoggingOut ? 'Logging out...' : 'Log out'}</button>
      </div>}
    {reorderDialog}
  </main>
}

export default UserProfile
