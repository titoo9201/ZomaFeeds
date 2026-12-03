import { useCallback, useEffect, useState } from 'react'
import { Bookmark } from 'lucide-react'
import '../../styles/reels.css'
import api from '../../config/api'
import ReelFeed from '../../components/ReelFeed'
import { ReelLoading, ReelStatePage, ReelEmptyCard, ReelErrorCard, ReelToast } from '../../components/ReelStates'

// C-07 Saved — the same reel feed over the customer's saved dishes; un-saving removes the reel.
const Saved = () => {
  const [videos, setVideos] = useState([])
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const loadSaved = useCallback(() => api.get('/api/food/save')
    .then(({ data }) => { setVideos(data.savedFoods); setLoadError('') })
    .catch(() => setLoadError('Unable to load saved videos.')), [])

  useEffect(() => { loadSaved().finally(() => setIsLoading(false)) }, [loadSaved])

  useEffect(() => {
    if (!actionError) return
    const timer = window.setTimeout(() => setActionError(''), 4000)
    return () => window.clearTimeout(timer)
  }, [actionError])

  const retry = () => { setIsLoading(true); loadSaved().finally(() => setIsLoading(false)) }

  const removeSaved = async item => {
    try {
      await api.post('/api/food/save', { foodId: item._id })
      setVideos(previous => previous.filter(video => video._id !== item._id))
    } catch {
      setActionError('Unable to update this save.')
    }
  }

  const likeSaved = async item => {
    try {
      const { data } = await api.post('/api/food/like', { foodId: item._id })
      setVideos(previous => previous.map(video => video._id === item._id ? { ...video, liked: data.liked, likeCount: data.likeCount } : video))
    } catch {
      setActionError('Unable to update this like.')
    }
  }

  const commentAdded = (item, count) => setVideos(previous => previous.map(video => video._id === item._id ? { ...video, commentsCount: count } : video))

  if (isLoading) return <ReelLoading title="Saved" label="Loading saved videos..." />
  if (loadError && videos.length === 0) return <ReelStatePage title="Saved"><ReelErrorCard message={loadError} onRetry={retry} /></ReelStatePage>

  return <>
    <ReelToast message={actionError || (loadError && videos.length ? loadError : '')} />
    <ReelFeed
      items={videos}
      title="Saved"
      onLike={likeSaved}
      onSave={removeSaved}
      onCommentAdded={commentAdded}
      onRefresh={loadSaved}
      emptyState={<ReelEmptyCard icon={Bookmark} title="No saved reels" text="Tap the bookmark on any reel to keep it here." actionLabel="Save dishes" actionTo="/reels" />}
    />
  </>
}

export default Saved
