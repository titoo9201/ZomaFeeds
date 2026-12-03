import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import api from './api'

// Fire this after marking notifications read so the bell badge refreshes.
export const NOTIFICATIONS_EVENT = 'zomafeeds-notifications-updated'
export const refreshNotificationBadge = () => window.dispatchEvent(new Event(NOTIFICATIONS_EVENT))

// Unread notification count for the bell; refreshed on navigation and on NOTIFICATIONS_EVENT.
export const useUnreadNotifications = () => {
  const [count, setCount] = useState(0)
  const location = useLocation()
  useEffect(() => {
    let cancelled = false
    const load = () => api.get('/api/notifications/unread-count').then(({ data }) => { if (!cancelled) setCount(data.count || 0) }).catch(() => {})
    load()
    window.addEventListener(NOTIFICATIONS_EVENT, load)
    return () => { cancelled = true; window.removeEventListener(NOTIFICATIONS_EVENT, load) }
  }, [location.pathname])
  return count
}
