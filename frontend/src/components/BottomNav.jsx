import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { House, Clapperboard, Bookmark, ShoppingBag, Activity, User, Search, MapPin, ChevronDown, Bell } from 'lucide-react'
import '../styles/bottom-nav.css'
import { useUnreadNotifications } from '../config/notifications'
import ThemeToggle from './ThemeToggle'
import BrandMark from './BrandMark'
import { useSession } from './SessionContext'
import { getCartItemCount, getActiveOrderId, clearActiveOrderId, CART_EVENT } from '../config/cart'
import { refreshNotificationBadge } from '../config/notifications'
import { useSocketEvent } from '../config/live'
import { REELS_REFRESH_EVENT } from '../config/reelsRefresh'

// Cart count + in-progress order, shared by both bars. The 4th mobile slot is "Track" while an
// order is in progress, otherwise "Cart" (always shown, badge when it has items).
const useCartState = () => {
  const [cartCount, setCartCount] = useState(getCartItemCount)
  const [activeOrderId, setActiveOrderId] = useState(getActiveOrderId)
  useEffect(() => {
    const sync = () => { setCartCount(getCartItemCount()); setActiveOrderId(getActiveOrderId()) }
    window.addEventListener(CART_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener(CART_EVENT, sync); window.removeEventListener('storage', sync) }
  }, [])
  // Live: an order finishing while the customer is elsewhere removes the Track tab; any order
  // change can bring a notification (e.g. "picked up"), so the bell badge is refreshed too.
  useSocketEvent('order:changed', change => {
    if (['delivered', 'cancelled'].includes(change?.status) && change.orderId === getActiveOrderId()) clearActiveOrderId()
    refreshNotificationBadge()
  })
  useSocketEvent('notification:new', () => refreshNotificationBadge())
  return { cartCount, activeOrderId }
}

const useReelsTap = () => {
  const location = useLocation()
  return to => to === '/reels' && location.pathname === '/reels'
    ? () => window.dispatchEvent(new Event(REELS_REFRESH_EVENT))
    : undefined
}

// "Delivering to …" pill — opens the location picker on Home.
export const LocationPill = ({ className = '' }) => {
  const session = useSession()
  const label = session?.account?.locationLabel
  return <Link to="/home?location=1" className={`location-pill ${className}`.trim()} aria-label={label ? `Delivering to ${label}. Change location` : 'Set your delivery location'}>
    <MapPin size={16} strokeWidth={1.75} aria-hidden="true" />
    <span className="location-pill__text">{label || 'Set location'}</span>
    <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
  </Link>
}

export const NotificationBell = ({ className = '' }) => {
  const count = useUnreadNotifications()
  return <Link to="/user-profile#notifications" className={`icon-circle notification-bell ${className}`.trim()} aria-label={count ? `${count} unread notifications` : 'Notifications'}>
    <Bell size={20} strokeWidth={1.5} aria-hidden="true" />
    {count > 0 && <span className="notification-bell__badge tabular">{count > 9 ? '9+' : count}</span>}
  </Link>
}

// Desktop search: submits to Home (`/home?q=`), which owns the filtering.
const TopBarSearch = () => {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const location = useLocation()
  const [value, setValue] = useState(location.pathname === '/home' ? params.get('q') || '' : '')
  useEffect(() => { if (location.pathname === '/home') setValue(params.get('q') || '') }, [location.pathname, params])
  const submit = event => {
    event.preventDefault()
    navigate(value.trim() ? `/home?q=${encodeURIComponent(value.trim())}` : '/home')
  }
  return <form className="topbar-search" role="search" onSubmit={submit}>
    <Search size={16} strokeWidth={1.75} aria-hidden="true" />
    <input value={value} onChange={event => { setValue(event.target.value); if (location.pathname === '/home') navigate(event.target.value ? `/home?q=${encodeURIComponent(event.target.value)}` : '/home', { replace: true }) }} placeholder="Search dishes, reels, or kitchens..." aria-label="Search dishes, reels, or kitchens" />
  </form>
}

export const CustomerTopBar = () => {
  const { cartCount, activeOrderId } = useCartState()
  const reelsTap = useReelsTap()
  const pills = [
    { to: '/home', label: 'Home', Icon: House, end: true },
    { to: '/reels', label: 'Reels', Icon: Clapperboard },
    { to: '/saved', label: 'Saved', Icon: Bookmark },
    activeOrderId
      ? { to: `/payment/${activeOrderId}`, label: 'Track', Icon: Activity }
      : { to: '/cart', label: cartCount ? `Cart (${cartCount})` : 'Cart', Icon: ShoppingBag }
  ]
  return <header className="app-topbar app-topbar--customer">
    <div className="app-topbar__inner app-topbar__inner--wide">
      <div className="app-topbar__left">
        <Link to="/home" className="app-topbar__brand" aria-label="ZomaFeeds home"><BrandMark /></Link>
        <LocationPill />
      </div>
      <TopBarSearch />
      <nav className="app-topbar__nav" aria-label="Primary navigation">
        {pills.map(item => {
          const IconComponent = item.Icon
          return <NavLink key={item.to} to={item.to} end={item.end} onClick={reelsTap(item.to)} className={({ isActive }) => `nav-pill ${isActive ? 'is-active' : ''}`}>
            <IconComponent size={16} strokeWidth={1.5} aria-hidden="true" /><span>{item.label}</span>
          </NavLink>
        })}
        <NotificationBell />
        <NavLink to="/user-profile" className={({ isActive }) => `icon-circle ${isActive ? 'is-active' : ''}`} aria-label="Profile"><User size={20} strokeWidth={1.5} aria-hidden="true" /></NavLink>
        <ThemeToggle />
      </nav>
    </div>
  </header>
}

const BottomNav = () => {
  const { cartCount, activeOrderId } = useCartState()
  const reelsTap = useReelsTap()
  const location = useLocation()
  const isOverVideo = location.pathname === '/reels' || location.pathname === '/saved'
  const items = [
    { to: '/home', label: 'Home', Icon: House, end: true },
    { to: '/saved', label: 'Saved', Icon: Bookmark },
    { to: '/reels', label: 'Reels', Icon: Clapperboard },
    activeOrderId ? { to: `/payment/${activeOrderId}`, label: 'Track', Icon: Activity } : { to: '/cart', label: 'Cart', Icon: ShoppingBag, badge: cartCount },
    { to: '/user-profile', label: 'Profile', Icon: User }
  ]
  return <nav className={`bottom-nav ${isOverVideo ? 'bottom-nav--video' : ''}`} aria-label="Primary navigation">
    <div className="bottom-nav__inner" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map(item => {
        const IconComponent = item.Icon
        return <NavLink key={item.label} to={item.to} end={item.end} onClick={reelsTap(item.to)} className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}>
          <span className="bottom-nav__icon">
            <IconComponent size={20} strokeWidth={1.5} aria-hidden="true" />
            {item.badge > 0 && <span className="bottom-nav__badge tabular">{item.badge}</span>}
          </span>
          <span className="bottom-nav__label">{item.label}</span>
        </NavLink>
      })}
    </div>
  </nav>
}

export default BottomNav
