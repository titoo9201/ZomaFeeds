import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Bookmark, MessageCircle, Volume2, VolumeX, Music, Store, ChevronUp, ChevronDown } from 'lucide-react'
import { STANDARD_DELIVERY_RANGE_KM } from '../config/pricing'
import { REELS_REFRESH_EVENT } from '../config/reelsRefresh'
import { useSession } from './SessionContext'
import ReelComments from './ReelComments'
import SongOverlay from './song/SongOverlay'
import { ReelHeader } from './ReelStates'
import { getInitials } from './reelTime'

const getStoredMuted = () => {
  try { return window.localStorage.getItem('zomafeeds-muted') !== 'false' } catch { return true }
}

const PULL_THRESHOLD = 70
const PULL_MAX = 100

const formatCount = value => {
  const count = Number(value) || 0
  if (count >= 1000000) return `${(count / 1000000).toFixed(count >= 10000000 ? 0 : 1).replace(/\.0$/, '')}M`
  if (count >= 1000) return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1).replace(/\.0$/, '')}k`
  return String(count)
}

// "18km away · higher delivery fee" beyond the standard range, otherwise "2.4km away · 25–30 min".
const getDistanceNote = partner => {
  if (partner?.distanceKm == null) return null
  const km = partner.distanceKm
  if (km > STANDARD_DELIVERY_RANGE_KM) return {
    text: `${km}km away · higher delivery fee`,
    title: `This restaurant is ${km}km away — delivery normally works up to ${STANDARD_DELIVERY_RANGE_KM}km, but you can still order from here at a higher delivery fee.`
  }
  const eta = partner.etaMinMinutes && partner.etaMaxMinutes ? ` · ${partner.etaMinMinutes}–${partner.etaMaxMinutes} min` : ''
  return { text: `${km}km away${eta}`, title: '' }
}

// C-04/C-05 Reels + C-07 Saved feed. Mobile: full-bleed reel, glass action capsule above the glass
// info panel. Desktop: centred 410×730 frame with the glass panel inside and the up/down buttons
// + engagement capsule outside. Opening comments turns the page into C-06 (sheet / split view).
const ReelFeed = ({ items = [], title = 'Reels', onLike, onSave, onCommentAdded, onRefresh, emptyState }) => {
  const session = useSession()
  const me = session?.account
  const videoRefs = useRef(new Map())
  const audioRef = useRef(null)
  const feedRef = useRef(null)
  const pullStartYRef = useRef(null)
  const [pullDistance, setPullDistance] = useState(0)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [activeItemId, setActiveItemId] = useState(null)
  const [isMuted, setIsMuted] = useState(getStoredMuted)
  const [commentsFor, setCommentsFor] = useState(null) // { id, tab }
  const [pendingAction, setPendingAction] = useState('')
  const commentsOpenRef = useRef(false)

  const commentsItem = commentsFor ? items.find(item => item._id === commentsFor.id) ?? null : null
  useEffect(() => { commentsOpenRef.current = Boolean(commentsItem) }, [commentsItem])

  const itemIds = items.map(item => item._id).join(',')

  useEffect(() => {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      const el = entry.target
      const isVideo = el.tagName === 'VIDEO'
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
        if (isVideo) el.play().catch(() => {})
        if (!commentsOpenRef.current) setActiveItemId(el.dataset.id)
      } else if (isVideo) el.pause()
    }), { threshold: [0, 0.6, 1] })
    videoRefs.current.forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [itemIds])

  const activeItem = items.find(item => item._id === activeItemId) ?? items[0]
  const activeSongUrl = activeItem?.song?.url
  const activeSongStart = activeItem?.song?.startTime || 0
  const activeSongDuration = activeItem?.song?.clipDuration || 30

  useEffect(() => {
    videoRefs.current.forEach((el, id) => {
      if (el.tagName !== 'VIDEO') return
      const item = items.find(candidate => candidate._id === id)
      el.muted = isMuted || Boolean(item?.song?.url)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMuted, itemIds])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (!activeSongUrl) { audio.pause(); return }
    // Mute only silences the song — it keeps playing so its synced lyrics stay in time.
    audio.muted = isMuted

    const seekToStart = () => { audio.currentTime = activeSongStart }
    const loopClip = () => { if (audio.currentTime >= activeSongStart + activeSongDuration || audio.currentTime < activeSongStart) audio.currentTime = activeSongStart }

    if (audio.src !== activeSongUrl) {
      audio.src = activeSongUrl
      audio.addEventListener('loadedmetadata', seekToStart, { once: true })
      audio.play().catch(() => {})
    } else if (audio.paused) {
      audio.play().catch(() => {})
    }
    audio.loop = false
    audio.addEventListener('timeupdate', loopClip)
    return () => { audio.removeEventListener('timeupdate', loopClip); audio.removeEventListener('loadedmetadata', seekToStart) }
  }, [activeSongUrl, activeSongStart, activeSongDuration, isMuted])

  useEffect(() => () => audioRef.current?.pause(), [])

  const getActiveSongTime = useCallback(() => {
    const audio = audioRef.current
    return audio && activeSongUrl && audio.src === activeSongUrl ? audio.currentTime : null
  }, [activeSongUrl])

  // A fresh mount (login, first visit to Reels) always starts at the first reel — the browser
  // can otherwise restore a stale scroll position on some navigations.
  useEffect(() => { feedRef.current?.scrollTo({ top: 0 }) }, [])

  // Tapping the Reels tab while already here: the page re-fetches, the feed jumps back to the top.
  useEffect(() => {
    const backToTop = () => { setCommentsFor(null); feedRef.current?.scrollTo({ top: 0, behavior: 'smooth' }) }
    window.addEventListener(REELS_REFRESH_EVENT, backToTop)
    return () => window.removeEventListener(REELS_REFRESH_EVENT, backToTop)
  }, [])

  // Pull-to-refresh: only engages when already scrolled to the very top and the user drags
  // further down from there (mirrors native app feed-refresh gestures). Uses raw Pointer
  // Events, same pattern as SwipeToConfirm, so it works for touch, mouse and pen alike.
  const onPullStart = event => {
    if (!onRefresh || commentsOpenRef.current) return
    if (feedRef.current && feedRef.current.scrollTop <= 0) pullStartYRef.current = event.clientY
  }
  const onPullMove = event => {
    if (pullStartYRef.current == null || isRefreshing) return
    if (!feedRef.current || feedRef.current.scrollTop > 0) { pullStartYRef.current = null; setPullDistance(0); return }
    const delta = event.clientY - pullStartYRef.current
    setPullDistance(delta > 0 ? Math.min(PULL_MAX, delta) : 0)
  }
  const onPullEnd = async () => {
    if (pullStartYRef.current == null) return
    pullStartYRef.current = null
    if (pullDistance >= PULL_THRESHOLD && onRefresh) {
      setIsRefreshing(true)
      try { await onRefresh() } finally { setIsRefreshing(false) }
    }
    setPullDistance(0)
  }

  const scrollByReel = useCallback(direction => {
    const feed = feedRef.current
    if (!feed) return
    feed.scrollBy({ top: direction * feed.clientHeight, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'Escape' && commentsOpenRef.current) { setCommentsFor(null); return }
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      if (commentsOpenRef.current) return
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      event.preventDefault()
      scrollByReel(event.key === 'ArrowDown' ? 1 : -1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [scrollByReel])

  const toggleMute = () => setIsMuted(previous => {
    const next = !previous
    try { window.localStorage.setItem('zomafeeds-muted', String(next)) } catch (err) { void err }
    return next
  })

  const openComments = (item, tab = 'comments') => {
    setActiveItemId(item._id)
    setCommentsFor({ id: item._id, tab })
  }
  const closeComments = () => setCommentsFor(null)

  const runAction = async (action, item, callback) => {
    if (pendingAction) return
    setPendingAction(`${action}-${item._id}`)
    try {
      await callback?.(item)
    } finally {
      setPendingAction('')
    }
  }

  const renderActions = (item, variant) => {
    const isLiking = pendingAction === `like-${item._id}`
    const isSaving = pendingAction === `save-${item._id}`
    return <div className={`rl-capsule rl-capsule--${variant}`} aria-label="Reel actions">
      <button type="button" onClick={toggleMute} className="rl-act rl-act--icon" aria-label={isMuted ? 'Turn sound on' : 'Turn sound off'}>
        {isMuted ? <VolumeX size={20} strokeWidth={1.5} aria-hidden="true" /> : <Volume2 size={20} strokeWidth={1.5} aria-hidden="true" />}
      </button>
      <button type="button" disabled={Boolean(pendingAction)} aria-busy={isLiking} onClick={() => runAction('like', item, onLike)} className={`rl-act${item.liked ? ' is-liked' : ''}`} aria-pressed={Boolean(item.liked)} aria-label={`${item.liked ? 'Unlike' : 'Like'} reel, ${item.likeCount ?? 0} likes`}>
        {isLiking ? <span className="rl-spin" aria-hidden="true" /> : <Heart size={20} strokeWidth={1.5} fill={item.liked ? 'currentColor' : 'none'} aria-hidden="true" />}
        <span className="rl-act__count">{formatCount(item.likeCount)}</span>
      </button>
      <button type="button" disabled={Boolean(pendingAction)} aria-busy={isSaving} onClick={() => runAction('save', item, onSave)} className={`rl-act${item.saved ? ' is-saved' : ''}`} aria-pressed={Boolean(item.saved)} aria-label={`${item.saved ? 'Remove from saved' : 'Save reel'}, ${item.savesCount ?? 0} saves`}>
        {isSaving ? <span className="rl-spin" aria-hidden="true" /> : <Bookmark size={20} strokeWidth={1.5} fill={item.saved ? 'currentColor' : 'none'} aria-hidden="true" />}
        <span className="rl-act__count">{formatCount(item.savesCount)}</span>
      </button>
      <button type="button" onClick={() => openComments(item)} className="rl-act" aria-label={`Open comments, ${item.commentsCount ?? 0} comments`}>
        <MessageCircle size={20} strokeWidth={1.5} aria-hidden="true" />
        <span className="rl-act__count">{formatCount(item.commentsCount)}</span>
      </button>
    </div>
  }

  const renderPanel = item => {
    const partner = item.foodPartner
    const distance = getDistanceNote(partner)
    const rating = item.averageRating ? item.averageRating.toFixed(1) : '0.0'
    const partnerHead = <>
      <span className="rl-ring">{partner?.profilePicture
        ? <img src={partner.profilePicture} alt="" />
        : <span className="rl-ring__initials" aria-hidden="true">{getInitials(partner?.name || 'Restaurant')}</span>}</span>
      <span className="rl-panel__partner-name">{partner?.name || 'Restaurant'}</span>
    </>
    return <section className="rl-panel" aria-label="Dish details and actions">
      <div className="rl-panel__row">
        {partner?._id
          ? <Link className="rl-panel__partner" to={`/food-partner/${partner._id}`} aria-label={`Visit ${partner.name || 'restaurant'}`}>{partnerHead}</Link>
          : <span className="rl-panel__partner">{partnerHead}</span>}
        <button type="button" className="rl-rating" onClick={() => openComments(item, 'reviews')} aria-label={`Open reviews, ${rating} stars from ${item.reviewCount || 0} reviews`}>
          <span className="rl-rating__star" aria-hidden="true">★</span>
          <span>{rating} ({item.reviewCount || 0})</span>
        </button>
      </div>
      <div className="rl-panel__copy">
        <h2 className="rl-panel__dish">{item.name}</h2>
        {item.description && <p className="rl-panel__desc">{item.description}</p>}
      </div>
      {(distance || item.song?.title) && <div className="rl-panel__row">
        {distance ? <span className="rl-panel__distance" title={distance.title || undefined}>{distance.text}{distance.title && <span className="rl-sr-only"> — {distance.title}</span>}</span> : <span />}
        {item.song?.title && <span className="rl-song" aria-label={`Song: ${item.song.title}${item.song.artist ? ` by ${item.song.artist}` : ''}`}>
          <Music size={12} strokeWidth={1.5} aria-hidden="true" /><span>{item.song.title}{item.song.artist ? ` — ${item.song.artist}` : ''}</span>
        </span>}
      </div>}
      <div className="rl-panel__ctas">
        {partner?._id
          ? <Link className="rl-cta rl-cta--glass" to={`/food-partner/${partner._id}`}><Store size={16} strokeWidth={1.5} aria-hidden="true" /><span>Visit Store</span></Link>
          : <span className="rl-cta rl-cta--glass is-disabled" aria-disabled="true"><Store size={16} strokeWidth={1.5} aria-hidden="true" /><span>Visit Store</span></span>}
        <Link className="rl-cta rl-cta--primary" to={`/order/${item._id}`}><span>Order Now{item.price != null ? ` · ₹${item.price}` : ''}</span></Link>
      </div>
    </section>
  }

  const isEmpty = items.length === 0

  return <div className={`rl-page${commentsItem ? ' rl-page--comments' : ''}${isEmpty ? ' rl-page--state' : ''}`}>
    <audio ref={audioRef} />
    <ReelHeader title={title} />
    {isEmpty
      ? <div className="rl-state">{emptyState}</div>
      : <div className="rl-stage">
        <div className="rl-frame">
          <div
            className="rl-feed"
            ref={feedRef}
            role="list"
            onPointerDown={onPullStart}
            onPointerMove={onPullMove}
            onPointerUp={onPullEnd}
            onPointerCancel={onPullEnd}
          >
            <div className="rl-pull" style={{ opacity: pullDistance / PULL_THRESHOLD, transform: `translate(-50%, ${Math.min(pullDistance, PULL_THRESHOLD) - 40}px)` }} aria-hidden="true">
              <span className={`rl-pull__spinner${isRefreshing ? ' is-spinning' : ''}`} />
            </div>
            {items.map(item => <section key={item._id} className={`rl-reel${commentsItem?._id === item._id ? ' is-commenting' : ''}`} role="listitem" aria-label={item.name}>
              {item.mediaType === 'image'
                ? <img ref={element => element ? videoRefs.current.set(item._id, element) : videoRefs.current.delete(item._id)} data-id={item._id} className="rl-media" src={item.video} alt={item.name} />
                : <video ref={element => element ? videoRefs.current.set(item._id, element) : videoRefs.current.delete(item._id)} data-id={item._id} className="rl-media" src={item.video} muted={isMuted || Boolean(item.song?.url)} playsInline loop preload="metadata" />}
              {item.song?.sticker && <SongOverlay song={item.song} getTime={item._id === activeItem?._id ? getActiveSongTime : null} />}
              <div className="rl-scrim rl-scrim--top" aria-hidden="true" />
              <div className="rl-scrim rl-scrim--bottom" aria-hidden="true" />
              <div className="rl-overlay">
                <div className="rl-overlay__rail">{renderActions(item, 'glass')}</div>
                {renderPanel(item)}
              </div>
              <div className="rl-strip" aria-hidden={commentsItem?._id !== item._id}>
                <span>{item.foodPartner?.name || 'Restaurant'} · {item.averageRating ? item.averageRating.toFixed(1) : '0.0'} ★</span>
                <strong>{item.name}</strong>
              </div>
            </section>)}
          </div>
        </div>
        <aside className="rl-outside" aria-label="Outside reel controls">
          <div className="rl-updown">
            <button type="button" onClick={() => scrollByReel(-1)} disabled={items.length < 2} aria-label="Previous reel"><ChevronUp size={20} strokeWidth={1.5} aria-hidden="true" /></button>
            <button type="button" onClick={() => scrollByReel(1)} disabled={items.length < 2} aria-label="Next reel"><ChevronDown size={20} strokeWidth={1.5} aria-hidden="true" /></button>
          </div>
          {activeItem && renderActions(activeItem, 'solid')}
        </aside>
      </div>}
    {commentsItem && <ReelComments
      key={commentsItem._id}
      item={commentsItem}
      initialTab={commentsFor.tab}
      me={me}
      onClose={closeComments}
      onCountChange={onCommentAdded}
    />}
  </div>
}
export default ReelFeed
