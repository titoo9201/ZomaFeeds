import { useState } from 'react'

// Browser GPS → { lat, lng }. Shared by AddressFields and the checkout address picker so both
// show the same permission / timeout messages.
const useCurrentLocation = onFound => {
  const [isLocating, setIsLocating] = useState(false)
  const [error, setError] = useState('')

  const locate = () => {
    if (!navigator.geolocation) { setError('Your browser does not support location sharing.'); return }
    setError('')
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(position => {
      setIsLocating(false)
      onFound({ lat: position.coords.latitude, lng: position.coords.longitude })
    }, geoError => {
      setIsLocating(false)
      if (geoError.code === geoError.PERMISSION_DENIED) setError('Location permission denied. Please allow location access, or paste a Google Maps link instead.')
      else if (geoError.code === geoError.POSITION_UNAVAILABLE) setError('Could not detect your location. Please check that Location/GPS is turned on, or paste a Google Maps link instead.')
      else setError('Location request timed out. Please try again, or paste a Google Maps link instead.')
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 })
  }

  return { locate, isLocating, error }
}

export default useCurrentLocation
