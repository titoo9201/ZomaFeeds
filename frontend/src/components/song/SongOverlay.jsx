import { useEffect, useRef, useState } from 'react'
import { Music } from 'lucide-react'
import { activeLineIndex } from './songStyles'
import '../../styles/song-overlay.css'

const EMPTY = []
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

// What the lyric styles show at `time`: the current line index and, for the typewriter, how many
// characters of it are typed so far.
const lyricState = (lines, style, time) => {
  const index = activeLineIndex(lines, time)
  if (style !== 'lyrics-typewriter' || index < 0) return { index, chars: Infinity }
  const line = lines[index]
  const nextTime = lines[index + 1]?.time ?? line.time + 3
  const span = Math.min(2.5, Math.max(0.6, (nextTime - line.time) * 0.8))
  return { index, chars: Math.ceil(Math.min(1, (time - line.time) / span) * line.text.length) }
}

// The song as shown on a reel/story (and in the editor): synced lyrics in one of four styles, or a
// music sticker. Sizes use container units, so it scales with whatever frame it sits in.
//   song     { title, artist, image, startTime, lyrics: [{time, text}], sticker: { style, x, y } }
//   getTime  () => current playback second in the track (null/undefined → shows the clip's start)
//   editable drag to move (editor only) → onMove({ x, y }) in % of the frame
const SongOverlay = ({ song, getTime, editable = false, onMove }) => {
  const style = song?.sticker?.style
  const lines = song?.lyrics?.length ? song.lyrics : EMPTY
  const isLyrics = Boolean(style?.startsWith('lyrics-')) && lines.length > 0
  const startTime = Number(song?.startTime) || 0
  const [state, setState] = useState(() => lyricState(lines, style, startTime))
  const rootRef = useRef(null)

  useEffect(() => {
    if (!isLyrics) return undefined
    let frame
    const loop = () => {
      const raw = getTime?.()
      const next = lyricState(lines, style, Number.isFinite(raw) ? raw : startTime)
      setState(previous => previous.index === next.index && previous.chars === next.chars ? previous : next)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [isLyrics, lines, style, getTime, startTime])

  if (!style || style === 'none') return null
  const x = clamp(Number(song.sticker.x) || 50, 5, 95)
  const y = clamp(Number(song.sticker.y) || 45, 8, 92)

  const onPointerDown = event => {
    if (!editable || !onMove || !rootRef.current) return
    event.preventDefault()
    const frame = rootRef.current.getBoundingClientRect()
    const grabX = event.clientX - (frame.left + (x / 100) * frame.width)
    const grabY = event.clientY - (frame.top + (y / 100) * frame.height)
    const target = event.currentTarget
    target.setPointerCapture?.(event.pointerId)
    const move = moveEvent => onMove({
      x: clamp(((moveEvent.clientX - grabX - frame.left) / frame.width) * 100, 5, 95),
      y: clamp(((moveEvent.clientY - grabY - frame.top) / frame.height) * 100, 8, 92),
    })
    const up = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up) }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
    target.addEventListener('pointercancel', up)
  }

  const current = isLyrics && state.index >= 0 ? lines[state.index] : null
  const text = current?.text || ''
  const placeholder = editable ? <span className="so-placeholder"><Music size={18} strokeWidth={1.75} aria-hidden="true" /></span> : null

  let content
  if (style === 'sticker-compact') {
    content = <div className="so-card">
      {song.image ? <img src={song.image} alt="" draggable="false" /> : <span className="so-card__disc"><Music size={14} strokeWidth={1.75} aria-hidden="true" /></span>}
      <span className="so-card__text"><strong>{song.title}</strong>{song.artist && <span>{song.artist}</span>}</span>
    </div>
  } else if (style === 'sticker-art') {
    content = <div className="so-art">
      <span className="so-art__cover">
        {song.image ? <img src={song.image} alt="" draggable="false" /> : <Music size={32} strokeWidth={1.5} aria-hidden="true" />}
        <span className="so-eq" aria-hidden="true"><i /><i /><i /></span>
      </span>
      <strong>{song.title}</strong>
      {song.artist && <span>{song.artist}</span>}
    </div>
  } else if (!isLyrics) {
    content = placeholder
  } else if (style === 'lyrics-bold') {
    content = text ? <p key={state.index} className="so-bold">{text}</p> : placeholder
  } else if (style === 'lyrics-italic') {
    content = text ? <p key={state.index} className="so-italic">{text}</p> : placeholder
  } else if (style === 'lyrics-typewriter') {
    const shown = Math.min(text.length, state.chars)
    content = text ? <p className="so-type"><span>{text.slice(0, shown)}</span><span className="so-type__caret" aria-hidden="true" /><span className="so-type__rest" aria-hidden="true">{text.slice(shown)}</span></p> : placeholder
  } else {
    // Blank lines mark instrumental gaps — skip them for the dimmed lines around the current one.
    let previous = ''
    for (let i = state.index - 1; i >= 0 && !previous; i--) previous = lines[i].text
    let next = ''
    for (let i = state.index + 1; i < lines.length && !next; i++) next = lines[i].text
    content = <div className="so-karaoke" key={state.index}>
      {previous && <p className="is-dim">{previous}</p>}
      {text ? <p className="is-current">{text}</p> : placeholder}
      {next && <p className="is-dim">{next}</p>}
    </div>
  }

  return <div className={`so-root${editable ? ' is-editable' : ''}`} ref={rootRef} aria-hidden={editable ? undefined : 'true'}>
    <div className={`so-sticker so-sticker--${style}`} style={{ left: `${x}%`, top: `${y}%` }} onPointerDown={onPointerDown} aria-label={editable ? 'Drag to move the song sticker' : undefined}>
      {content}
    </div>
  </div>
}

export default SongOverlay
