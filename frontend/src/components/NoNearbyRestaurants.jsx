import { Compass } from 'lucide-react'
import '../styles/no-nearby.css'

// Stitch c_02 "No kitchens within 30km" card. `onChangeLocation` (optional) adds a change-location action.
const NoNearbyRestaurants = ({ onChangeLocation }) => <div className="no-nearby-state" role="status">
  <span className="no-nearby-icon" aria-hidden="true"><Compass size={20} strokeWidth={1.5} /></span>
  <div className="no-nearby-text">
    <h2>No kitchens within 30km</h2>
    <p>We don't have a partner restaurant near you just yet. Our team will reach out soon to bring ZomaFeeds to your area.</p>
  </div>
  {onChangeLocation && <button type="button" className="no-nearby-action" onClick={onChangeLocation}>Change location</button>}
</div>

export default NoNearbyRestaurants
