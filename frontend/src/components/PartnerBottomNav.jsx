import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Store, Plus, Settings, ArrowLeft } from 'lucide-react'
import '../styles/bottom-nav.css'
import '../styles/partner.css'
import ThemeToggle from './ThemeToggle'
import { useSession } from './SessionContext'

const items = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard, end: true },
  { to: '/create-food', label: 'New item', Icon: Plus },
  { to: '/profile', label: 'Profile', Icon: Store },
]

// Routes that render their own Stitch sub-page header (back · title · action) instead of the top bar.
const SUB_PAGE_ROUTES = ['/profile']

// Partner top bar (Stitch r_02): store circle + restaurant name + sub-line · "New item" pill ·
// settings (→ kitchen profile) · theme toggle.
export const PartnerTopBar = () => {
  const session = useSession()
  const { pathname } = useLocation()
  if (SUB_PAGE_ROUTES.includes(pathname)) return null
  const name = session?.account?.name || 'Your restaurant'
  return <header className="app-topbar pt-topbar">
    <div className="pt-topbar__inner">
      <Link to="/dashboard" className="pt-topbar__brand" aria-label="Partner dashboard">
        <span className="pt-topbar__icon" aria-hidden="true"><Store size={16} strokeWidth={1.5} /></span>
        <span className="pt-topbar__text">
          <span className="pt-topbar__name">{name}</span>
          <span className="pt-topbar__sub">Partner console</span>
        </span>
      </Link>
      <nav className="pt-topbar__nav" aria-label="Partner navigation">
        <Link to="/create-food" className="pt-btn pt-btn--primary pt-topbar__new desktop-only"><Plus size={16} strokeWidth={1.5} aria-hidden="true" /><span>New item</span></Link>
        <Link to="/profile" className="pt-icon-btn" aria-label="Kitchen profile"><Settings size={20} strokeWidth={1.5} aria-hidden="true" /></Link>
        <ThemeToggle />
      </nav>
    </div>
  </header>
}

// Sub-page header (Stitch r_05/r_07/r_08): round back button · centred title · optional right slot.
export const PartnerSubHeader = ({ title, backTo = '/dashboard', right }) => {
  const navigate = useNavigate()
  return <header className="pt-subheader">
    <div className="pt-subheader__inner">
      <button type="button" className="pt-icon-btn" onClick={() => navigate(backTo)} aria-label="Back to dashboard"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
      <h1 className="pt-subheader__title">{title}</h1>
      <div className="pt-subheader__right">{right || <span className="pt-subheader__spacer" aria-hidden="true" />}</div>
    </div>
  </header>
}

const PartnerBottomNav = () => (
  <nav className="bottom-nav bottom-nav--pills pt-bottom-nav" aria-label="Partner navigation">
    <div className="bottom-nav__inner" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map(item => {
        const IconComponent = item.Icon
        return <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}>
          <span className="bottom-nav__icon"><IconComponent size={20} strokeWidth={1.5} aria-hidden="true" /></span>
          <span className="bottom-nav__label">{item.label}</span>
        </NavLink>
      })}
    </div>
  </nav>
)

export default PartnerBottomNav
