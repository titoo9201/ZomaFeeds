import { Clapperboard } from 'lucide-react'
import '../styles/bottom-nav.css'

// App logo. The default "ZomaFeeds" mark uses the brand logo images — a light-theme and a
// dark-theme version, switched by the current theme (or forced with `tone` on surfaces that are
// always dark, e.g. the auth side panel). Passing an `icon`/`label` (partner top bar) renders the
// compact red-circle icon + text variant instead.
const BrandMark = ({ showWordmark = true, icon, label = 'ZomaFeeds', subLabel, tone }) => {
  if (!icon && label === 'ZomaFeeds' && !subLabel) {
    return <span className={`brand-logo ${tone ? `brand-logo--${tone}` : ''}`} role="img" aria-label="ZomaFeeds">
      <img className="brand-logo__img brand-logo__img--light" src="/logo-light.png" alt="" width="180" height="48" />
      <img className="brand-logo__img brand-logo__img--dark" src="/logo-dark.png" alt="" width="181" height="48" />
    </span>
  }
  const IconComponent = icon || Clapperboard
  return <span className="brand-mark">
    <span className="brand-mark__icon" aria-hidden="true"><IconComponent size={16} strokeWidth={1.75} /></span>
    {showWordmark && <span className="brand-mark__text">
      <span className="brand-mark__name">{label}</span>
      {subLabel && <span className="brand-mark__sub">{subLabel}</span>}
    </span>}
  </span>
}

export default BrandMark
