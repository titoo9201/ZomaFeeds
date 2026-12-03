import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../config/api';
import AuthShell, { AuthError } from '../../components/AuthShell';
import AuthCredentialField from '../../components/AuthCredentialField';

const RiderLogin = () => {

  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const otp = e.target.otp?.value;

    try {
      setError('');
      setIsSubmitting(true);
      await api.post('/api/rider/login', { email, otp });
      navigate('/rider/dashboard');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Login failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell titleId="rider-login-title" title="Rider login" subtitle="Sign in to start accepting deliveries." mode="login" loginTo="/rider/login" registerTo="/rider/register">
      <form className="au-form" onSubmit={handleSubmit}>
        <div className="au-field">
          <label className="au-label" htmlFor="email">Email</label>
          <input className="au-input" id="email" name="email" type="email" placeholder="rider@example.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <AuthCredentialField role="rider" purpose="login" email={email} />
        <AuthError>{error}</AuthError>
        <button className="au-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Signing in...' : 'Sign In'}</button>
      </form>
    </AuthShell>
  );
};

export default RiderLogin;
