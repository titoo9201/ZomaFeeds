import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, X, Heart, Pencil, Trash2, LoaderCircle } from 'lucide-react'
import api from '../config/api'
import ReviewList from './ReviewList'
import { formatTimeAgo, getInitials } from './reelTime'

const DESKTOP_QUERY = '(min-width: 960px)'
const readIsDesktop = () => typeof window !== 'undefined' && window.matchMedia?.(DESKTOP_QUERY).matches

// C-06 · G-13 — reel comments & reviews.
// Mobile: dimmed reel + glass back strip + bottom sheet. Desktop: the page turns into
// "Reel comments · <dish>" (header with Order now) with the playing reel on the left and this
// panel on the right — ReelFeed lays that out, this component only renders the header + panel.
const ReelComments = ({ item, initialTab = 'comments', me, onClose, onCountChange }) => {
  const [tab, setTab] = useState(initialTab)
  const [comments, setComments] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [text, setText] = useState('')
  const [isPosting, setIsPosting] = useState(false)
  const [editing, setEditing] = useState(null) // { id, text, isSaving }
  const [pendingIds, setPendingIds] = useState([]) // like / delete in flight
  const [menu, setMenu] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [isDesktop, setIsDesktop] = useState(readIsDesktop)
  const rowRefs = useRef(new Map())
  const pressTimerRef = useRef(null)
  const myId = me?._id || ''

  useEffect(() => {
    let cancelled = false
    api.get(`/api/comments/${item._id}`)
      .then(({ data }) => { if (!cancelled) { setComments(data.comments || []); setLoadError('') } })
      .catch(error => { if (!cancelled) setLoadError(error.response?.data?.message || 'Could not load comments.') })
      .finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [item._id, reloadKey])

  // Relative times ("2m ago") stay fresh while the sheet is open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const query = window.matchMedia?.(DESKTOP_QUERY)
    if (!query) return
    const sync = () => setIsDesktop(query.matches)
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  useEffect(() => () => window.clearTimeout(pressTimerRef.current), [])

  const retry = () => { setIsLoading(true); setLoadError(''); setReloadKey(key => key + 1) }
  const setPending = (id, on) => setPendingIds(previous => on ? [...previous, id] : previous.filter(value => value !== id))

  const addComment = async event => {
    event.preventDefault()
    const value = text.trim()
    if (!value || isPosting) return
    setIsPosting(true)
    setActionError('')
    try {
      const { data } = await api.post('/api/comments', { food: item._id, text: value })
      setComments(previous => [data.comment, ...previous])
      onCountChange?.(item, comments.length + 1)
      setText('')
    } catch (error) {
      setActionError(error.response?.data?.message || 'Could not post comment.')
    } finally {
      setIsPosting(false)
    }
  }

  const toggleLike = async comment => {
    if (pendingIds.includes(comment._id)) return
    setPending(comment._id, true)
    try {
      const { data } = await api.post(`/api/comments/${comment._id}/like`)
      setComments(previous => previous.map(entry => entry._id === comment._id ? { ...entry, liked: data.liked, likeCount: data.likeCount } : entry))
    } catch (error) {
      setActionError(error.response?.data?.message || 'Could not update this like.')
    } finally {
      setPending(comment._id, false)
    }
  }

  const startEdit = comment => { setMenu(null); setActionError(''); setEditing({ id: comment._id, text: comment.text, isSaving: false }) }
  const saveEdit = async event => {
    event.preventDefault()
    const value = editing?.text.trim()
    if (!value || editing.isSaving) return
    setEditing(previous => ({ ...previous, isSaving: true }))
    try {
      const { data } = await api.patch(`/api/comments/${editing.id}`, { text: value })
      setComments(previous => previous.map(entry => entry._id === editing.id ? { ...entry, ...data.comment } : entry))
      setEditing(null)
    } catch (error) {
      setActionError(error.response?.data?.message || 'Could not edit this comment.')
      setEditing(previous => previous && { ...previous, isSaving: false })
    }
  }

  const deleteComment = async comment => {
    setMenu(null)
    if (pendingIds.includes(comment._id)) return
    setPending(comment._id, true)
    setActionError('')
    try {
      await api.delete(`/api/comments/${comment._id}`)
      setComments(previous => previous.filter(entry => entry._id !== comment._id))
      onCountChange?.(item, Math.max(0, comments.length - 1))
      if (editing?.id === comment._id) setEditing(null)
    } catch (error) {
      setActionError(error.response?.data?.message || 'Could not delete this comment.')
    } finally {
      setPending(comment._id, false)
    }
  }

  // Long-press (touch) or right-click on your own comment opens the Edit / Delete menu.
  const openMenu = comment => {
    const rect = rowRefs.current.get(comment._id)?.getBoundingClientRect()
    if (!rect) return
    const width = 190
    setMenu({ comment, style: { top: Math.min(rect.bottom + 6, window.innerHeight - 160), left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)), width } })
  }
  const startPress = comment => { window.clearTimeout(pressTimerRef.current); pressTimerRef.current = window.setTimeout(() => openMenu(comment), 500) }
  const cancelPress = () => window.clearTimeout(pressTimerRef.current)

  const price = item.price != null ? ` · ₹${item.price}` : ''
  const commentCount = isLoading ? (item.commentsCount ?? 0) : comments.length
  const firstName = me?.fullName?.trim().split(/\s+/)[0]

  const renderAvatar = (user, className, isMine) => user?.profilePicture
    ? <img className={`${className} rl-avatar`} src={user.profilePicture} alt="" />
    : <span className={`${className} rl-avatar rl-avatar--initials${isMine ? ' rl-avatar--mine' : ''}`} aria-hidden="true">{getInitials(user?.fullName)}</span>

  const renderComments = () => {
    if (isLoading) return <div className="rl-note rl-note--loading" role="status"><LoaderCircle size={16} strokeWidth={1.5} className="rl-note__spin" aria-hidden="true" />Loading comments...</div>
    if (loadError) return <button type="button" className="rl-note rl-note--error" role="alert" onClick={retry}>{loadError} Tap to retry.</button>
    if (comments.length === 0) return <div className="rl-note rl-note--empty"><p>No comments yet. Be the first to share what you think.</p></div>
    return comments.map(comment => {
      const isMine = Boolean(myId) && comment.user?._id === myId
      const isEditing = editing?.id === comment._id
      const isPending = pendingIds.includes(comment._id)
      const name = comment.user?.fullName || 'Customer'
      return <article
        key={comment._id}
        ref={element => element ? rowRefs.current.set(comment._id, element) : rowRefs.current.delete(comment._id)}
        className={`rl-cm${isMine ? ' rl-cm--mine' : ''}${menu?.comment._id === comment._id ? ' rl-cm--menu' : ''}`}
        onTouchStart={isMine && !isEditing ? () => startPress(comment) : undefined}
        onTouchEnd={isMine ? cancelPress : undefined}
        onTouchMove={isMine ? cancelPress : undefined}
        onContextMenu={isMine && !isEditing ? event => { event.preventDefault(); openMenu(comment) } : undefined}
      >
        {renderAvatar(comment.user, 'rl-cm__avatar', isMine)}
        <div className="rl-cm__body">
          <div className="rl-cm__head">
            <span className="rl-cm__name">{name}</span>
            {isMine && <span className="rl-cm__you">You</span>}
            <time className="rl-cm__time" dateTime={comment.createdAt}>{formatTimeAgo(comment.createdAt, now)}</time>
          </div>
          {isEditing
            ? <form className="rl-cm__edit" onSubmit={saveEdit}>
              <label className="rl-sr-only" htmlFor={`rl-edit-${comment._id}`}>Edit your comment</label>
              <input id={`rl-edit-${comment._id}`} autoFocus maxLength={500} disabled={editing.isSaving} value={editing.text} onChange={event => setEditing(previous => ({ ...previous, text: event.target.value }))} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setEditing(null) } }} />
              <div className="rl-cm__edit-actions">
                <button type="button" className="rl-cm__tool" onClick={() => setEditing(null)} disabled={editing.isSaving}>Cancel</button>
                <button type="submit" className="rl-cm__save" disabled={editing.isSaving || !editing.text.trim()}>{editing.isSaving ? 'Saving...' : 'Save'}</button>
              </div>
            </form>
            : <p className="rl-cm__text">{comment.text}</p>}
          <button type="button" className={`rl-cm__like${comment.liked ? ' is-liked' : ''}`} onClick={() => toggleLike(comment)} disabled={isPending} aria-pressed={Boolean(comment.liked)} aria-label={`${comment.liked ? 'Unlike' : 'Like'} comment, ${comment.likeCount ?? 0} likes`}>
            <Heart size={14} strokeWidth={1.5} fill={comment.liked ? 'currentColor' : 'none'} aria-hidden="true" /><span>{comment.likeCount ?? 0}</span>
          </button>
          {isMine && !isEditing && <div className="rl-cm__tools">
            <button type="button" className="rl-cm__tool" onClick={() => startEdit(comment)}><Pencil size={14} strokeWidth={1.5} aria-hidden="true" /><span>Edit</span></button>
            <button type="button" className="rl-cm__tool rl-cm__tool--danger" onClick={() => deleteComment(comment)} disabled={isPending}><Trash2 size={14} strokeWidth={1.5} aria-hidden="true" /><span>{isPending ? 'Deleting...' : 'Delete'}</span></button>
          </div>}
        </div>
      </article>
    })
  }

  return <div className="rl-cv" role="dialog" aria-modal="true" aria-label={`Comments and reviews · ${item.name}`}>
    <div className="rl-cv__backdrop" onClick={onClose} aria-hidden="true" />
    <header className="rl-cv__head">
      <button type="button" className="rl-cv__back" onClick={onClose} aria-label="Back to reel"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
      <h1 className="rl-cv__title"><span className="rl-cv__title-prefix">Reel comments · </span>{item.name}</h1>
      <Link className="rl-cv__order" to={`/order/${item._id}`}>Order Now{price}</Link>
      <span className="rl-cv__spacer" aria-hidden="true" />
    </header>

    <section className="rl-cv__panel" aria-label="Comments and reviews">
      <div className="rl-cv__handle" aria-hidden="true" />
      <div className="rl-cv__top">
        <div className="rl-cv__row">
          <h2 className="rl-cv__name">{item.name}</h2>
          <span className="rl-cv__sort">Newest first</span>
          <button type="button" className="rl-cv__close" onClick={onClose} aria-label="Close comments and reviews"><X size={20} strokeWidth={1.5} aria-hidden="true" /></button>
        </div>
        <div className="panel-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'comments'} className={tab === 'comments' ? 'is-active' : ''} onClick={() => setTab('comments')}>Comments ({commentCount})</button>
          <button type="button" role="tab" aria-selected={tab === 'reviews'} className={tab === 'reviews' ? 'is-active' : ''} onClick={() => setTab('reviews')}>Reviews ({item.reviewCount || 0})</button>
        </div>
      </div>

      <div className="rl-cv__list" role="tabpanel">
        {tab === 'reviews'
          ? <ReviewList foodId={item._id} />
          : <>
            {actionError && <p className="rl-note rl-note--error" role="alert">{actionError}</p>}
            {renderComments()}
          </>}
      </div>

      {tab === 'comments' && <form className="rl-cv__composer" onSubmit={addComment}>
        {renderAvatar(me, 'rl-cv__me', true)}
        <label className="rl-sr-only" htmlFor="rl-composer-input">Add a comment</label>
        <input id="rl-composer-input" maxLength={500} disabled={isPosting} value={text} onChange={event => setText(event.target.value)} placeholder={isDesktop && firstName ? `Add a comment as ${firstName}...` : 'Add a comment...'} />
        <button type="submit" disabled={isPosting}>{isPosting ? 'Posting...' : 'Post'}</button>
      </form>}
    </section>

    {menu && <>
      <div className="rl-menu-backdrop" onClick={() => setMenu(null)} />
      <div className="rl-menu" role="menu" style={menu.style}>
        <button type="button" role="menuitem" onClick={() => startEdit(menu.comment)}><Pencil size={16} strokeWidth={1.5} aria-hidden="true" />Edit</button>
        <button type="button" role="menuitem" className="rl-menu__danger" onClick={() => deleteComment(menu.comment)}><Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />Delete</button>
        <button type="button" role="menuitem" onClick={() => setMenu(null)}>Cancel</button>
      </div>
    </>}
  </div>
}

export default ReelComments
