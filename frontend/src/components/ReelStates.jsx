import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, X, WifiOff } from 'lucide-react'
import LoadingState from './LoadingState'

// C-05 mobile header: glass back · centred title · close (to Home). Hidden on desktop, where the
// customer top bar already carries navigation (Stitch c_04 desktop has no page header).
export const ReelHeader = ({ title }) => {
  const navigate = useNavigate()
  return <header className="rl-head">
    <button type="button" className="rl-glass-btn" onClick={() => navigate(-1)} aria-label="Go back"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
    <span className="rl-head__title">{title}</span>
    <button type="button" className="rl-glass-btn" onClick={() => navigate('/home')} aria-label="Close"><X size={20} strokeWidth={1.5} aria-hidden="true" /></button>
  </header>
}

// Loading / empty / error / no-nearby screens share the page chrome but sit on the theme background.
export const ReelStatePage = ({ title, children }) => <div className="rl-page rl-page--state">
  <ReelHeader title={title} />
  <div className="rl-state">{children}</div>
</div>

export const ReelLoading = ({ title, label }) => <ReelStatePage title={title}><LoadingState label={label} /></ReelStatePage>

// C-02 empty card: icon · label · red link.
export const ReelEmptyCard = ({ icon: Icon, title, text, actionLabel, actionTo }) => <div className="rl-empty">
  {Icon && <Icon size={24} strokeWidth={1.5} aria-hidden="true" />}
  <strong>{title}</strong>
  {text && <p>{text}</p>}
  {actionLabel && actionTo && <Link to={actionTo}>{actionLabel}</Link>}
</div>

// C-02 error card with Retry.
export const ReelErrorCard = ({ message, onRetry }) => <div className="rl-error" role="alert">
  <span className="rl-error__msg"><WifiOff size={20} strokeWidth={1.5} aria-hidden="true" /><span>{message}</span></span>
  {onRetry && <button type="button" onClick={onRetry}>Retry</button>}
</div>

// Transient action errors (like / save failed) float over the reel instead of pushing it down.
export const ReelToast = ({ message }) => message ? <p className="rl-toast" role="alert">{message}</p> : null
