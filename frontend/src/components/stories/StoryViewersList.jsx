import { useEffect, useState } from 'react'
import { Eye, Heart, AlertTriangle } from 'lucide-react'
import { useSocketEvent } from '../../config/live'
import api from '../../config/api'
import { timeAgo } from './storyTime'
import '../../styles/story-viewers.css'

const Avatar = ({ user }) => user.profilePicture
  ? <img className="sv-avatar" src={user.profilePicture} alt="" loading="lazy" />
  : <span className="sv-avatar sv-avatar--blank" aria-hidden="true">{user.fullName?.trim()?.slice(0, 1)?.toUpperCase() || '?'}</span>

// Partner only: who viewed one of their stories (newest first) and who liked it
// (GET /api/stories/:id/viewers). Used in the story player's activity sheet and on the dashboard.
// `tone="dark"` for the always-dark story player; default follows the app theme.
const StoryViewersList = ({ storyId, tone }) => {
  const [state, setState] = useState({ status: 'loading', viewers: [], viewCount: 0, likeCount: 0, error: '' })
  const [reload, setReload] = useState(0)
  // Live: someone views or likes this story while the list is open.
  useSocketEvent('story:activity', change => { if (change?.storyId === String(storyId)) setReload(value => value + 1) })

  useEffect(() => {
    let cancelled = false
    setState(previous => ({ ...previous, status: previous.status === 'ready' ? 'ready' : 'loading', error: '' }))
    api.get(`/api/stories/${storyId}/viewers`)
      .then(({ data }) => { if (!cancelled) setState({ status: 'ready', viewers: data.viewers || [], viewCount: data.viewCount || 0, likeCount: data.likeCount || 0, error: '' }) })
      .catch(requestError => { if (!cancelled) setState(previous => ({ ...previous, status: 'error', error: requestError.response?.data?.message || 'Could not load viewers.' })) })
    return () => { cancelled = true }
  }, [storyId, reload])

  return <div className={`sv-list${tone === 'dark' ? ' sv-list--dark' : ''}`}>
    <div className="sv-list__counts" aria-live="polite">
      <span><Eye size={16} strokeWidth={1.75} aria-hidden="true" /><strong className="tabular">{state.viewCount}</strong> {state.viewCount === 1 ? 'view' : 'views'}</span>
      <span><Heart size={16} strokeWidth={1.75} aria-hidden="true" /><strong className="tabular">{state.likeCount}</strong> {state.likeCount === 1 ? 'like' : 'likes'}</span>
    </div>
    {state.status === 'loading' && <p className="sv-list__note" role="status"><span className="loading-spinner" aria-hidden="true" />Loading viewers...</p>}
    {state.status === 'error' && <p className="sv-list__note sv-list__note--error" role="alert"><AlertTriangle size={16} strokeWidth={1.75} aria-hidden="true" />{state.error}</p>}
    {state.status === 'ready' && state.viewers.length === 0 && <p className="sv-list__note">No one has viewed this story yet.</p>}
    {state.status === 'ready' && state.viewers.length > 0 && <ul className="sv-list__items">
      {state.viewers.map(viewer => <li key={viewer._id} className="sv-row">
        <Avatar user={viewer} />
        <span className="sv-row__text">
          <strong>{viewer.fullName || 'Customer'}</strong>
          <span>{viewer.viewedAt ? `Viewed ${timeAgo(viewer.viewedAt) === 'now' ? 'just now' : `${timeAgo(viewer.viewedAt)} ago`}` : 'Viewed'}</span>
        </span>
        {viewer.liked && <Heart className="sv-row__heart" size={18} strokeWidth={1.75} fill="currentColor" aria-label="Liked" />}
      </li>)}
    </ul>}
  </div>
}

export default StoryViewersList
