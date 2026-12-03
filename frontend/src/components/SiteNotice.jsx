import { useState } from 'react'
import '../styles/site-notice.css'

// First-visit notice about cookies. File and class names deliberately avoid "cookie"/"consent":
// browser ad/cookie-banner blockers (e.g. Brave Shields) block files and hide elements whose
// names match those words, which in dev mode blanks the whole app.
const NOTICE_KEY = 'zomafeeds_cookie_consent'

const hasAccepted = () => {
  try { return window.localStorage.getItem(NOTICE_KEY) === 'true' } catch { return false }
}

const SiteNotice = () => {
  const [isVisible, setIsVisible] = useState(() => !hasAccepted())

  const accept = () => {
    try { window.localStorage.setItem(NOTICE_KEY, 'true') } catch (err) { void err }
    setIsVisible(false)
  }

  if (!isVisible) return null

  return <div className="zf-notice" role="dialog" aria-label="Site notice">
    <p className="zf-notice__text">We use cookies to improve your experience and keep you logged in.</p>
    <button type="button" className="zf-notice__accept" onClick={accept}>Accept</button>
  </div>
}

export default SiteNotice
