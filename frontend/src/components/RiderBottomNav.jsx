import { Link, NavLink, useLocation } from 'react-router-dom'
import { Bike, Map as MapIcon, Wallet, User } from 'lucide-react'
import '../styles/bottom-nav.css'
import '../styles/rider-shell.css'
import ThemeToggle from './ThemeToggle'
import { useSession } from './SessionContext'

// Stitch rd_01 / rd_08: Duty · Map · Earnings — header pills on desktop, bottom bar on mobile.
const items = [
  { to: '/rider/dashboard', label: 'Duty', Icon: Bike, end: true },
  { to: '/rider/map', label: 'Map', Icon: MapIcon },
  { to: '/rider/profile', label: 'Earnings', Icon: Wallet },
]

const initialsOf = name => String(name || 'R').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()

// Rider top bar: avatar, name and vehicle number; profile shortcut (mobile) / nav pills (desktop).
// The profile & earnings page has its own Stitch header (back · title · logout), so the bar hides there.
export const RiderTopBar = () => {
  const session = useSession()
  const location = useLocation()
  const rider = session?.account
  if (location.pathname.startsWith('/rider/profile')) return null
  return <header className="app-topbar rs-topbar">
    <div className="rs-topbar__inner">
      <Link to="/rider/dashboard" className="rs-identity" aria-label="Rider dashboard">
        {rider?.profilePicture ? <img className="rs-identity__avatar" src={rider.profilePicture} alt="" /> : <span className="rs-identity__avatar rs-identity__avatar--initials" aria-hidden="true">{initialsOf(rider?.name)}</span>}
        <span className="rs-identity__text">
          <span className="rs-identity__name">{rider?.name || 'Rider'}</span>
          <span className="rs-identity__sub">{rider?.vehicleNumber || 'Rider'}<span className="rd-only-desktop"> · Rider Console</span></span>
        </span>
      </Link>
      <nav className="rs-topbar__nav" aria-label="Rider navigation">
        {items.map(item => {
          const IconComponent = item.Icon
          return <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `rs-pill desktop-only${isActive ? ' is-active' : ''}`}>
            <IconComponent size={20} strokeWidth={1.5} aria-hidden="true" /><span>{item.label}</span>
          </NavLink>
        })}
        <ThemeToggle />
        <Link to="/rider/profile" className="rs-profile-btn mobile-only" aria-label="Rider profile"><User size={20} strokeWidth={1.5} aria-hidden="true" /></Link>
      </nav>
    </div>
  </header>
}

const RiderBottomNav = () => (
  <nav className="bottom-nav rs-bottom-nav" aria-label="Rider navigation">
    <ul className="rs-bottom-nav__inner">
      {items.map(item => {
        const IconComponent = item.Icon
        return <li key={item.to}>
          <NavLink to={item.to} end={item.end} className={({ isActive }) => `rs-bottom-nav__item${isActive ? ' is-active' : ''}`}>
            <IconComponent size={20} strokeWidth={1.5} aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        </li>
      })}
    </ul>
  </nav>
)

export default RiderBottomNav
