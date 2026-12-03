import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { X, Volume2, VolumeX, ChevronLeft, ChevronRight, Store, Music, Heart, Eye } from 'lucide-react'
import api from '../../config/api'
import SongOverlay from '../song/SongOverlay'
import StoryViewersList from './StoryViewersList'
import { timeAgo } from './storyTime'
import '../../styles/stories.css'

const IMAGE_SECONDS = 5
const MAX_VIDEO_SECONDS = 30
const HOLD_MS = 220
const SWIPE_PX = 60

const firstUnseenIndex = group => {
  const index = group?.stories?.findIndex(story => !story.seen) ?? -1
  return index === -1 ? 0 : index
}

export const StoryAvatar = ({ partner, size = 32 }) => partner?.profilePicture
  ? <img className="st-avatar" src={partner.profilePicture} alt="" style={{ width: size, height: size }} />
  : <span className="st-avatar st-avatar--fallback" style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }} aria-hidden="true">{partner?.name?.trim()?.slice(0, 1)?.toUpperCase() || '?'}</span>

// Full-screen story player. Props are kept small so other screens can reuse it:
//   groups     [{ foodPartner: {_id, name, profilePicture}, stories: [{_id, mediaUrl, mediaType, duration, createdAt, seen, song?}] }]
//              song = {title, artist, url, startTime, clipDuration} — its clip loops while the story is on screen
//              (a video's own sound is replaced by it; a photo's `duration` is the clip length).
//   startIndex group to open (starts at its first unseen story)
//   onClose    () => void
//   onSeen     (story, group) => void — called once per story when it is shown (parent decides whether to POST /seen)
//   canLike    customer: heart button (POST /api/stories/:id/like) → onLiked(story, { liked, likeCount })
//   showViewers partner's own stories: views/likes button opening the viewer list (pauses the story)
const StoryViewer = ({ groups, startIndex = 0, onClose, onSeen, showStoreLink = true, canLike = false, onLiked, showViewers = false }) => {
  const [groupIndex, setGroupIndex] = useState(startIndex)
  const [storyIndex, setStoryIndex] = useState(() => firstUnseenIndex(groups[startIndex]))
  const [progress, setProgress] = useState(0)
  const [isHeld, setIsHeld] = useState(false)
  const [loadedId, setLoadedId] = useState('')
  // Sound on by default: the viewer always opens from a tap, so browsers allow playback. If one still
  // refuses (NotAllowedError), we fall back to muted and the speaker button turns it back on.
  const [muted, setMuted] = useState(false)
  const videoRef = useRef(null)
  const audioRef = useRef(null)
  const pointerRef = useRef(null)
  const holdTimerRef = useRef(null)
  const reportedRef = useRef(new Set())
  const [likeOverrides, setLikeOverrides] = useState({})
  const [likePop, setLikePop] = useState('')
  const [isSheetOpen, setIsSheetOpen] = useState(false)

  const group = groups[groupIndex]
  const story = group?.stories?.[storyIndex]
  const isReady = Boolean(story) && loadedId === story._id
  const isPaused = isHeld || !isReady || isSheetOpen
  const songUrl = story?.song?.url || ''
  const songStart = Number(story?.song?.startTime) || 0
  const songLength = Number(story?.song?.clipDuration) || MAX_VIDEO_SECONDS
  const hasSound = Boolean(songUrl) || story?.mediaType === 'video'
  const onPlayRefused = useCallback(error => { if (error?.name === 'NotAllowedError') setMuted(true) }, [])
  const getSongTime = useCallback(() => (audioRef.current?.src ? audioRef.current.currentTime : null), [])
  const liked = story ? (likeOverrides[story._id] ?? Boolean(story.liked)) : false

  const toggleLike = () => {
    if (!story) return
    const id = story._id
    const nextLiked = !liked
    setLikeOverrides(previous => ({ ...previous, [id]: nextLiked }))
    setLikePop(nextLiked ? id : '')
    api.post(`/api/stories/${id}/like`)
      .then(({ data }) => { setLikeOverrides(previous => ({ ...previous, [id]: data.liked })); onLiked?.(story, data) })
      .catch(() => setLikeOverrides(previous => ({ ...previous, [id]: !nextLiked })))
  }

  const goTo = useCallback((nextGroup, nextStory) => {
    setGroupIndex(nextGroup)
    setStoryIndex(nextStory)
    setProgress(0)
  }, [])

  const next = useCallback(() => {
    if (!group) return onClose?.()
    if (storyIndex < group.stories.length - 1) return goTo(groupIndex, storyIndex + 1)
    if (groupIndex < groups.length - 1) return goTo(groupIndex + 1, firstUnseenIndex(groups[groupIndex + 1]))
    onClose?.()
  }, [group, groupIndex, groups, storyIndex, goTo, onClose])

  const previous = useCallback(() => {
    if (storyIndex > 0) return goTo(groupIndex, storyIndex - 1)
    if (groupIndex > 0) return goTo(groupIndex - 1, 0)
    goTo(groupIndex, 0)
    if (videoRef.current) videoRef.current.currentTime = 0
  }, [groupIndex, storyIndex, goTo])

  const nextGroup = useCallback(() => {
    if (groupIndex < groups.length - 1) goTo(groupIndex + 1, firstUnseenIndex(groups[groupIndex + 1]))
    else onClose?.()
  }, [groupIndex, groups, goTo, onClose])

  const previousGroup = useCallback(() => { if (groupIndex > 0) goTo(groupIndex - 1, 0) }, [groupIndex, goTo])

  // Report each story once, the moment it is actually on screen.
  useEffect(() => {
    if (!story || !isReady || reportedRef.current.has(story._id)) return
    reportedRef.current.add(story._id)
    onSeen?.(story, group)
  }, [story, group, isReady, onSeen])

  // Image timer (5s, or the song clip length the server stored as `duration`). Videos drive progress from their own playback below.
  useEffect(() => {
    if (!story || story.mediaType === 'video' || isPaused) return undefined
    const seconds = Number(story.duration)
    const totalMs = (seconds > 0 && seconds <= MAX_VIDEO_SECONDS ? seconds : IMAGE_SECONDS) * 1000
    let frame
    let last = performance.now()
    let elapsed = progress * totalMs
    const tick = now => {
      elapsed += now - last
      last = now
      if (elapsed >= totalMs) { next(); return }
      setProgress(elapsed / totalMs)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // progress is only read as the resume point when (un)pausing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story, isPaused, next])

  useEffect(() => {
    const video = videoRef.current
    if (!video || story?.mediaType !== 'video') return
    if (isPaused) video.pause()
    else video.play().catch(onPlayRefused)
  }, [isPaused, story, muted, onPlayRefused])

  // Song clip: load it whenever the story changes, keep it looping inside [start, start + clip].
  useEffect(() => {
    if (!songUrl) return undefined
    const audio = audioRef.current || (audioRef.current = new Audio())
    const end = songStart + songLength
    const seekToStart = () => { try { audio.currentTime = songStart } catch { /* not seekable yet */ } }
    const keepInClip = () => { if (audio.currentTime >= end || audio.currentTime < songStart - 1) seekToStart() }
    audio.preload = 'auto'
    audio.src = songUrl
    audio.addEventListener('loadedmetadata', seekToStart)
    audio.addEventListener('timeupdate', keepInClip)
    audio.addEventListener('ended', seekToStart)
    seekToStart()
    return () => {
      audio.pause()
      audio.removeEventListener('loadedmetadata', seekToStart)
      audio.removeEventListener('timeupdate', keepInClip)
      audio.removeEventListener('ended', seekToStart)
    }
  }, [story?._id, songUrl, songStart, songLength])

  // Play / pause the song with the story (hold-to-pause, loading, activity sheet). Mute only silences
  // it — it keeps playing so synced lyrics stay in time.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !songUrl) return
    audio.muted = muted
    if (isPaused) audio.pause()
    else audio.play().catch(onPlayRefused)
  }, [story?._id, songUrl, isPaused, muted, onPlayRefused])

  useEffect(() => () => { audioRef.current?.pause(); audioRef.current = null }, [])

  // Keyboard + body scroll lock.
  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') { if (isSheetOpen) setIsSheetOpen(false); else onClose?.() }
      else if (isSheetOpen) return
      else if (event.key === 'ArrowRight') next()
      else if (event.key === 'ArrowLeft') previous()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, previous, onClose, isSheetOpen])

  useEffect(() => {
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = original; window.clearTimeout(holdTimerRef.current) }
  }, [])

  const videoLimit = () => {
    const video = videoRef.current
    const declared = Number(story?.duration) || 0
    const natural = video && Number.isFinite(video.duration) ? video.duration : declared
    return Math.min(MAX_VIDEO_SECONDS, natural || declared || MAX_VIDEO_SECONDS)
  }

  const onVideoTime = () => {
    const video = videoRef.current
    if (!video) return
    const limit = videoLimit()
    if (video.currentTime >= limit) { next(); return }
    setProgress(video.currentTime / limit)
  }

  const onPointerDown = event => {
    if (event.target.closest('button, a')) return
    pointerRef.current = { x: event.clientX, y: event.clientY, t: Date.now() }
    holdTimerRef.current = window.setTimeout(() => setIsHeld(true), HOLD_MS)
  }

  const onPointerUp = event => {
    window.clearTimeout(holdTimerRef.current)
    const start = pointerRef.current
    pointerRef.current = null
    setIsHeld(false)
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (dy > SWIPE_PX * 1.5 && Math.abs(dy) > Math.abs(dx)) return onClose?.()
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? nextGroup() : previousGroup()
    if (Date.now() - start.t > HOLD_MS) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (event.clientX - rect.left < rect.width * 0.3) previous()
    else next()
  }

  if (!group || !story) return null
  const partner = group.foodPartner || {}

  return createPortal(<div className="st-viewer" role="dialog" aria-modal="true" aria-label={`${partner.name || 'Restaurant'} story`}>
    <button type="button" className="st-viewer__backdrop" aria-label="Close story" onClick={onClose} />
    {groupIndex > 0 && <button type="button" className="st-viewer__side st-viewer__side--prev" aria-label="Previous restaurant" onClick={previousGroup}><ChevronLeft size={22} strokeWidth={1.5} /></button>}
    <div className="st-viewer__frame">
      <div
        className="st-viewer__stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { window.clearTimeout(holdTimerRef.current); pointerRef.current = null; setIsHeld(false) }}
        onContextMenu={event => event.preventDefault()}
      >
        {story.mediaType === 'video'
          ? <video
              key={story._id}
              ref={videoRef}
              className="st-viewer__media"
              src={story.mediaUrl}
              autoPlay
              playsInline
              muted={muted || Boolean(songUrl)}
              onLoadedData={() => setLoadedId(story._id)}
              onError={() => setLoadedId(story._id)}
              onTimeUpdate={onVideoTime}
              onEnded={next}
            />
          : <img key={story._id} className="st-viewer__media" src={story.mediaUrl} alt={`${partner.name || 'Restaurant'} story`} draggable="false" onLoad={() => setLoadedId(story._id)} onError={() => setLoadedId(story._id)} />}
        {story.song?.sticker && <SongOverlay key={`song-${story._id}`} song={story.song} getTime={songUrl ? getSongTime : null} />}
        {!isReady && <span className="st-viewer__spinner" aria-hidden="true" />}
        <div className="st-viewer__top">
          <div className="st-viewer__bars" aria-hidden="true">
            {group.stories.map((item, index) => <span key={item._id} className="st-viewer__bar"><span style={{ transform: `scaleX(${index < storyIndex ? 1 : index === storyIndex ? progress : 0})` }} /></span>)}
          </div>
          <div className="st-viewer__head">
            {showStoreLink && partner._id
              ? <Link to={`/food-partner/${partner._id}`} className="st-viewer__who" onClick={onClose}>
                <StoryAvatar partner={partner} size={32} />
                <span className="st-viewer__name">{partner.name || 'Restaurant'}</span>
                <span className="st-viewer__time tabular">{timeAgo(story.createdAt)}</span>
              </Link>
              : <span className="st-viewer__who">
                <StoryAvatar partner={partner} size={32} />
                <span className="st-viewer__name">{partner.name || 'Restaurant'}</span>
                <span className="st-viewer__time tabular">{timeAgo(story.createdAt)}</span>
              </span>}
            <div className="st-viewer__tools">
              {hasSound && <button type="button" className="st-viewer__icon" onClick={() => setMuted(value => !value)} aria-label={muted ? 'Unmute story' : 'Mute story'}>{muted ? <VolumeX size={20} strokeWidth={1.5} /> : <Volume2 size={20} strokeWidth={1.5} />}</button>}
              <button type="button" className="st-viewer__icon" onClick={onClose} aria-label="Close story"><X size={22} strokeWidth={1.5} /></button>
            </div>
          </div>
          {story.song?.title && <div className="st-viewer__song" aria-label={`Song: ${story.song.title}${story.song.artist ? ` by ${story.song.artist}` : ''}`}>
            <Music size={12} strokeWidth={1.75} aria-hidden="true" />
            <span>{story.song.title}{story.song.artist ? ` · ${story.song.artist}` : ''}</span>
          </div>}
        </div>
        {((showStoreLink && partner._id) || canLike || showViewers) && <div className="st-viewer__bottom">
          {showViewers && <button type="button" className="st-viewer__activity" onClick={() => setIsSheetOpen(true)} aria-label={`Activity: ${story.viewCount || 0} views, ${story.likeCount || 0} likes`}>
            <Eye size={18} strokeWidth={1.75} aria-hidden="true" /><span className="tabular">{story.viewCount || 0}</span>
            <Heart size={16} strokeWidth={1.75} aria-hidden="true" /><span className="tabular">{story.likeCount || 0}</span>
          </button>}
          {showStoreLink && partner._id && <Link to={`/food-partner/${partner._id}`} className="st-viewer__visit" onClick={onClose}><Store size={16} strokeWidth={1.5} aria-hidden="true" />Visit store</Link>}
          {canLike && <button type="button" className={`st-viewer__like${liked ? ' is-liked' : ''}${likePop === story._id ? ' is-pop' : ''}`} onClick={toggleLike} aria-pressed={liked} aria-label={liked ? 'Unlike story' : 'Like story'}>
            <Heart size={26} strokeWidth={1.75} fill={liked ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>}
        </div>}
      </div>
      {isSheetOpen && <>
        <button type="button" className="st-sheet__scrim" aria-label="Close activity" onClick={() => setIsSheetOpen(false)} />
        <section className="st-sheet" role="dialog" aria-label="Story activity">
          <div className="st-sheet__head">
            <span className="st-sheet__grip" aria-hidden="true" />
            <h2>Activity</h2>
            <button type="button" className="st-viewer__icon" onClick={() => setIsSheetOpen(false)} aria-label="Close activity"><X size={20} strokeWidth={1.5} /></button>
          </div>
          <StoryViewersList storyId={story._id} tone="dark" />
        </section>
      </>}
    </div>
    {groupIndex < groups.length - 1 && <button type="button" className="st-viewer__side st-viewer__side--next" aria-label="Next restaurant" onClick={nextGroup}><ChevronRight size={22} strokeWidth={1.5} /></button>}
  </div>, document.body)
}

export default StoryViewer
