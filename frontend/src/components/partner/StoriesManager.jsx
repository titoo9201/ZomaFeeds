import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Trash2, Eye, Clock, Film, X, CloudUpload, AlertTriangle, Play, RefreshCw, Music, Heart } from 'lucide-react'
import { useSocketEvent } from '../../config/live'
import api from '../../config/api'
import StoryViewer from '../stories/StoryViewer'
import SongPicker from '../SongPicker'
import SongOverlay from '../song/SongOverlay'
import StoryViewersList from '../stories/StoryViewersList'
import '../../styles/partner.css'
import '../../styles/partner-stories.css'

const MAX_VIDEO_SECONDS = 30
const MAX_BYTES = 50 * 1024 * 1024
const IMAGE_SECONDS = 5

const timeLeft = (expiresAt, now) => {
  const ms = new Date(expiresAt).getTime() - now
  if (!Number.isFinite(ms) || ms <= 0) return 'Expired'
  const minutes = Math.floor(ms / 60000)
  if (minutes < 60) return `${Math.max(1, minutes)}m left`
  return `${Math.floor(minutes / 60)}h left`
}

// Reads a video's duration client-side (hidden <video> metadata) before uploading.
const readVideoDuration = file => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.preload = 'metadata'
  video.muted = true
  const cleanup = () => { URL.revokeObjectURL(url); video.removeAttribute('src'); video.load() }
  video.onloadedmetadata = () => {
    const finish = value => { cleanup(); resolve(value) }
    if (Number.isFinite(video.duration)) return finish(video.duration)
    // Some recorders report Infinity until the end is seeked once.
    video.ontimeupdate = () => { video.ontimeupdate = null; finish(video.duration) }
    video.currentTime = 1e7
  }
  video.onerror = () => { cleanup(); reject(new Error('unreadable')) }
  video.src = url
})

// Partner "Stories" card: active stories (thumb, time left, views) · add (photo / ≤30 s video, optional song) ·
// full-screen view · delete with confirmation.
const StoriesManager = ({ partner }) => {
  const [stories, setStories] = useState([])
  const [status, setStatus] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [isAdding, setIsAdding] = useState(false)
  const [viewIndex, setViewIndex] = useState(-1)
  const [confirmStory, setConfirmStory] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [activityStory, setActivityStory] = useState(null)

  const load = useCallback(() => {
    setStatus('loading')
    setLoadError('')
    return api.get('/api/stories/me')
      .then(({ data }) => { setStories(data.stories || []); setStatus('ready') })
      .catch(requestError => { setLoadError(requestError.response?.data?.message || 'Could not load your stories.'); setStatus('error') })
  }, [])

  useEffect(() => { load() }, [load])
  useSocketEvent('story:activity', ({ storyId, viewCount, likeCount } = {}) => {
    setStories(previous => previous.map(story => story._id === storyId ? { ...story, viewCount, likeCount } : story))
  })
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  const active = stories.filter(story => new Date(story.expiresAt).getTime() > now)

  const deleteStory = async () => {
    if (!confirmStory) return
    try {
      setIsDeleting(true)
      setDeleteError('')
      await api.delete(`/api/stories/${confirmStory._id}`)
      setStories(previous => previous.filter(story => story._id !== confirmStory._id))
      setConfirmStory(null)
    } catch (requestError) {
      setDeleteError(requestError.response?.data?.message || 'Could not delete this story.')
    } finally {
      setIsDeleting(false)
    }
  }

  // StoryViewer opens a group at its first unseen story — mark earlier ones seen to start at the tapped one.
  const viewerGroups = viewIndex >= 0 ? [{
    foodPartner: { _id: partner?._id, name: partner?.name || 'Your restaurant', profilePicture: partner?.profilePicture },
    stories: active.map((story, index) => ({ ...story, seen: index < viewIndex })),
  }] : []

  return <section className="pt-card ps-card" aria-label="Stories">
    <div className="ps-head">
      <div className="ps-head__text">
        <h2 className="pt-title-lg">Stories</h2>
        <p className="pt-label-sm pt-muted">Photos or videos up to 30 s, with music · disappear 24 hours after posting · tap the views to see who watched and liked</p>
      </div>
      <button type="button" className="pt-btn pt-btn--primary" onClick={() => setIsAdding(true)}><Plus size={16} strokeWidth={1.5} aria-hidden="true" />Add story</button>
    </div>

    {status === 'loading' ? <p className="ps-state pt-muted" role="status"><span className="loading-spinner" aria-hidden="true" />Loading stories...</p>
      : status === 'error' ? <div className="pt-alert ps-error" role="alert"><AlertTriangle size={18} strokeWidth={1.5} aria-hidden="true" /><span>{loadError}</span><button type="button" className="pt-btn pt-btn--soft" onClick={load}><RefreshCw size={14} strokeWidth={1.5} aria-hidden="true" />Retry</button></div>
        : <div className="ps-strip">
          <button type="button" className="ps-add" onClick={() => setIsAdding(true)}>
            <span className="ps-add__icon"><Plus size={20} strokeWidth={1.5} aria-hidden="true" /></span>
            <span className="pt-label-md">Add story</span>
          </button>
          {active.length === 0 && <p className="ps-empty pt-label-md pt-muted">No active stories. Post a photo or a short video — it shows up in nearby customers' story rings for 24 hours.</p>}
          {active.map((story, index) => <article className="ps-tile" key={story._id}>
            <button type="button" className="ps-tile__media" onClick={() => setViewIndex(index)} aria-label={`View story posted ${new Date(story.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}>
              {story.mediaType === 'video'
                ? <video src={story.mediaUrl} muted playsInline preload="metadata" />
                : <img src={story.mediaUrl} alt="" loading="lazy" />}
              {story.mediaType === 'video' && <span className="ps-tile__kind"><Play size={10} strokeWidth={1.75} fill="currentColor" aria-hidden="true" />{Math.round(story.duration || 0)}s</span>}
              {story.song?.title && <span className="ps-tile__song" title={`${story.song.title}${story.song.artist ? ` — ${story.song.artist}` : ''}`}><Music size={10} strokeWidth={1.75} aria-hidden="true" /><span>{story.song.title}</span></span>}
            </button>
            <button type="button" className="ps-tile__delete" onClick={() => { setDeleteError(''); setConfirmStory(story) }} aria-label="Delete story"><Trash2 size={14} strokeWidth={1.5} aria-hidden="true" /></button>
            <div className="ps-tile__meta">
              <span className="pt-label-sm pt-tabular"><Clock size={12} strokeWidth={1.75} aria-hidden="true" />{timeLeft(story.expiresAt, now)}</span>
              <button type="button" className="ps-tile__activity pt-label-sm pt-tabular" onClick={() => setActivityStory(story)} aria-label={`See who viewed this story: ${story.viewCount || 0} views, ${story.likeCount || 0} likes`}>
                <Eye size={12} strokeWidth={1.75} aria-hidden="true" />{story.viewCount || 0}
                <Heart size={12} strokeWidth={1.75} aria-hidden="true" />{story.likeCount || 0}
              </button>
            </div>
          </article>)}
        </div>}

    {isAdding && <AddStoryDialog onClose={() => setIsAdding(false)} onPosted={story => { setStories(previous => [story, ...previous]); setIsAdding(false) }} />}

    {confirmStory && <Dialog title="Delete this story?" onClose={() => !isDeleting && setConfirmStory(null)} size="sm">
      <p className="ps-dialog__copy">It disappears from customers' story rings right away. This can't be undone.</p>
      {deleteError && <div className="pt-alert" role="alert"><AlertTriangle size={18} strokeWidth={1.5} aria-hidden="true" />{deleteError}</div>}
      <div className="ps-dialog__actions">
        <button type="button" className="pt-btn pt-btn--soft" onClick={() => setConfirmStory(null)} disabled={isDeleting}>Cancel</button>
        <button type="button" className="pt-btn pt-btn--danger" onClick={deleteStory} disabled={isDeleting}><Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />{isDeleting ? 'Deleting...' : 'Delete story'}</button>
      </div>
    </Dialog>}

    {activityStory && <Dialog title="Story activity" onClose={() => setActivityStory(null)} size="sm">
      <StoryViewersList storyId={activityStory._id} />
    </Dialog>}

    {viewIndex >= 0 && viewerGroups[0].stories.length > 0 && <div className="ps-viewer-host">
      <StoryViewer groups={viewerGroups} startIndex={0} showStoreLink={false} showViewers onClose={() => setViewIndex(-1)} />
    </div>}
  </section>
}

const Dialog = ({ title, onClose, children, size = 'md' }) => {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(<div className="ps-dialog-layer">
    <button type="button" className="ps-dialog-backdrop" aria-label="Close dialog" onClick={onClose} />
    <div className={`ps-dialog ps-dialog--${size}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="ps-dialog__head">
        <h2 className="pt-title-lg">{title}</h2>
        <button type="button" className="pt-icon-btn ps-dialog__close" onClick={onClose} aria-label="Close"><X size={18} strokeWidth={1.5} aria-hidden="true" /></button>
      </div>
      {children}
    </div>
  </div>, document.body)
}

const AddStoryDialog = ({ onClose, onPosted }) => {
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [duration, setDuration] = useState(null)
  const [isChecking, setIsChecking] = useState(false)
  const [error, setError] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [song, setSong] = useState(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!file) { setPreviewUrl(''); return undefined }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const acceptFile = async picked => {
    if (!picked) return
    setError('')
    const isVideo = picked.type.startsWith('video/')
    const isImage = picked.type.startsWith('image/')
    if (!isVideo && !isImage) { setError('Please select a photo or a video.'); return }
    if (picked.size > MAX_BYTES) { setError('Stories must be smaller than 50 MB.'); return }
    if (isImage) { setFile(picked); setDuration(IMAGE_SECONDS); return }
    // (a song clip picked for a longer video is dropped below if the new video is shorter)
    setIsChecking(true)
    try {
      const seconds = await readVideoDuration(picked)
      if (!Number.isFinite(seconds) || seconds <= 0) { setError('Could not read this video. Please try another file.'); return }
      if (seconds > MAX_VIDEO_SECONDS + 0.5) { setError(`Story videos can be up to ${MAX_VIDEO_SECONDS} seconds long (this one is ${Math.round(seconds)}s).`); return }
      setFile(picked)
      setDuration(Math.min(MAX_VIDEO_SECONDS, seconds))
      setSong(previous => previous && previous.clipDuration > Math.floor(seconds) ? null : previous)
    } catch {
      setError('Could not read this video. Please try another file.')
    } finally {
      setIsChecking(false)
    }
  }

  const onInput = event => { acceptFile(event.target.files?.[0]); event.target.value = '' }
  const onDrop = event => { event.preventDefault(); acceptFile(event.dataTransfer?.files?.[0]) }

  const post = async () => {
    if (!file) return
    const formData = new FormData()
    formData.append('media', file)
    formData.append('duration', String(Math.round((duration || IMAGE_SECONDS) * 10) / 10))
    if (song) formData.append('song', JSON.stringify(song))
    try {
      setError('')
      setIsUploading(true)
      setProgress(0)
      const { data } = await api.post('/api/stories', formData, { onUploadProgress: event => { if (event.total) setProgress(Math.round((event.loaded * 100) / event.total)) } })
      onPosted(data.story)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not post this story. Please try again.')
      setIsUploading(false)
    }
  }

  const isVideo = file?.type.startsWith('video/')
  const close = () => { if (!isUploading) onClose() }

  return <Dialog title="Add story" onClose={close}>
    <input ref={inputRef} className="ps-file-input" type="file" accept="image/*,video/*" onChange={onInput} tabIndex={-1} aria-hidden="true" />
    {!file ? <div className="ps-drop" role="button" tabIndex={0} onClick={() => inputRef.current?.click()} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); inputRef.current?.click() } }} onDrop={onDrop} onDragOver={event => event.preventDefault()}>
      <span className="ps-drop__icon"><CloudUpload size={24} strokeWidth={1.5} aria-hidden="true" /></span>
      <span className="pt-title-md">{isChecking ? 'Checking video...' : 'Drag & drop a photo or video'}</span>
      <span className="pt-label-sm pt-muted">JPG, PNG, MP4 or MOV · videos up to 30 s · max 50 MB</span>
      <span className="pt-btn pt-btn--primary ps-drop__btn">Browse media</span>
    </div>
      : <div className="ps-preview">
        <div className="ps-preview__frame">
          {previewUrl && (isVideo ? <video src={previewUrl} muted autoPlay loop playsInline /> : <img src={previewUrl} alt="Story preview" />)}
          {song?.sticker && <SongOverlay song={song} />}
          <span className="ps-preview__badge pt-label-sm pt-tabular">{isVideo ? <><Film size={12} strokeWidth={1.75} aria-hidden="true" />{Math.round(duration || 0)}s · Preview</> : `Photo · shows for ${song?.clipDuration || IMAGE_SECONDS}s`}</span>
          {song?.title && <span className="ps-preview__song pt-label-sm"><Music size={12} strokeWidth={1.75} aria-hidden="true" /><span>{song.title}{song.artist ? ` — ${song.artist}` : ''}</span></span>}
        </div>
        <div className="ps-preview__file">
          <span className="pt-label-md ps-preview__name">{file.name}</span>
          <span className="pt-label-sm pt-muted pt-tabular">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
          {!isUploading && <button type="button" className="pt-btn pt-btn--soft ps-preview__change" onClick={() => inputRef.current?.click()}>Change</button>}
        </div>
        {!isUploading && <div className="ps-song">
          <div className="ps-song__head">
            <span className="pt-title-md">Add a song</span>
            {song ? <span className="pt-pill pt-pill--success">Selected · {song.clipDuration || 30}s clip</span> : <span className="pt-label-sm pt-muted">Optional</span>}
          </div>
          <SongPicker selectedSong={song} onSelect={setSong} onRemove={() => setSong(null)} videoDuration={isVideo ? duration : undefined} mediaUrl={previewUrl || undefined} mediaType={isVideo ? 'video' : 'image'} />
          {!isVideo && song && <p className="pt-label-sm pt-muted">Your photo stays on screen for the {song.clipDuration}s clip.</p>}
          {isVideo && song && <p className="pt-label-sm pt-muted">The song replaces the video's own sound.</p>}
        </div>}
        {isUploading && <div className="ps-progress" aria-live="polite">
          <div className="ps-progress__row"><span className="pt-label-md">Uploading story</span><span className="pt-label-md pt-tabular ps-progress__pct">{progress}%</span></div>
          <div className="ps-progress__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
        </div>}
      </div>}
    {error && <div className="pt-alert" role="alert"><AlertTriangle size={18} strokeWidth={1.5} aria-hidden="true" />{error}</div>}
    <div className="ps-dialog__actions">
      <button type="button" className="pt-btn pt-btn--soft" onClick={close} disabled={isUploading}>Cancel</button>
      <button type="button" className="pt-btn pt-btn--primary" onClick={post} disabled={!file || isUploading || isChecking}>{isUploading ? `Posting ${progress}%...` : 'Post story'}</button>
    </div>
  </Dialog>
}

export default StoriesManager
