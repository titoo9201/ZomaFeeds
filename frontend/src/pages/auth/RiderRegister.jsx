import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../config/api';
import AuthShell, { AuthError, AuthFilePicker } from '../../components/AuthShell';
import AuthCredentialField from '../../components/AuthCredentialField';

const RiderRegister = () => {

  const navigate = useNavigate()
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const name = e.target.name.value;
    const phone = e.target.phone.value;
    const vehicleNumber = e.target.vehicleNumber.value.toUpperCase();
    const otp = e.target.otp?.value;
    const profilePicture = e.target.profilePicture.files[0];

    const formData = new FormData();
    formData.append('name', name);
    formData.append('phone', phone);
    formData.append('vehicleNumber', vehicleNumber);
    formData.append('email', email);
    if (otp) formData.append('otp', otp);
    if (profilePicture) formData.append('profilePicture', profilePicture);

    try {
      setError('');
      setIsSubmitting(true);
      await api.post('/api/rider/register', formData);
      navigate('/rider/dashboard');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell titleId="rider-register-title" title="Rider sign up" subtitle="Start delivering with ZomaFeeds." mode="register" loginTo="/rider/login" registerTo="/rider/register">
      <form className="au-form" onSubmit={handleSubmit}>
        <div className="au-group">
          <input className="au-input" id="name" name="name" placeholder="Full name" aria-label="Full name" autoComplete="name" required />
          <div className="au-grid">
            <input className="au-input" id="phone" name="phone" type="tel" placeholder="Phone number" aria-label="Phone number" autoComplete="tel" required />
            <input className="au-input au-input--upper" id="vehicleNumber" name="vehicleNumber" placeholder="Vehicle number (e.g. DL01AB1234)" aria-label="Vehicle number" required />
          </div>
          <AuthFilePicker label="Upload profile photo (optional)" />
        </div>
        <div className="au-field">
          <label className="au-label" htmlFor="email">Email</label>
          <input className="au-input" id="email" name="email" type="email" placeholder="rider@example.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <AuthCredentialField role="rider" purpose="register" email={email} />
        <AuthError>{error}</AuthError>
        <button className="au-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Creating account...' : 'Create Rider Account'}</button>
      </form>
    </AuthShell>
  );
};

export default RiderRegister;
