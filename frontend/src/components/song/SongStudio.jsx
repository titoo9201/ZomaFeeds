import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, X, Search, Play, Pause, Square, Music, Ban } from 'lucide-react'
import api from '../../config/api'
import SongOverlay from './SongOverlay'
import { CLIP_OPTIONS, DEFAULT_CLIP, MAX_CLIP, MIN_CLIP, STYLE_OPTIONS, clipLyrics, formatClock, hasLyricText, seededBars } from './songStyles'
import '../../styles/song-studio.css'

const WINDOW_RATIO = 0.36 // clip window width as a share of the waveform strip
const BAR_STEP = 6 // px per waveform bar (3px bar + 3px gap)
const DEFAULT_POSITION = { x: 50, y: 42 }

// Style picker swatches: an "Aa" in each lyrics style, then the two stickers and "music only".
const StyleSwatch = ({ id }) => {
  if (id === 'sticker-compact') return <span className="ss-swatch ss-swatch--card"><i /><b /></span>
  if (id === 'sticker-art') return <span className="ss-swatch ss-swatch--art"><Music size={14} strokeWidth={2} aria-hidden="true" /></span>
  if (id === 'none') return <Ban size={18} strokeWidth={1.75} aria-hidden="true" />
  return <span className={`ss-swatch ss-swatch--${id}`}>Aa</span>
}

// Instagram-style music editor for reels and stories, full screen over the page:
//   1. search (JioSaavn via /api/songs/search) with previews,
//   2. edit on top of the actual photo/video: lyrics (LRCLIB via /api/songs/lyrics) or sticker style,
//      drag the sticker, choose the clip length, scroll the waveform to pick the part that plays.
// Done → onDone(song) with { id, title, artist, image, url, duration, startTime, clipDuration, lyrics, sticker }.
const SongStudio = ({ initialSong, mediaUrl, mediaType, videoDuration, onDone, onClose }) => {
  const [step, setStep] = useState(initialSong ? 'edit' : 'search')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [previewId, setPreviewId] = useState('')

  const [track, setTrack] = useState(() => initialSong ? { id: initialSong.id, title: initialSong.title, artist: initialSong.artist, image: initialSong.image, url: initialSong.url, duration: initialSong.duration } : null)
  const [trackDuration, setTrackDuration] = useState(() => Number(initialSong?.duration) || 0)
  const [start, setStart] = useState(() => Number(initialSong?.startTime) || 0)
  const [clip, setClip] = useState(() => Number(initialSong?.clipDuration) || DEFAULT_CLIP)
  const [lyrics, setLyrics] = useState({ status: 'idle', lines: [] })
  const [style, setStyle] = useState(() => initialSong?.sticker?.style || 'none')
  const [position, setPosition] = useState(() => initialSong?.sticker ? { x: initialSong.sticker.x ?? 50, y: initialSong.sticker.y ?? 42 } : DEFAULT_POSITION)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isDurationOpen, setIsDurationOpen] = useState(false)
  const [stripWidth, setStripWidth] = useState(320)

  const audioRef = useRef(null)
  const startRef = useRef(start)
  const clipRef = useRef(clip)
  const styleTouchedRef = useRef(Boolean(initialSong))
  const autoStartRef = useRef(!initialSong)
  const stripRef = useRef(null)
  const stripWrapRef = useRef(null)
  const programmaticScrollRef = useRef(false)
  const scrollTimerRef = useRef(null)
  const playheadRef = useRef(null)
  const dragRef = useRef(null)

  useEffect(() => { startRef.current = start }, [start])
  useEffect(() => { clipRef.current = clip }, [clip])

  const ensureAudio = () => {
    if (!audioRef.current) audioRef.current = new Audio()
    return audioRef.current
  }

  // Page underneath: no scrolling, and Escape closes only this layer (capture phase, so an
  // enclosing dialog's own Escape handler doesn't fire too).
  useEffect(() => {
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = event => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.body.style.overflow = original
      window.removeEventListener('keydown', onKey, true)
      window.clearTimeout(scrollTimerRef.current)
      const audio = audioRef.current
      if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load() }
    }
  }, [onClose])

  // ---------- Search ----------
  useEffect(() => {
    if (step !== 'search' || !query.trim()) { setResults([]); return undefined }
    let cancelled = false
    const searchTerm = query.trim()
    const runSearch = attempt => {
      setIsSearching(true)
      setSearchError('')
      api.get('/api/songs/search', { params: { query: searchTerm } })
        .then(({ data }) => { if (!cancelled) setResults(data.songs || []) })
        .catch(requestError => {
          if (cancelled) return
          const isTransient = !requestError.response || requestError.response.status >= 500
          if (isTransient && attempt === 1) {
            setSearchError('Music search is waking up, retrying...')
            window.setTimeout(() => { if (!cancelled) runSearch(2) }, 4000)
            return
          }
          setSearchError('Could not search music right now.')
        })
        .finally(() => { if (!cancelled) setIsSearching(false) })
    }
    const timer = window.setTimeout(() => runSearch(1), 400)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [query, step])

  const togglePreview = song => {
    const audio = ensureAudio()
    if (previewId === song.id) { audio.pause(); setPreviewId(''); return }
    audio.src = song.previewUrl
    audio.currentTime = 0
    audio.play().catch(() => {})
    audio.onended = () => setPreviewId('')
    setPreviewId(song.id)
  }

  const chooseTrack = song => {
    audioRef.current?.pause()
    setPreviewId('')
    setTrack({ id: song.id, title: song.title, artist: song.artist, image: song.image, url: song.previewUrl, duration: song.duration })
    setTrackDuration(Number(song.duration) || 0)
    setStart(0)
    setLyrics({ status: 'idle', lines: [] })
    autoStartRef.current = true
    if (!styleTouchedRef.current) setStyle('none')
    setStep('edit')
  }

  // ---------- Edit: playback ----------
  const playFrom = useCallback(time => {
    if (!track?.url) return
    const audio = ensureAudio()
    audio.onended = null
    if (audio.src !== track.url) audio.src = track.url
    const seek = () => { try { audio.currentTime = time } catch { /* not seekable yet */ } }
    if (audio.readyState >= 1) seek()
    else audio.addEventListener('loadedmetadata', seek, { once: true })
    audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false))
  }, [track])

  // ---------- Edit: lyrics ----------
  useEffect(() => {
    if (step !== 'edit' || !track?.title) return undefined
    let cancelled = false
    setLyrics({ status: 'loading', lines: [] })
    api.get('/api/songs/lyrics', { params: { title: track.title, artist: track.artist || '', duration: track.duration || '' } })
      .then(({ data }) => {
        if (cancelled) return
        const lines = Array.isArray(data.lines) && data.lines.length ? data.lines : (track.id === initialSong?.id ? initialSong?.lyrics || [] : [])
        setLyrics({ status: hasLyricText(lines) ? 'ready' : 'none', lines })
      })
      .catch(() => {
        if (cancelled) return
        const lines = track.id === initialSong?.id ? initialSong?.lyrics || [] : []
        setLyrics({ status: hasLyricText(lines) ? 'ready' : 'none', lines })
      })
    return () => { cancelled = true }
  }, [step, track, initialSong])

  // A freshly picked song starts just before its first sung line (skips long intros), and shows
  // lyrics by default when it has them — like Instagram.
  useEffect(() => {
    if (lyrics.status !== 'ready' && lyrics.status !== 'none') return
    if (autoStartRef.current) {
      autoStartRef.current = false
      const firstSung = lyrics.lines.find(line => line.text)
      if (firstSung && firstSung.time > 1) {
        const next = Math.max(0, firstSung.time - 0.5)
        setStart(next)
        startRef.current = next
        playFrom(next)
      }
    }
    if (!styleTouchedRef.current) setStyle(lyrics.status === 'ready' ? 'lyrics-bold' : 'sticker-compact')
  }, [lyrics, playFrom])

  const stop = () => { audioRef.current?.pause(); setIsPlaying(false) }

  useEffect(() => {
    if (step !== 'edit' || !track?.url) return undefined
    const audio = ensureAudio()
    const onMeta = () => { if (Number.isFinite(audio.duration) && audio.duration > 0) setTrackDuration(previous => previous || audio.duration) }
    const keepInClip = () => {
      const from = startRef.current
      if (audio.currentTime >= from + clipRef.current || audio.currentTime < from - 0.5) audio.currentTime = from
    }
    const onPause = () => setIsPlaying(false)
    const onPlay = () => setIsPlaying(true)
    audio.addEventListener('loadedmetadata', onMeta)
    audio.addEventListener('timeupdate', keepInClip)
    audio.addEventListener('ended', keepInClip)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('play', onPlay)
    playFrom(startRef.current)
    return () => {
      audio.pause()
      audio.removeEventListener('loadedmetadata', onMeta)
      audio.removeEventListener('timeupdate', keepInClip)
      audio.removeEventListener('ended', keepInClip)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('play', onPlay)
    }
  }, [step, track, playFrom])

  // Playhead on the progress line — moved directly (no re-render per frame).
  useEffect(() => {
    if (step !== 'edit') return undefined
    let frame
    const loop = () => {
      const audio = audioRef.current
      if (playheadRef.current && audio) {
        const progress = Math.min(1, Math.max(0, (audio.currentTime - startRef.current) / clipRef.current))
        playheadRef.current.style.left = `${progress * 100}%`
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [step])

  const getTime = useCallback(() => {
    const audio = audioRef.current
    return audio && audio.src && audio.currentTime >= startRef.current - 0.5 ? audio.currentTime : startRef.current
  }, [])

  // ---------- Edit: clip length + waveform ----------
  const total = trackDuration || 180
  const maxClip = Math.max(MIN_CLIP, Math.min(MAX_CLIP, videoDuration ? Math.floor(videoDuration) : MAX_CLIP, trackDuration ? Math.floor(trackDuration) : MAX_CLIP))
  const clipOptions = CLIP_OPTIONS.filter(option => option <= maxClip)
  const safeClip = Math.min(clip, maxClip)
  useEffect(() => { if (clip > maxClip) setClip(maxClip) }, [clip, maxClip])

  const maxStart = Math.max(0, total - safeClip)
  const windowPx = Math.round(stripWidth * WINDOW_RATIO)
  const pxPerSec = windowPx / safeClip
  const pad = Math.max(0, (stripWidth - windowPx) / 2)
  const trackPx = Math.max(windowPx, total * pxPerSec)
  const barCount = Math.max(24, Math.floor(trackPx / BAR_STEP))
  const bars = useMemo(() => seededBars(track?.id || track?.title, barCount), [track, barCount])

  useLayoutEffect(() => {
    if (step !== 'edit') return undefined
    const wrap = stripWrapRef.current
    if (!wrap) return undefined
    const measure = () => setStripWidth(wrap.clientWidth || 320)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [step])

  // Keep the scroll position in step with the clip start (scale changes, auto-start, clip length).
  // While the user scrolls, start is derived from scrollLeft, so this is a no-op then.
  useLayoutEffect(() => {
    const strip = stripRef.current
    if (!strip || step !== 'edit') return
    const target = Math.round(start * pxPerSec)
    if (Math.abs(strip.scrollLeft - target) > 1) {
      programmaticScrollRef.current = true
      strip.scrollLeft = target
    }
  }, [pxPerSec, step, track, start])

  const onStripScroll = event => {
    if (programmaticScrollRef.current) { programmaticScrollRef.current = false; return }
    const next = Math.min(maxStart, Math.max(0, event.currentTarget.scrollLeft / pxPerSec))
    setStart(next)
    startRef.current = next
    window.clearTimeout(scrollTimerRef.current)
    scrollTimerRef.current = window.setTimeout(() => playFrom(startRef.current), 180)
  }

  // Mouse drag on desktop (touch scrolls natively); the wheel scrolls sideways.
  const onStripPointerDown = event => {
    if (event.pointerType !== 'mouse' || !stripRef.current) return
    dragRef.current = { x: event.clientX, scroll: stripRef.current.scrollLeft }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const onStripPointerMove = event => {
    if (!dragRef.current || !stripRef.current) return
    stripRef.current.scrollLeft = dragRef.current.scroll - (event.clientX - dragRef.current.x)
  }
  const onStripPointerUp = () => { dragRef.current = null }
  const onStripWheel = event => { if (stripRef.current && Math.abs(event.deltaY) > Math.abs(event.deltaX)) stripRef.current.scrollLeft += event.deltaY }

  const pickClip = value => {
    setIsDurationOpen(false)
    const nextClip = Math.min(maxClip, value)
    const nextStart = Math.min(startRef.current, Math.max(0, total - nextClip))
    setClip(nextClip)
    clipRef.current = nextClip
    setStart(nextStart)
    startRef.current = nextStart
    playFrom(nextStart)
  }

  const pickStyle = id => { styleTouchedRef.current = true; setStyle(id) }

  const availableStyles = STYLE_OPTIONS.filter(option => !option.needsLyrics || lyrics.status === 'ready')
  const effectiveStyle = availableStyles.some(option => option.id === style) ? style : (lyrics.status === 'loading' ? style : 'sticker-compact')
  const clipLines = useMemo(() => clipLyrics(lyrics.lines, start, safeClip), [lyrics.lines, start, safeClip])
  const previewSong = track ? { ...track, startTime: start, lyrics: lyrics.lines, sticker: { style: effectiveStyle, ...position } } : null

  const done = () => {
    if (!track) return
    stop()
    const finalStyle = effectiveStyle.startsWith('lyrics-') && !hasLyricText(clipLines) ? 'sticker-compact' : effectiveStyle
    onDone({
      id: track.id,
      title: track.title,
      artist: track.artist,
      image: track.image,
      url: track.url,
      duration: trackDuration ? Math.round(trackDuration) : undefined,
      startTime: Math.round(start * 10) / 10,
      clipDuration: safeClip,
      lyrics: finalStyle.startsWith('lyrics-') ? clipLines : [],
      sticker: { style: finalStyle, x: Math.round(position.x), y: Math.round(position.y) },
    })
  }

  const backToSearch = () => { stop(); setIsDurationOpen(false); setStep('search') }

  // ---------- Render ----------
  const stage = <div className="ss-stage__media" aria-hidden="true">
    {mediaUrl
      ? (mediaType === 'video' ? <video src={mediaUrl} muted autoPlay loop playsInline /> : <img src={mediaUrl} alt="" />)
      : <span className="ss-stage__blank"><Music size={40} strokeWidth={1.25} /></span>}
  </div>

  const content = step === 'search'
    ? <div className="ss-search">
      <div className="ss-search__head">
        <button type="button" className="ss-icon-btn" onClick={track ? () => setStep('edit') : onClose} aria-label={track ? 'Back to editing' : 'Close music'}>{track ? <ChevronLeft size={22} strokeWidth={1.75} /> : <X size={22} strokeWidth={1.75} />}</button>
        <h2>Music</h2>
        <span className="ss-icon-btn ss-icon-btn--spacer" aria-hidden="true" />
      </div>
      <label className="ss-search__field">
        <Search size={16} strokeWidth={1.75} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search music" aria-label="Search music" autoFocus />
      </label>
      <div className="ss-search__body">
        {isSearching && <p className="ss-note" role="status">Searching...</p>}
        {searchError && <p className="ss-note ss-note--error" role="alert">{searchError}</p>}
        {!query.trim() && !isSearching && <p className="ss-note">Search a song or an artist to add it.</p>}
        {query.trim() && !isSearching && !searchError && results.length === 0 && <p className="ss-note">No songs found.</p>}
        <ul className="ss-results">
          {results.map(song => <li key={song.id}>
            <button type="button" className="ss-result" onClick={() => chooseTrack(song)}>
              {song.image ? <img src={song.image} alt="" /> : <span className="ss-result__disc"><Music size={18} strokeWidth={1.5} aria-hidden="true" /></span>}
              <span className="ss-result__text"><strong>{song.title}</strong><span>{song.artist}{song.duration ? ` · ${formatClock(song.duration)}` : ''}</span></span>
            </button>
            <button type="button" className={`ss-preview${previewId === song.id ? ' is-playing' : ''}`} onClick={() => togglePreview(song)} aria-label={previewId === song.id ? `Pause ${song.title}` : `Preview ${song.title}`}>
              {previewId === song.id ? <Pause size={14} strokeWidth={2} fill="currentColor" /> : <Play size={14} strokeWidth={2} fill="currentColor" />}
            </button>
          </li>)}
        </ul>
      </div>
    </div>
    : <div className="ss-edit">
      {stage}
      <div className="ss-scrim ss-scrim--top" aria-hidden="true" />
      <div className="ss-scrim ss-scrim--bottom" aria-hidden="true" />
      {previewSong && <SongOverlay song={previewSong} getTime={getTime} editable onMove={setPosition} />}

      <div className="ss-top">
        <button type="button" className="ss-icon-btn ss-icon-btn--glass" onClick={backToSearch} aria-label="Choose another song"><ChevronLeft size={22} strokeWidth={1.75} /></button>
        <div className="ss-top__song">
          {track?.image ? <img src={track.image} alt="" /> : <Music size={14} strokeWidth={1.75} aria-hidden="true" />}
          <span><strong>{track?.title}</strong>{track?.artist && <small>{track.artist}</small>}</span>
        </div>
        <button type="button" className="ss-done" onClick={done}>Done</button>
      </div>

      <div className="ss-controls">
        <p className="ss-hint">{lyrics.status === 'loading' ? 'Looking for lyrics...' : lyrics.status === 'none' ? 'No synced lyrics for this song — pick a sticker' : 'Drag the sticker to move it'}</p>
        <div className="ss-styles" role="radiogroup" aria-label="How the song looks">
          {availableStyles.map(option => <button key={option.id} type="button" role="radio" aria-checked={effectiveStyle === option.id} className={`ss-style${effectiveStyle === option.id ? ' is-active' : ''}`} onClick={() => pickStyle(option.id)} aria-label={option.label} title={option.label}>
            <StyleSwatch id={option.id} />
          </button>)}
        </div>

        <div className="ss-timeline">
          <div className="ss-clip">
            <button type="button" className="ss-clip__btn" onClick={() => setIsDurationOpen(open => !open)} aria-haspopup="true" aria-expanded={isDurationOpen} aria-label={`Clip length ${safeClip} seconds`}>{safeClip}</button>
            {isDurationOpen && <ul className="ss-clip__menu" role="menu">
              {clipOptions.map(option => <li key={option}><button type="button" role="menuitem" className={option === safeClip ? 'is-active' : ''} onClick={() => pickClip(option)}>{option}s</button></li>)}
            </ul>}
          </div>
          <div className="ss-progress" aria-hidden="true">
            <span className="ss-progress__line" />
            {clipLines.filter(line => line.text && line.time >= start).map(line => <span key={line.time} className="ss-progress__dot" style={{ left: `${((line.time - start) / safeClip) * 100}%` }} />)}
            <span className="ss-progress__head" ref={playheadRef} />
          </div>
          <button type="button" className="ss-play" onClick={isPlaying ? stop : () => playFrom(start)} aria-label={isPlaying ? 'Stop' : 'Play the clip'}>
            {isPlaying ? <Square size={12} strokeWidth={2} fill="currentColor" /> : <Play size={14} strokeWidth={2} fill="currentColor" />}
          </button>
        </div>

        <div className="ss-wave" ref={stripWrapRef}>
          <span className="ss-wave__window" style={{ left: pad, width: windowPx }} aria-hidden="true" />
          <div
            className="ss-wave__scroller"
            ref={stripRef}
            onScroll={onStripScroll}
            onPointerDown={onStripPointerDown}
            onPointerMove={onStripPointerMove}
            onPointerUp={onStripPointerUp}
            onPointerCancel={onStripPointerUp}
            onWheel={onStripWheel}
            role="slider"
            tabIndex={0}
            aria-label="Part of the song that plays"
            aria-valuemin={0}
            aria-valuemax={Math.round(maxStart)}
            aria-valuenow={Math.round(start)}
            aria-valuetext={`${formatClock(start)} to ${formatClock(start + safeClip)}`}
            onKeyDown={event => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
              event.preventDefault()
              stripRef.current.scrollLeft += (event.key === 'ArrowRight' ? 1 : -1) * pxPerSec
            }}
          >
            <div className="ss-wave__track" style={{ width: trackPx + pad * 2, paddingLeft: pad, paddingRight: pad }}>
              <div className="ss-wave__bars">{bars.map((height, index) => <span key={index} style={{ height: `${Math.round(height * 100)}%` }} />)}</div>
            </div>
          </div>
          <span className="ss-wave__frame" style={{ left: pad, width: windowPx }} aria-hidden="true" />
        </div>
        <p className="ss-range tabular">{formatClock(start)} – {formatClock(start + safeClip)}{trackDuration ? ` of ${formatClock(trackDuration)}` : ''}</p>
      </div>
    </div>

  return createPortal(<div className="ss-layer" role="dialog" aria-modal="true" aria-label="Add music">
    <button type="button" className="ss-backdrop" aria-label="Close music" onClick={onClose} />
    <div className="ss-phone">{content}</div>
  </div>, document.body)
}

export default SongStudio
