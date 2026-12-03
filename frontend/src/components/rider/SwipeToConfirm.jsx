import { useEffect, useRef, useState } from 'react'
import { Check, ChevronsRight, Lock } from 'lucide-react'
import '../../styles/rider-flow.css'

const THRESHOLD_RATIO = 0.82

// A drag-to-confirm slider for the rider's critical actions (accept, reached, delivered) —
// a deliberate swipe gesture is much harder to trigger by an accidental tap than a plain button,
// which matters here since these actions can't be undone (claiming an order, marking delivered).
// Look follows Stitch rd_07 "Swipe control states": idle · dragging ("Keep sliding...") ·
// confirming (green, check) · disabled (soft track, icon thumb).
const SwipeToConfirm = ({ label, confirmingLabel = 'Updating...', draggingLabel = 'Keep sliding...', onConfirm, disabled = false, isConfirming = false, variant = 'primary', lockedIcon = Lock }) => {
  const LockedIcon = lockedIcon
  const trackRef = useRef(null)
  const thumbRef = useRef(null)
  const maxXRef = useRef(0)
  const dragStartRef = useRef(0)
  const [dragX, setDragX] = useState(0)
  const [isDragging, setIsDragging] = useState(false)

  const measure = () => {
    if (trackRef.current && thumbRef.current) {
      // 6px inset on both ends of the track
      maxXRef.current = Math.max(0, trackRef.current.clientWidth - thumbRef.current.offsetWidth - 12)
    }
  }

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  // Springs back to the start once a request finishes — covers both a failed attempt (stays
  // mounted, ready to retry) and a successful one (component unmounts almost immediately after).
  useEffect(() => {
    if (!isConfirming) setDragX(0)
  }, [isConfirming])

  const isLocked = disabled || isConfirming

  const handlePointerDown = event => {
    if (isLocked) return
    measure()
    dragStartRef.current = event.clientX - dragX
    setIsDragging(true)
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* pointer already released */ }
  }

  const handlePointerMove = event => {
    if (!isDragging) return
    const next = Math.min(Math.max(0, event.clientX - dragStartRef.current), maxXRef.current)
    setDragX(next)
  }

  const handlePointerUp = () => {
    if (!isDragging) return
    setIsDragging(false)
    if (maxXRef.current > 0 && dragX / maxXRef.current >= THRESHOLD_RATIO) {
      setDragX(maxXRef.current)
      onConfirm()
    } else {
      setDragX(0)
    }
  }

  const progress = maxXRef.current > 0 ? dragX / maxXRef.current : 0
  const isSliding = isDragging && dragX > 4
  const stateClass = isConfirming ? ' is-confirming' : disabled ? ' is-disabled' : isSliding ? ' is-dragging' : ''

  return <div ref={trackRef} className={`swipe-confirm swipe-confirm--${variant}${stateClass}`}>
    {isConfirming
      ? <span className="swipe-confirm-label swipe-confirm-label--confirming" role="status"><Check size={20} strokeWidth={2} aria-hidden="true" />{confirmingLabel}</span>
      : <>
        <div className="swipe-confirm-fill" style={{ width: dragX > 0 ? `${dragX + 54}px` : 0 }} />
        <span className="swipe-confirm-label" style={isSliding ? { opacity: Math.max(.55, 1 - progress * .6) } : undefined}>{isSliding ? draggingLabel : label}</span>
        <div
          ref={thumbRef}
          className="swipe-confirm-thumb"
          style={{ transform: `translateX(${dragX}px)`, transition: isDragging ? 'none' : 'transform .25s var(--ease-enter)' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-hidden="true"
        >
          {disabled ? <LockedIcon size={20} strokeWidth={1.5} /> : <ChevronsRight size={24} strokeWidth={2} />}
        </div>
      </>}
  </div>
}

export default SwipeToConfirm
