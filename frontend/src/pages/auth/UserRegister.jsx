import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../config/api';
import AuthShell, { AuthError, AuthFilePicker } from '../../components/AuthShell';
import AuthCredentialField from '../../components/AuthCredentialField';

const UserRegister = () => {

    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();

        const firstName = e.target.firstName.value;
        const lastName = e.target.lastName.value;
        const otp = e.target.otp?.value;
        const profilePicture = e.target.profilePicture.files[0];

        const formData = new FormData();
        formData.append('fullName', firstName + " " + lastName);
        formData.append('email', email);
        if (otp) formData.append('otp', otp);
        if (profilePicture) formData.append('profilePicture', profilePicture);

        try {
            setError('');
            setIsSubmitting(true);
            await api.post('/api/auth/user/register', formData);
            navigate('/home');
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'Registration failed. Please try again.');
        } finally {
            setIsSubmitting(false);
        }

    };

    return (
        <AuthShell titleId="user-register-title" title="Create your account" subtitle="Join to explore and enjoy delicious meals." mode="register" loginTo="/user/login" registerTo="/user/register">
            <form className="au-form" onSubmit={handleSubmit}>
                <div className="au-group">
                    <div className="au-grid">
                        <input className="au-input" id="firstName" name="firstName" placeholder="First name" aria-label="First name" autoComplete="given-name" required />
                        <input className="au-input" id="lastName" name="lastName" placeholder="Last name" aria-label="Last name" autoComplete="family-name" required />
                    </div>
                    <AuthFilePicker label="Upload profile photo (optional)" />
                </div>
                <div className="au-field">
                    <label className="au-label" htmlFor="email">Email</label>
                    <input className="au-input" id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <AuthCredentialField role="user" purpose="register" email={email} />
                <AuthError>{error}</AuthError>
                <button className="au-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Creating account...' : 'Sign Up'}</button>
            </form>
        </AuthShell>
    );
};

export default UserRegister;
