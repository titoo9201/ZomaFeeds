import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../config/api';
import AuthShell, { AuthError, AuthFilePicker } from '../../components/AuthShell';
import AuthCredentialField from '../../components/AuthCredentialField';
import AddressFields from '../../components/AddressFields';
import { EMPTY_ADDRESS } from '../../config/address';
import { CUISINES, MAX_CUISINES } from '../../config/cuisines';

const RESTAURANT_TYPES = [
  { value: 'Veg', dot: 'veg' },
  { value: 'Non-Veg', dot: 'non-veg' },
  { value: 'Both' }
];

const FoodPartnerRegister = () => {

  const navigate = useNavigate()
  const [email, setEmail] = useState('');
  const [addressFields, setAddressFields] = useState(EMPTY_ADDRESS);
  const [restaurantType, setRestaurantType] = useState('Both');
  const [cuisines, setCuisines] = useState([]);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleCuisine = cuisine => setCuisines(current => current.includes(cuisine)
    ? current.filter(item => item !== cuisine)
    : current.length >= MAX_CUISINES ? current : [...current, cuisine]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const businessName = e.target.businessName.value;
    const contactName = e.target.contactName.value;
    const phone = e.target.phone.value;
    const otp = e.target.otp?.value;
    const prepTimeMinutes = e.target.prepTimeMinutes.value;
    const profilePicture = e.target.profilePicture.files[0];

    if (!Number.isFinite(addressFields.lat) || !Number.isFinite(addressFields.lng)) {
      setError('Use GPS or paste a Google Maps link to set your restaurant location.');
      return;
    }

    const formData = new FormData();
    formData.append('name', businessName);
    formData.append('contactName', contactName);
    formData.append('phone', phone);
    formData.append('email', email);
    if (otp) formData.append('otp', otp);
    formData.append('lat', addressFields.lat);
    formData.append('lng', addressFields.lng);
    if (addressFields.address?.trim()) formData.append('address', addressFields.address.trim());
    formData.append('restaurantType', restaurantType);
    formData.append('cuisines', JSON.stringify(cuisines));
    if (prepTimeMinutes) formData.append('prepTimeMinutes', prepTimeMinutes);
    if (profilePicture) formData.append('profilePicture', profilePicture);

    try {
      setError('');
      setIsSubmitting(true);
      await api.post('/api/auth/food-partner/register', formData);
      navigate('/dashboard');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell titleId="partner-register-title" title="Partner sign up" subtitle="Grow your business with our platform." mode="register" loginTo="/food-partner/login" registerTo="/food-partner/register">
      <form className="au-form" onSubmit={handleSubmit}>
        <div className="au-group">
          <input className="au-input" id="businessName" name="businessName" placeholder="Business / Kitchen name" aria-label="Business name" autoComplete="organization" required />
          <div className="au-grid">
            <input className="au-input" id="contactName" name="contactName" placeholder="Contact person" aria-label="Contact person" autoComplete="name" required />
            <input className="au-input" id="phone" name="phone" type="tel" placeholder="Phone number" aria-label="Phone number" autoComplete="tel" required />
          </div>

          <div className="au-chips" role="radiogroup" aria-label="Restaurant type">
            {RESTAURANT_TYPES.map(type => <button key={type.value} type="button" role="radio" aria-checked={restaurantType === type.value} className={`au-chip${restaurantType === type.value ? ' is-selected' : ''}`} onClick={() => setRestaurantType(type.value)}>
              {type.dot && <span className={`au-chip__dot au-chip__dot--${type.dot}`} aria-hidden="true" />}
              {type.value}
            </button>)}
          </div>

          <div className="au-field">
            <span className="au-label" id="cuisines-label">Cuisines <small>· pick up to {MAX_CUISINES} ({cuisines.length}/{MAX_CUISINES})</small></span>
            <div className="au-chips au-chips--wrap" role="group" aria-labelledby="cuisines-label">
              {CUISINES.map(cuisine => {
                const selected = cuisines.includes(cuisine);
                return <button key={cuisine} type="button" aria-pressed={selected} className={`au-chip${selected ? ' is-selected' : ''}`} disabled={!selected && cuisines.length >= MAX_CUISINES} onClick={() => toggleCuisine(cuisine)}>{cuisine}</button>
              })}
            </div>
          </div>

          <div className="au-field">
            <label className="au-label" htmlFor="prepTimeMinutes">Preparation time (minutes)</label>
            <input className="au-input" id="prepTimeMinutes" name="prepTimeMinutes" type="number" inputMode="numeric" min={5} max={120} step={1} defaultValue={20} required />
            <p className="au-helper">How long a typical order takes to prepare — used for delivery time estimates.</p>
          </div>

          <div className="au-field au-location">
            <span className="au-label">Kitchen location</span>
            <AddressFields value={addressFields} onChange={setAddressFields} idPrefix="reg-address" />
            <p className="au-helper">An exact location helps customers find you faster and keeps delivery tracking accurate.</p>
          </div>

          <AuthFilePicker label="Upload kitchen photo (optional)" />
        </div>
        <div className="au-field">
          <label className="au-label" htmlFor="email">Email</label>
          <input className="au-input" id="email" name="email" type="email" placeholder="business@example.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <AuthCredentialField role="foodPartner" purpose="register" email={email} />
        <AuthError>{error}</AuthError>
        <button className="au-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Creating account...' : 'Create Partner Account'}</button>
      </form>
    </AuthShell>
  );
};

export default FoodPartnerRegister;
