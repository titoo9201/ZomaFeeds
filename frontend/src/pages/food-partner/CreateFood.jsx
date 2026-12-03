import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CloudUpload, Film, Image as ImageIcon, AlertTriangle } from 'lucide-react'
import api from '../../config/api'
import '../../styles/partner.css'
import '../../styles/create-food.css'
import { PartnerSubHeader } from '../../components/PartnerBottomNav'
import SongPicker from '../../components/SongPicker'
import SongOverlay from '../../components/song/SongOverlay'
import CategoryChips from '../../components/partner/CategoryChips'

const formatClock = seconds => {
  const total = Math.max(0, Math.round(seconds || 0))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

// R-05 / R-06 — create a menu reel (Stitch r_05): media column (dropzone · preview + progress ·
// error) and details column (dish details + category chips · song picker card · publish).
const CreateFood = () => {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [price, setPrice] = useState(1)
  const [song, setSong] = useState(null)
  const [videoFile, setVideoFile] = useState(null)
  const [videoURL, setVideoURL] = useState('')
  const [videoDuration, setVideoDuration] = useState(null)
  const [mediaType, setMediaType] = useState('video')
  const [fileError, setFileError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef(null)
  const previewVideoRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!videoFile) {
      setVideoURL('')
      setVideoDuration(null)
      return undefined
    }
    const url = URL.createObjectURL(videoFile)
    setVideoURL(url)
    setVideoDuration(null)
    return () => URL.revokeObjectURL(url)
  }, [videoFile])

  useEffect(() => {
    if (mediaType !== 'video' || videoDuration == null) return
    if (videoDuration < 5 || videoDuration > 30) {
      setFileError(`Video must be between 5 and 30 seconds long (this one is ${Math.round(videoDuration)}s).`)
      setVideoFile(null)
    }
  }, [videoDuration, mediaType])

  const acceptFile = file => {
    if (file.type.startsWith('image/')) {
      if (file.size > 15 * 1024 * 1024) { setFileError('Photo must be smaller than 15 MB.'); return }
      setFileError('')
      setMediaType('image')
      setVideoFile(file)
      return
    }
    if (file.type.startsWith('video/')) {
      if (file.size > 100 * 1024 * 1024) { setFileError('Video must be smaller than 100 MB.'); return }
      setFileError('')
      setMediaType('video')
      setVideoFile(file)
      return
    }
    setFileError('Please select a valid photo or video file.')
  }

  const onFileChange = event => {
    const file = event.target.files && event.target.files[0]
    event.target.value = ''
    if (!file) return
    acceptFile(file)
  }

  const onDrop = event => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
    const file = event.dataTransfer?.files?.[0]
    if (file) acceptFile(file)
  }

  const openFileDialog = () => fileInputRef.current?.click()

  const togglePreviewPlayback = () => {
    const video = previewVideoRef.current
    if (!video) return
    if (video.paused) video.play().catch(() => {})
    else video.pause()
  }

  const onSubmit = async event => {
    event.preventDefault()
    const formData = new FormData()
    formData.append('name', name)
    formData.append('description', description)
    formData.append('category', category)
    formData.append('price', price)
    if (song) formData.append('song', JSON.stringify(song))
    formData.append('mama', videoFile)

    try {
      setSubmitError('')
      setIsUploading(true)
      setUploadProgress(0)
      await api.post('/api/food', formData, { onUploadProgress: progressEvent => { if (progressEvent.total) setUploadProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total)) } })
      navigate('/dashboard')
    } catch (requestError) {
      setSubmitError(requestError.response?.data?.message || 'Upload failed. Please try again.')
    } finally {
      setIsUploading(false)
    }
  }

  const isDisabled = useMemo(() => !name.trim() || !videoFile || !category, [name, videoFile, category])
  const missing = [!videoFile && 'a photo or video', !name.trim() && 'a dish name', !category && 'a category'].filter(Boolean)
  const error = fileError || submitError

  return <div className="pc-page">
    <PartnerSubHeader title="Create menu reel" />
    <form className="pc-layout" onSubmit={onSubmit} noValidate>
      <section className="pc-media" aria-label="Media upload">
        <input id="foodVideo" ref={fileInputRef} className="pc-file-input" type="file" accept="video/*,image/*" onChange={onFileChange} tabIndex={-1} aria-hidden="true" />
        <div
          className={`pc-drop ${isDragging ? 'is-dragging' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Upload a dish video or photo"
          onClick={openFileDialog}
          onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openFileDialog() } }}
          onDrop={onDrop}
          onDragOver={event => { event.preventDefault(); setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
        >
          <span className="pc-drop__icon" aria-hidden="true"><CloudUpload size={24} strokeWidth={1.5} /></span>
          <span className="pc-drop__text">
            <span className="pt-title-md">Drag &amp; drop dish video (5–30s) or photo</span>
            <span className="pt-label-sm pt-muted">MP4, MOV, or JPG · Vertical 9:16 recommended</span>
          </span>
          <span className="pt-btn pt-btn--primary pc-drop__btn">{videoFile ? 'Change media' : 'Browse media'}</span>
        </div>

        {videoFile && <div className="pt-card pc-preview" aria-live="polite">
          <div className="pc-preview__frame">
            {mediaType === 'video'
              ? <button className="pc-preview__play" type="button" onClick={togglePreviewPlayback} aria-label="Play or pause video preview">
                <video ref={previewVideoRef} src={videoURL || undefined} muted playsInline preload="metadata" onLoadedMetadata={() => setVideoDuration(previewVideoRef.current?.duration || null)} />
              </button>
              : <img src={videoURL || undefined} alt="Food preview" />}
            {song?.sticker && <SongOverlay song={song} />}
            <span className="pc-preview__badge pt-label-sm pt-tabular">{mediaType === 'video' ? `${videoDuration ? formatClock(videoDuration) : '--:--'} · Preview` : 'Photo · Preview'}</span>
          </div>
          {isUploading
            ? <div className="pc-progress">
              <div className="pc-progress__row"><span className="pt-label-md pc-progress__name">Uploading {videoFile.name}</span><span className="pt-label-md pt-tabular pc-progress__pct">{uploadProgress}%</span></div>
              <div className="pc-progress__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={uploadProgress}><span style={{ width: `${uploadProgress}%` }} /></div>
            </div>
            : <div className="pc-file">
              {mediaType === 'image' ? <ImageIcon size={16} strokeWidth={1.5} aria-hidden="true" /> : <Film size={16} strokeWidth={1.5} aria-hidden="true" />}
              <span className="pt-label-md pc-file__name">{videoFile.name}</span>
              <span className="pt-label-sm pt-muted pt-tabular">{(videoFile.size / 1024 / 1024).toFixed(1)} MB</span>
              <button type="button" className="pc-file__btn" onClick={openFileDialog}>Change</button>
              <button type="button" className="pc-file__btn pc-file__btn--danger" onClick={() => { setVideoFile(null); setFileError('') }}>Remove</button>
            </div>}
        </div>}

        {error && <div className="pt-alert" role="alert"><AlertTriangle size={20} strokeWidth={1.5} aria-hidden="true" /><span>{error}</span></div>}
      </section>

      <section className="pc-details" aria-label="Dish details and song picker">
        <div className="pt-card pc-card">
          <h2 className="pt-title-lg">Dish details</h2>
          <div className="pc-row">
            <input id="foodName" className="pt-input pc-row__name" type="text" placeholder="Dish name" aria-label="Dish name" value={name} onChange={event => setName(event.target.value)} required />
            <label className="pc-price">
              <span aria-hidden="true">₹</span>
              <input id="foodPrice" className="pt-input pt-tabular" type="number" min="0" step="1" placeholder="Price" aria-label="Price in rupees" value={price} onChange={event => setPrice(event.target.value)} required />
            </label>
          </div>
          <textarea id="foodDesc" className="pt-input" rows={2} placeholder="Describe the flavour, portion, and sides..." aria-label="Description" value={description} onChange={event => setDescription(event.target.value)} />
          <CategoryChips value={category} onChange={setCategory} idPrefix="create-category" />
        </div>

        <div className="pt-card pc-card">
          <div className="pc-card__head">
            <h2 className="pt-title-lg">Music</h2>
            {song ? <span className="pt-pill pt-pill--success">Selected · {song.clipDuration || 30}s clip</span> : <span className="pt-label-sm pt-muted">Optional</span>}
          </div>
          <SongPicker selectedSong={song} onSelect={setSong} onRemove={() => setSong(null)} videoDuration={mediaType === 'video' ? videoDuration : undefined} mediaUrl={videoURL || undefined} mediaType={mediaType} />
        </div>

        <button className="pt-btn pt-btn--primary pt-btn--lg pt-btn--block pc-publish" type="submit" disabled={isDisabled || isUploading}>
          {isUploading ? `Uploading ${uploadProgress}%...` : 'Publish menu reel'}
        </button>
        {isDisabled && !isUploading && <p className="pt-label-sm pt-muted pc-missing">Add {missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0]} to publish.</p>}
      </section>
    </form>
  </div>
}

export default CreateFood
