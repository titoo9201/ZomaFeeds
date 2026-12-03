// Shared helpers for the Instagram-style song editor (SongStudio) and the on-media song display
// (SongOverlay) used by reels and stories. Mirrors backend/src/utils/song.js.
export const MIN_CLIP = 5
export const MAX_CLIP = 30
export const DEFAULT_CLIP = 15
export const CLIP_OPTIONS = [5, 10, 15, 20, 25, 30]

export const STYLE_OPTIONS = [
  { id: 'lyrics-bold', label: 'Bold lyrics', needsLyrics: true },
  { id: 'lyrics-typewriter', label: 'Typewriter lyrics', needsLyrics: true },
  { id: 'lyrics-karaoke', label: 'Karaoke lyrics', needsLyrics: true },
  { id: 'lyrics-italic', label: 'Italic lyrics', needsLyrics: true },
  { id: 'sticker-compact', label: 'Music sticker', needsLyrics: false },
  { id: 'sticker-art', label: 'Album art sticker', needsLyrics: false },
  { id: 'none', label: 'Music only', needsLyrics: false },
]

export const styleLabel = id => STYLE_OPTIONS.find(option => option.id === id)?.label || 'Music only'

export const formatClock = seconds => {
  const total = Math.max(0, Math.round(seconds || 0))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// Index of the lyric line being sung at `time` (absolute seconds in the track), or -1 before the first.
export const activeLineIndex = (lines, time) => {
  let index = -1
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= time + 0.05) index = i
    else break
  }
  return index
}

// The lines a clip needs: the one already playing at its start, then every line that starts inside it.
export const clipLyrics = (lines, start, clip) => {
  if (!Array.isArray(lines) || !lines.length) return []
  const from = Math.max(0, activeLineIndex(lines, start))
  return lines.slice(from).filter(line => line.time < start + clip).slice(0, 80)
}

export const hasLyricText = lines => Array.isArray(lines) && lines.some(line => line.text)

// Deterministic pseudo-waveform (no audio analysis — the preview stream is cross-origin).
export const seededBars = (seed, count) => {
  let value = Array.from(String(seed || 'song')).reduce((sum, ch) => sum + ch.charCodeAt(0), 7)
  const bars = []
  for (let i = 0; i < count; i++) {
    value = (value * 9301 + 49297) % 233280
    bars.push(0.25 + (value / 233280) * 0.75)
  }
  return bars
}
