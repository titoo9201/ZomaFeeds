import { useCallback, useEffect, useState } from 'react'
import { Clapperboard } from 'lucide-react'
import '../../styles/reels.css'
import ReelFeed from '../../components/ReelFeed'
import NoNearbyRestaurants from '../../components/NoNearbyRestaurants'
import { ReelLoading, ReelStatePage, ReelEmptyCard, ReelErrorCard, ReelToast } from '../../components/ReelStates'
import api from '../../config/api'
import { REELS_REFRESH_EVENT } from '../../config/reelsRefresh'

const Reels = () => {
  const [videos, setVideos] = useState([])
  const [hasUserLocation, setHasUserLocation] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const loadFeed = useCallback(() => api.get('/api/food').then(({ data }) => {
    setVideos(data.foodItems)
    setHasUserLocation(data.hasUserLocation)
    setLoadError('')
  }).catch(() => setLoadError('Unable to load food videos.')), [])

  useEffect(() => { loadFeed().finally(() => setIsLoading(false)) }, [loadFeed])

  // Tapping the Reels tab again while already here re-fetches and jumps back to the top —
  // BottomNav dispatches this same event, matching the Instagram "tap active tab" pattern.
  useEffect(() => {
    window.addEventListener(REELS_REFRESH_EVENT, loadFeed)
    return () => window.removeEventListener(REELS_REFRESH_EVENT, loadFeed)
  }, [loadFeed])

  useEffect(() => {
    if (!actionError) return
    const timer = window.setTimeout(() => setActionError(''), 4000)
    return () => window.clearTimeout(timer)
  }, [actionError])

  const retry = () => { setIsLoading(true); loadFeed().finally(() => setIsLoading(false)) }

  const update = (item, patch) => setVideos(previous => previous.map(video => video._id === item._id ? { ...video, ...patch } : video))
  const likeVideo = async item => { try { const { data } = await api.post('/api/food/like', { foodId: item._id }); update(item, { likeCount: data.likeCount, liked: data.liked }) } catch { setActionError('Unable to update this like.') } }
  const saveVideo = async item => { try { const { data } = await api.post('/api/food/save', { foodId: item._id }); update(item, { savesCount: data.savesCount, saved: data.saved }) } catch { setActionError('Unable to update this save.') } }
  const commentAdded = (item, count) => update(item, { commentsCount: count })

  if (isLoading) return <ReelLoading title="Reels" label="Loading food videos..." />
  if (loadError && videos.length === 0) return <ReelStatePage title="Reels"><ReelErrorCard message={loadError} onRetry={retry} /></ReelStatePage>
  if (hasUserLocation && videos.length === 0) return <ReelStatePage title="Reels"><NoNearbyRestaurants /></ReelStatePage>

  return <>
    <ReelToast message={actionError || (loadError && videos.length ? loadError : '')} />
    <ReelFeed
      items={videos}
      title="Reels"
      onLike={likeVideo}
      onSave={saveVideo}
      onCommentAdded={commentAdded}
      onRefresh={loadFeed}
      emptyState={<ReelEmptyCard icon={Clapperboard} title="No food videos yet" text="Reels from restaurants near you will show up here." actionLabel="Browse restaurants" actionTo="/home" />}
    />
  </>
}
export default Reels
