import { useState } from 'react'
import api from '../config/api'
import { AuthError } from './AuthShell'

// Sign-in and sign-up are email-OTP only for every role — there are no passwords.
// Stitch p_02 OTP block: label, 4-digit Bricolage input + dark "Get OTP" button, helper line.
const AuthCredentialField = ({ role, purpose, email }) => {
  const [isSendingOtp, setIsSendingOtp] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [otpError, setOtpError] = useState('')

  const sendOtp = async () => {
    setOtpError('')
    if (!email) { setOtpError('Enter your email first.'); return }
    try {
      setIsSendingOtp(true)
      await api.post('/api/auth/otp/request', { email, role, purpose })
      setOtpSent(true)
    } catch (requestError) {
      setOtpError(requestError.response?.data?.message || 'Could not send the OTP. Please try again.')
    } finally {
      setIsSendingOtp(false)
    }
  }

  return <div className="au-field">
    <label className="au-label" htmlFor="otp">4-digit code</label>
    <div className="au-otp">
      <input className="au-input au-otp__input" id="otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4}" maxLength={4} placeholder="1234" required />
      <button className="au-otp__btn" type="button" onClick={sendOtp} disabled={isSendingOtp || !email}>{isSendingOtp ? 'Sending...' : otpSent ? 'Resend' : 'Get OTP'}</button>
    </div>
    {otpSent && !otpError && <p className="au-helper" aria-live="polite">Code sent to {email} — expires in 5 minutes.</p>}
    {!otpSent && !otpError && <p className="au-helper">We'll email you a 4-digit code — no password needed.</p>}
    <AuthError>{otpError}</AuthError>
  </div>
}

export default AuthCredentialField
