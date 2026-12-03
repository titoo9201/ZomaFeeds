import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Camera } from 'lucide-react'
import AuthClose from './AuthClose'
import BrandMark from './BrandMark'
import '../styles/auth-shared.css'

// Shared layout for the six auth pages (Stitch p_02_auth_login_signup_desktop_{light,dark}):
// desktop photo aside + form column (top bar, title, Create account / Sign in tabs, form, footer
// note). The tabs only switch between login and register of the SAME role — there is no role
// switch on auth pages.
const AuthShell = ({ titleId, title, subtitle, mode, loginTo, registerTo, children }) => <div className="au-page">
  <aside className="au-aside" aria-hidden="true">
    <img className="au-aside__img" src="/landing/phone-center.jpg" alt="" onError={event => event.currentTarget.remove()} />
    <span className="au-aside__scrim" />
    <span className="au-aside__brand"><BrandMark tone="dark" /></span>
    <div className="au-aside__copy">
      <h2>Watch the dish. Order in one tap.</h2>
      <p>One account system for hungry foodies, independent kitchens, and city riders.</p>
    </div>
  </aside>

  <main className="au-main">
    <AuthClose />
    <section className="au-card" aria-labelledby={titleId}>
      <div className="au-head">
        <h1 id={titleId} className="au-title">{title}</h1>
        <p className="au-subtitle">{subtitle}</p>
      </div>
      <nav className="au-tabs" aria-label="Create an account or sign in">
        <Link to={registerTo} state={{ internal: true }} replace className={`au-tab${mode === 'register' ? ' is-active' : ''}`} aria-current={mode === 'register' ? 'page' : undefined}>Create account</Link>
        <Link to={loginTo} state={{ internal: true }} replace className={`au-tab${mode === 'login' ? ' is-active' : ''}`} aria-current={mode === 'login' ? 'page' : undefined}>Sign in</Link>
      </nav>
      {children}
    </section>
    <footer className="au-footer">Demo auth — email OTP only, no passwords or real payments.</footer>
  </main>
</div>

// Inline error banner (alert-circle + message).
export const AuthError = ({ children }) => children ? <div className="au-error" role="alert">
  <AlertCircle size={16} strokeWidth={1.5} aria-hidden="true" />
  <span>{children}</span>
</div> : null

// Stitch's dashed "Upload … / Choose file" row wrapping a visually hidden file input, so forms can
// still read it via e.target[name].files.
export const AuthFilePicker = ({ name = 'profilePicture', label, accept = 'image/*' }) => {
  const [fileName, setFileName] = useState('')
  return <label className="au-file">
    <span className="au-file__lead">
      <Camera size={16} strokeWidth={1.5} aria-hidden="true" />
      <span className="au-file__text">{fileName || label}</span>
    </span>
    <span className="au-file__action">{fileName ? 'Change' : 'Choose file'}</span>
    <input className="au-sr-only" type="file" name={name} accept={accept} onChange={event => setFileName(event.target.files?.[0]?.name || '')} />
  </label>
}

export default AuthShell
