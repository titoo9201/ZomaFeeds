import { useEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import '../styles/checkout-sheet.css'

// Full-screen task-flow sheet used by the cart's address (C-12) and payment (C-13) pickers.
// Mobile: centred title + subtitle, scrollable body, fixed footer CTA. Desktop: left-aligned
// Bricolage title with an optional right slot, footer hidden (the CTA lives in the body).
const CheckoutSheet = ({ label, title, desktopTitle, subtitle, headerRight, footer, onClose, className = '', children }) => {
  const backRef = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    backRef.current?.focus({ preventScroll: true })
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = event => { if (event.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKey) }
  }, [])

  return <div className={`cs-sheet ${className}`} role="dialog" aria-modal="true" aria-label={label}>
    <header className="cs-header">
      <div className="cs-header__inner">
        <button type="button" className="cs-back" onClick={onClose} aria-label="Back to cart" ref={backRef}><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
        <div className="cs-title">
          <h1><span className="cs-only-mobile">{title}</span><span className="cs-only-desktop">{desktopTitle || title}</span></h1>
          {subtitle && <span className="cs-subtitle cs-only-mobile">{subtitle}</span>}
        </div>
        <div className="cs-header__right">{headerRight}</div>
      </div>
    </header>
    <div className="cs-body">{children}</div>
    {footer && <footer className="cs-footer cs-only-mobile">{footer}</footer>}
  </div>
}

export default CheckoutSheet
