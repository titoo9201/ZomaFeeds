import { useEffect, useRef } from 'react'
import socket from './socket'

// Live updates over Socket.IO, shared by every role.
//
// The server reads this tab's role cookie once, when the socket connects (the tab sends its role in
// the handshake — a browser can be logged in as customer, restaurant and rider at once), and puts
// the socket in that account's personal room (user_/partner_/rider_<id>). So the socket only
// connects once a role shell knows who is logged in, and reconnects if that changes.

let identity = null

// Visible in the browser console while developing: is the live connection up?
if (import.meta.env.DEV) {
  socket.on('connect', () => console.info('[live] connected — screens update instantly', socket.id))
  socket.on('disconnect', reason => console.info('[live] disconnected:', reason))
  socket.on('connect_error', error => console.warn('[live] cannot reach the server for live updates:', error.message))
}

export const ensureSocket = () => { if (identity && !socket.connected && !socket.active) socket.connect() }

export const syncLiveIdentity = (key, role) => {
  if (!key) return
  if (identity === key) { ensureSocket(); return }
  identity = key
  socket.auth = { role }
  if (socket.connected || socket.active) socket.disconnect()
  socket.connect()
}

// Subscribe to a socket event for the lifetime of the component. The latest handler is always
// used, so callers don't need to memoise it.
export function useSocketEvent(event, handler) {
  const handlerRef = useRef(handler)
  useEffect(() => { handlerRef.current = handler })
  useEffect(() => {
    ensureSocket()
    const listener = (...args) => handlerRef.current?.(...args)
    socket.on(event, listener)
    return () => { socket.off(event, listener) }
  }, [event])
}

// Several components can follow the same order (tracking page + its map); the room is only left
// when the last one unmounts. Rooms are re-joined after every reconnect — the server forgets them.
const roomCounts = new Map()
const joinAll = () => roomCounts.forEach((_, orderId) => socket.emit('join_order', orderId))
socket.on('connect', joinAll)

export function useOrderRoom(orderId) {
  useEffect(() => {
    if (!orderId) return undefined
    ensureSocket()
    const count = roomCounts.get(orderId) || 0
    roomCounts.set(orderId, count + 1)
    if (count === 0 && socket.connected) socket.emit('join_order', orderId)
    return () => {
      const left = (roomCounts.get(orderId) || 1) - 1
      if (left > 0) { roomCounts.set(orderId, left); return }
      roomCounts.delete(orderId)
      if (socket.connected) socket.emit('leave_order', orderId)
    }
  }, [orderId])
}

// Re-run `refresh` when the tab becomes visible again or the socket reconnects after a drop —
// anything missed while away is fetched instead of waiting for the next event.
export function useRefreshOnReturn(refresh) {
  const refreshRef = useRef(refresh)
  useEffect(() => { refreshRef.current = refresh })
  useEffect(() => {
    let wasDisconnected = false
    const onVisible = () => { if (document.visibilityState === 'visible') refreshRef.current?.() }
    const onDisconnect = () => { wasDisconnected = true }
    const onConnect = () => { if (wasDisconnected) { wasDisconnected = false; refreshRef.current?.() } }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    socket.on('disconnect', onDisconnect)
    socket.on('connect', onConnect)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      socket.off('disconnect', onDisconnect)
      socket.off('connect', onConnect)
    }
  }, [])
}
