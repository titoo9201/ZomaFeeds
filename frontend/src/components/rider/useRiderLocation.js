import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import api from '../../config/api'
import socket from '../../config/socket'

const REPORT_INTERVAL_MS = 15000

const describeGeoError = geoError => {
  if (geoError.code === geoError.PERMISSION_DENIED) return 'Location permission denied. Please allow location access for this site in your browser settings.'
  if (geoError.code === geoError.POSITION_UNAVAILABLE) return 'Could not detect your location. Please check your device location/GPS settings.'
  return 'Location request timed out. Please check your connection and location settings.'
}

// Live GPS for the rider screens (Duty + Map). While `enabled`, it watches the device position,
// streams each fix over the socket (tagged with the active order so the customer's map moves),
// sends the first fix to the API right away and then re-sends the latest fix every 15 s.
// `retry` restarts the watch (used by the "Enable GPS" / "Retry location" buttons).
export function useRiderLocation({ enabled, orderId }) {
  const [position, setPosition] = useState(null)
  const [error, setError] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const positionRef = useRef(null)
  const hasSentInitialRef = useRef(false)

  useEffect(() => { positionRef.current = position }, [position])

  useEffect(() => {
    if (!enabled) { hasSentInitialRef.current = false; return }
    if (!navigator.geolocation) { setError('Your browser does not support location sharing.'); return }
    const watchId = navigator.geolocation.watchPosition(fix => {
      const lat = fix.coords.latitude
      const lng = fix.coords.longitude
      setError('')
      setPosition({ lat, lng })
      if (socket.connected) socket.emit('rider:location', { orderId, lat, lng })
      if (!hasSentInitialRef.current) {
        hasSentInitialRef.current = true
        api.patch('/api/rider/location', { lat, lng }).catch(() => {})
      }
    }, geoError => setError(describeGeoError(geoError)), { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 })
    return () => navigator.geolocation.clearWatch(watchId)
  }, [enabled, orderId, retryKey])

  useEffect(() => {
    if (!enabled) return
    const interval = window.setInterval(() => {
      if (positionRef.current) api.patch('/api/rider/location', positionRef.current).catch(() => {})
    }, REPORT_INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [enabled])

  const retry = useCallback(() => {
    setError('')
    hasSentInitialRef.current = false
    setRetryKey(previous => previous + 1)
  }, [])

  return { position, error, retry }
}

// Shared formatting helpers for the rider screens.
export const formatRupees = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
export const orderCode = id => `#${String(id || '').slice(-6).toUpperCase()}`
export const formatDistance = meters => {
  if (!Number.isFinite(meters)) return ''
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`
}
export const mapsDirectionsUrl = location => location?.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}&travelmode=driving` : null
export const AVG_SPEED_KMH = 20

// Desktop layout switch (matches the CSS breakpoint) — used to mount only the maps that are visible.
const DESKTOP_QUERY = '(min-width: 960px)'
const subscribeDesktop = callback => {
  const query = window.matchMedia(DESKTOP_QUERY)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}
export const useIsDesktop = () => useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => false)
