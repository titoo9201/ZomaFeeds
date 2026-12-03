import { useState } from 'react'
import { Music, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import SongStudio from './song/SongStudio'
import { MAX_CLIP, MIN_CLIP, formatClock, styleLabel } from './song/songStyles'
import '../styles/song-picker.css'

// Song row for the reel and story forms: "Add music" opens the full-screen Instagram-style editor
// (SongStudio) over the actual photo/video; once picked it shows the track, clip and style with
// Edit / Remove. Same props for reels (CreateFood, ManageFood) and stories (StoriesManager).
const SongPicker = ({ selectedSong, onSelect, onRemove, videoDuration, mediaUrl, mediaType }) => {
  const [isOpen, setIsOpen] = useState(false)

  const isVideoTooShort = typeof videoDuration === 'number' && videoDuration > 0 && videoDuration < MIN_CLIP
  if (isVideoTooShort) return <div className="song-picker">
    <p className="song-picker-note">This video is only {formatClock(videoDuration)} long — it needs to be at least {MIN_CLIP} seconds to add music.</p>
    {selectedSong && <button type="button" className="song-picker-chip-btn song-picker-chip-btn--danger" onClick={onRemove}>Remove music</button>}
  </div>

  const start = Number(selectedSong?.startTime) || 0
  const clip = Number(selectedSong?.clipDuration) || MAX_CLIP

  return <div className="song-picker">
    {selectedSong
      ? <div className="song-picker-selected">
        {selectedSong.image ? <img className="song-picker-cover" src={selectedSong.image} alt="" /> : <span className="song-picker-cover song-picker-cover--blank" aria-hidden="true"><Music size={18} strokeWidth={1.5} /></span>}
        <span className="song-picker-info">
          <strong>{selectedSong.title}</strong>
          <span>{selectedSong.artist}</span>
          <span className="song-picker-meta">{formatClock(start)} – {formatClock(start + clip)} · {clip}s · {styleLabel(selectedSong.sticker?.style)}</span>
        </span>
        <span className="song-picker-actions">
          <button type="button" className="song-picker-chip-btn" onClick={() => setIsOpen(true)}><Pencil size={14} strokeWidth={1.75} aria-hidden="true" />Edit</button>
          <button type="button" className="song-picker-chip-btn song-picker-chip-btn--danger" onClick={onRemove}><Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />Remove</button>
        </span>
      </div>
      : <button type="button" className="song-picker-add" onClick={() => setIsOpen(true)}>
        <span className="song-picker-add__icon" aria-hidden="true"><Music size={20} strokeWidth={1.75} /></span>
        <span className="song-picker-info">
          <strong>Add music</strong>
          <span>Search a song, pick the part that plays, and show its lyrics or a music sticker</span>
        </span>
        <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" className="song-picker-add__chevron" />
      </button>}

    {isOpen && <SongStudio
      initialSong={selectedSong}
      mediaUrl={mediaUrl}
      mediaType={mediaType}
      videoDuration={videoDuration}
      onClose={() => setIsOpen(false)}
      onDone={song => { onSelect(song); setIsOpen(false) }}
    />}
  </div>
}

export default SongPicker
