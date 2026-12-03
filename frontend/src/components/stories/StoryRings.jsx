import { useCallback, useEffect, useState } from 'react'
import { useSocketEvent } from '../../config/live'
import api from '../../config/api'
import StoryViewer, { StoryAvatar } from './StoryViewer'
import '../../styles/stories.css'

// Row of restaurant story rings (GET /api/stories). Gradient ring = has unseen stories, grey = all
// seen. Renders nothing when there are no active stories. Tapping a ring opens the StoryViewer.
const StoryRings = ({ className = '' }) => {
  const [groups, setGroups] = useState([])
  const [openIndex, setOpenIndex] = useState(null)

  const load = useCallback(() => api.get('/api/stories')
    .then(({ data }) => setGroups(Array.isArray(data.groups) ? data.groups : []))
    .catch(() => {}), [])

  useEffect(() => { load() }, [load])
  // Live: a restaurant posts or deletes a story → rings refresh (not while one is being watched).
  useSocketEvent('stories:changed', () => { if (openIndex === null) load() })

  const markSeen = useCallback(story => {
    if (story.seen) return
    setGroups(previous => previous.map(group => {
      if (!group.stories.some(item => item._id === story._id)) return group
      const stories = group.stories.map(item => item._id === story._id ? { ...item, seen: true } : item)
      return { ...group, stories, allSeen: stories.every(item => item.seen) }
    }))
    api.post(`/api/stories/${story._id}/seen`).catch(() => {})
  }, [])

  const markLiked = useCallback((story, { liked }) => {
    setGroups(previous => previous.map(group => group.stories.some(item => item._id === story._id)
      ? { ...group, stories: group.stories.map(item => item._id === story._id ? { ...item, liked } : item) }
      : group))
  }, [])

  if (!groups.length) return null

  return <section className={`st-rings ${className}`.trim()} aria-label="Kitchen stories">
    <ul className="st-rings__list">
      {groups.map((group, index) => {
        const name = group.foodPartner?.name || 'Restaurant'
        return <li key={group.foodPartner?._id || index}>
          <button type="button" className={`st-ring ${group.allSeen ? 'is-seen' : ''}`} onClick={() => setOpenIndex(index)} aria-label={`${name} story${group.allSeen ? ' (seen)' : ', new'}`}>
            <span className="st-ring__outer"><span className="st-ring__inner"><StoryAvatar partner={group.foodPartner} size={56} /></span></span>
            <span className="st-ring__label">{name}</span>
          </button>
        </li>
      })}
    </ul>
    {openIndex !== null && <StoryViewer groups={groups} startIndex={openIndex} onClose={() => setOpenIndex(null)} onSeen={markSeen} canLike onLiked={markLiked} />}
  </section>
}

export default StoryRings
