import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, X, Star, Bell, BellRing, Utensils, Grid3x3, List, Search, MapPin, Clock, Clapperboard, ImageOff, WifiOff, Store, SearchX } from 'lucide-react'
import { useSocketEvent } from '../../config/live'
import api from '../../config/api'
import StoryViewer from '../../components/stories/StoryViewer'
import '../../styles/restaurant.css'

// Customer view of one restaurant (/food-partner/:id) — Stitch c_07_restaurant_store.
// Mobile: creator-style header (avatar ring + stats) → bio → Notify/Menu → Reels grid / Menu list tabs.
// Desktop (≥960px): 4-col profile card on the left, 8-col tabs + 2-col menu grid on the right.

const CATEGORY_ORDER = ['Starters', 'Main Course - Veg', 'Main Course - Non Veg', 'Breads / Indian Breads', 'Rice & Biryani', 'Fast Food / Quick Bites', 'Soups & Salads', 'Desserts / Sweets (Meetha)', 'Beverages / Drinks']
const RESTAURANT_TIMEZONE = 'Asia/Kolkata'
const TYPE_LABELS = { Veg: 'Veg', 'Non-Veg': 'Non-Veg', Both: 'Veg & Non-Veg' }

const toMinutes = value => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours > 23 || minutes > 59 ? null : hours * 60 + minutes
}

const formatClock = value => {
  const total = toMinutes(value)
  if (total == null) return ''
  const hours = Math.floor(total / 60)
  return `${hours % 12 || 12}:${String(total % 60).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
}

// Opening hours are stored in the restaurant's local time (India), like the backend's check.
const restaurantNowMinutes = () => {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: RESTAURANT_TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
    return Number(parts.find(part => part.type === 'hour')?.value || 0) * 60 + Number(parts.find(part => part.type === 'minute')?.value || 0)
  } catch {
    const now = new Date()
    return now.getHours() * 60 + now.getMinutes()
  }
}

const hasHourWindow = partner => {
  const open = toMinutes(partner?.openingTime)
  const close = toMinutes(partner?.closingTime)
  return open != null && close != null && open !== close
}

// "Open till 11:30 PM" / "Opens at 6:00 PM" / "Opens tomorrow at 11:30 AM" / paused by the kitchen.
const openStatus = partner => {
  const windowKnown = hasHourWindow(partner)
  if (partner?.isOpen !== false) return { isOpen: true, short: windowKnown ? `Open till ${formatClock(partner.closingTime)}` : 'Open now' }
  if (windowKnown && partner.isWithinHours === false) {
    const opensLater = restaurantNowMinutes() < toMinutes(partner.openingTime)
    const when = `${opensLater ? 'Opens' : 'Opens tomorrow'} at ${formatClock(partner.openingTime)}`
    return { isOpen: false, short: `Closed · ${when}`, reason: `Outside opening hours · ${when}` }
  }
  const usual = windowKnown ? ` · Usually open ${formatClock(partner.openingTime)} – ${formatClock(partner.closingTime)}` : ''
  return { isOpen: false, short: 'Closed for now', reason: `Not accepting orders right now${usual}` }
}

const compact = value => {
  const number = Number(value) || 0
  try { return new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(number) } catch { return String(number) }
}

const formatPrice = value => `₹${Number(value ?? 1).toLocaleString('en-IN')}`

// Veg mark only when it is actually known (restaurant type or an explicit veg/non-veg category).
const dietOf = (food, restaurantType) => {
  if (food.category === 'Main Course - Veg') return 'veg'
  if (food.category === 'Main Course - Non Veg') return 'non-veg'
  if (restaurantType === 'Veg') return 'veg'
  if (restaurantType === 'Non-Veg') return 'non-veg'
  return null
}

const FoodMedia = ({ food, className }) => {
  if (!food.video) return <span className={`${className} rst-media-empty`} aria-hidden="true"><ImageOff size={20} strokeWidth={1.5} /></span>
  return food.mediaType === 'image'
    ? <img className={className} src={food.video} alt="" loading="lazy" />
    : <video className={className} src={`${food.video}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" />
}

const RestaurantPage = () => {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const focusFoodId = searchParams.get('food')
  const navigate = useNavigate()

  const [partner, setPartner] = useState(null)
  const [loadState, setLoadState] = useState('loading')
  const [storyGroup, setStoryGroup] = useState(null)
  const [tab, setTab] = useState('menu')
  const [category, setCategory] = useState('All')
  const [menuSearch, setMenuSearch] = useState('')
  const [notifyState, setNotifyState] = useState('idle')
  const [notifyMessage, setNotifyMessage] = useState('')
  const [highlightId, setHighlightId] = useState(null)
  const [isStoryOpen, setIsStoryOpen] = useState(false)
  // Live: this restaurant posts or deletes a story → its ring updates (not while one is open).
  const [storyReload, setStoryReload] = useState(0)
  useSocketEvent('stories:changed', change => { if (!isStoryOpen && (!change?.foodPartner || change.foodPartner === String(id))) setStoryReload(value => value + 1) })
  const tabsRef = useRef(null)

  const load = useCallback(() => {
    setLoadState('loading')
    return api.get(`/api/food-partner/${id}`)
      .then(({ data }) => { setPartner(data.foodPartner); setLoadState('ready') })
      .catch(error => setLoadState(error.response?.status === 404 || error.response?.status === 400 ? 'missing' : 'error'))
  }, [id])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    let cancelled = false
    api.get('/api/stories')
      .then(({ data }) => { if (!cancelled) setStoryGroup((data.groups || []).find(group => String(group.foodPartner?._id) === String(id) && group.stories?.length) || null) })
      .catch(() => { if (!cancelled) setStoryGroup(null) })
    return () => { cancelled = true }
  }, [id, storyReload])

  // ?food=<id> (from a feed card) — open the menu list, clear filters and bring that dish into view.
  useEffect(() => {
    if (loadState !== 'ready' || !focusFoodId) return undefined
    setTab('menu')
    setCategory('All')
    setMenuSearch('')
    setHighlightId(focusFoodId)
    const timer = window.setTimeout(() => document.getElementById(`rst-dish-${focusFoodId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200)
    return () => window.clearTimeout(timer)
  }, [loadState, focusFoodId])

  const markStorySeen = useCallback(story => {
    if (story.seen) return
    setStoryGroup(previous => {
      if (!previous) return previous
      const stories = previous.stories.map(item => item._id === story._id ? { ...item, seen: true } : item)
      return { ...previous, stories, allSeen: stories.every(item => item.seen) }
    })
    api.post(`/api/stories/${story._id}/seen`).catch(() => {})
  }, [])

  const markStoryLiked = useCallback((story, { liked }) => {
    setStoryGroup(previous => previous ? { ...previous, stories: previous.stories.map(item => item._id === story._id ? { ...item, liked } : item) } : previous)
  }, [])

  const foods = useMemo(() => partner?.foodItems || [], [partner])
  const categories = useMemo(() => CATEGORY_ORDER.filter(name => foods.some(food => food.category === name)), [foods])
  const filteredFoods = useMemo(() => {
    const query = menuSearch.trim().toLowerCase()
    return foods.filter(food => (category === 'All' || food.category === category) && `${food.name} ${food.description || ''}`.toLowerCase().includes(query))
  }, [foods, category, menuSearch])

  const status = partner ? openStatus(partner) : null
  const isClosed = Boolean(status && !status.isOpen)
  const typeLabel = TYPE_LABELS[partner?.restaurantType] || TYPE_LABELS.Both
  const showVegDot = partner?.restaurantType !== 'Non-Veg'
  const showNonVegDot = partner?.restaurantType !== 'Veg'
  const ringState = storyGroup ? (storyGroup.allSeen ? 'seen' : 'unseen') : 'none'

  const openMenu = () => {
    setTab('menu')
    window.requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const notifyMe = async () => {
    if (notifyState === 'sending' || notifyState === 'done') return
    if (!isClosed) { setNotifyState('info'); setNotifyMessage("This kitchen is open right now — you can order straight away."); return }
    try {
      setNotifyState('sending')
      setNotifyMessage('')
      const { data } = await api.post(`/api/food-partner/${id}/notify-me`)
      setNotifyState('done')
      setNotifyMessage(data?.message || "We'll notify you when this restaurant opens.")
    } catch (error) {
      setNotifyState('idle')
      setNotifyMessage(error.response?.data?.message || 'Could not save your request. Please try again.')
    }
  }

  const tileTap = food => {
    if (!isClosed && food.isAvailable !== false) { navigate(`/order/${food._id}`); return }
    setTab('menu')
    setCategory('All')
    setMenuSearch('')
    setHighlightId(food._id)
    window.setTimeout(() => document.getElementById(`rst-dish-${food._id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
  }

  const header = <header className="rst-header">
    <button type="button" className="rst-icon-btn" onClick={() => navigate(-1)} aria-label="Go back"><ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" /></button>
    <span className="rst-header__title">{partner?.name || (loadState === 'loading' ? '' : 'Restaurant')}</span>
    <button type="button" className="rst-icon-btn" onClick={() => navigate('/home')} aria-label="Close"><X size={20} strokeWidth={1.5} aria-hidden="true" /></button>
  </header>

  if (loadState === 'loading') return <main className="rst-page">{header}<StoreSkeleton /></main>

  if (loadState !== 'ready' || !partner) return <main className="rst-page">{header}
    <div className="rst-state-wrap">
      {loadState === 'missing'
        ? <div className="rst-empty"><span className="rst-empty__icon"><Store size={24} strokeWidth={1.5} aria-hidden="true" /></span><strong>Restaurant not found</strong><span>This kitchen may have left ZomaFeeds.</span><Link to="/home" className="rst-text-link">Back to home</Link></div>
        : <div className="rst-error" role="alert"><span className="rst-error__text"><WifiOff size={20} strokeWidth={1.5} aria-hidden="true" />Could not load this restaurant</span><button type="button" className="rst-btn rst-btn--primary rst-btn--sm" onClick={load}>Retry</button></div>}
    </div>
  </main>

  const avatarImage = partner.profilePicture
    ? <img className="rst-avatar__img" src={partner.profilePicture} alt={`${partner.name} avatar`} />
    : <span className="rst-avatar__img rst-avatar__img--fallback" aria-label={`${partner.name} avatar`}>{(partner.name || 'R').trim().slice(0, 1).toUpperCase()}</span>
  // Story ring: gradient = unseen stories, grey = all seen, none = no active stories. Tapping opens the viewer.
  const avatar = storyGroup
    ? <button type="button" className={`rst-avatar rst-avatar--${ringState}`} onClick={() => setIsStoryOpen(true)} aria-label={`View ${partner.name} stories${storyGroup.allSeen ? ' (seen)' : ', new'}`}>
      <span className="rst-avatar__gap">{avatarImage}</span>
    </button>
    : <div className="rst-avatar rst-avatar--none"><div className="rst-avatar__gap">{avatarImage}</div></div>

  const hasRating = Number(partner.reviewCount) > 0
  const stats = <div className="rst-stats">
    <div className="rst-stat"><span className="rst-stat__value">{compact(partner.customersServed)}</span><span className="rst-stat__label">Customers</span></div>
    <div className="rst-stat"><span className="rst-stat__value">{compact(partner.foodItemsServed ?? foods.length)}</span><span className="rst-stat__label">Dishes</span></div>
    <div className="rst-stat rst-stat--rating">
      {hasRating
        ? <span className="rst-rating-pill"><Star size={12} strokeWidth={1.5} fill="currentColor" aria-hidden="true" /><span>{Number(partner.averageRating || 0).toFixed(1)}</span></span>
        : <span className="rst-rating-pill rst-rating-pill--new">New</span>}
      <span className="rst-stat__label">{hasRating ? `${compact(partner.reviewCount)} ${partner.reviewCount === 1 ? 'review' : 'reviews'}` : 'Rating'}</span>
    </div>
  </div>

  const typeBadge = <span className="rst-type-badge">
    {showVegDot && <span className="rst-dot rst-dot--veg" aria-hidden="true" />}
    {showNonVegDot && <span className="rst-dot rst-dot--non-veg" aria-hidden="true" />}
    <span>{typeLabel}</span>
  </span>

  const cuisines = (partner.cuisines || []).filter(Boolean)
  const hasEta = Number.isFinite(partner.etaMinMinutes) && Number.isFinite(partner.etaMaxMinutes)
  const hasDistance = Number.isFinite(partner.distanceKm)
  const bio = <div className="rst-bio">
    {cuisines.length > 0 && <p className="rst-bio__cuisines">{cuisines.join(' · ')}</p>}
    {isClosed
      ? <>{partner.address && <p className="rst-bio__address">{partner.address}</p>}<p className="rst-bio__address rst-bio__closed">{status.short}</p></>
      : <p className="rst-bio__address">{partner.address ? `${partner.address} · ` : ''}<span className="rst-bio__open">{status.short}</span></p>}
    {(hasDistance || hasEta) && <p className="rst-bio__meta">
      {hasDistance && <span><MapPin size={14} strokeWidth={1.5} aria-hidden="true" />{partner.distanceKm < 10 ? partner.distanceKm.toFixed(1) : Math.round(partner.distanceKm)} km</span>}
      {hasEta && <span><Clock size={14} strokeWidth={1.5} aria-hidden="true" />{partner.etaMinMinutes}–{partner.etaMaxMinutes} mins</span>}
    </p>}
  </div>

  const notifyDone = notifyState === 'done'
  const actions = <div className="rst-actions">
    <button type="button" className={`rst-btn rst-btn--soft ${notifyDone ? 'is-done' : ''}`} onClick={notifyMe} disabled={notifyState === 'sending'} aria-pressed={notifyDone} title={isClosed ? 'Notify me when this restaurant opens' : 'This restaurant is open now'}>
      {notifyDone ? <BellRing size={16} strokeWidth={1.5} aria-hidden="true" /> : <Bell size={16} strokeWidth={1.5} aria-hidden="true" />}
      <span>{notifyDone ? 'Notified' : notifyState === 'sending' ? 'Saving...' : 'Notify'}</span>
    </button>
    <button type="button" className="rst-btn rst-btn--primary" onClick={openMenu}>
      <Utensils size={16} strokeWidth={1.5} aria-hidden="true" /><span>Menu</span>
    </button>
  </div>

  const closedCard = isClosed && <section className="rst-closed" aria-label="Restaurant closed">
    <div className="rst-closed__text">
      <span className="rst-closed__title">Currently closed</span>
      <span className="rst-closed__sub">{status.reason}</span>
      {notifyDone && <span className="rst-closed__done" role="status">{notifyMessage}</span>}
    </div>
    {!notifyDone && <button type="button" className="rst-btn rst-btn--primary rst-btn--sm" onClick={notifyMe} disabled={notifyState === 'sending'}>{notifyState === 'sending' ? 'Saving...' : 'Notify me when open'}</button>}
  </section>
  const notifyError = !notifyDone && notifyMessage && (notifyState === 'info'
    ? <p className="rst-inline-note" role="status">{notifyMessage}</p>
    : <p className="rst-inline-error" role="alert">{notifyMessage}</p>)

  const tabs = <div className="rst-tabs" role="tablist" aria-label="Restaurant content" ref={tabsRef}>
    <button id="rst-tab-reels" type="button" role="tab" aria-selected={tab === 'reels'} aria-controls="rst-panel-reels" className={`rst-tab ${tab === 'reels' ? 'is-active' : ''}`} onClick={() => setTab('reels')}>
      <Grid3x3 size={16} strokeWidth={1.5} aria-hidden="true" /><span>Reels grid</span>
    </button>
    <button id="rst-tab-menu" type="button" role="tab" aria-selected={tab === 'menu'} aria-controls="rst-panel-menu" className={`rst-tab ${tab === 'menu' ? 'is-active' : ''}`} onClick={() => setTab('menu')}>
      <List size={16} strokeWidth={1.5} aria-hidden="true" /><span>Menu list</span>
    </button>
  </div>

  const reelsPanel = <section id="rst-panel-reels" role="tabpanel" aria-labelledby="rst-tab-reels" className="rst-panel">
    {foods.length > 0
      ? <div className="rst-reels">{foods.map(food => {
        const unavailable = food.isAvailable === false
        return <button key={food._id} type="button" className={`rst-reel ${unavailable ? 'is-unavailable' : ''}`} onClick={() => tileTap(food)} aria-label={`${food.name}, ${formatPrice(food.price)}${unavailable ? ', sold out' : ''}`}>
          <FoodMedia food={food} className="rst-reel__media" />
          {food.mediaType !== 'image' && food.video && <span className="rst-reel__badge" aria-hidden="true"><Clapperboard size={14} strokeWidth={1.5} /></span>}
          {unavailable && <span className="rst-reel__sold">Sold out</span>}
        </button>
      })}</div>
      : <EmptyCard icon={Clapperboard} title="No reels yet" text="This kitchen hasn't posted any dishes." />}
  </section>

  const menuPanel = <section id="rst-panel-menu" role="tabpanel" aria-labelledby="rst-tab-menu" className="rst-panel rst-panel--menu">
    {foods.length > 0 && <div className="rst-menu-tools">
      <label className="rst-search">
        <Search size={16} strokeWidth={1.5} aria-hidden="true" />
        <input type="search" value={menuSearch} onChange={event => setMenuSearch(event.target.value)} placeholder="Search this menu" aria-label="Search this menu" />
      </label>
      {categories.length > 1 && <div className="rst-chips" role="group" aria-label="Filter by category">
        {['All', ...categories].map(name => <button key={name} type="button" className={`rst-chip ${category === name ? 'is-active' : ''}`} aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}
      </div>}
    </div>}
    {foods.length === 0
      ? <EmptyCard icon={Utensils} title="No dishes yet" text="This kitchen hasn't added anything to its menu." />
      : filteredFoods.length === 0
        ? <EmptyCard icon={SearchX} title="No dish matches this filter" text="Try another category or search." action={<button type="button" className="rst-text-link" onClick={() => { setCategory('All'); setMenuSearch('') }}>Clear filters</button>} />
        : <div className="rst-menu">{filteredFoods.map(food => <MenuCard key={food._id} food={food} diet={dietOf(food, partner.restaurantType)} isClosed={isClosed} highlighted={highlightId === food._id} />)}</div>}
  </section>

  return <main className="rst-page">
    {header}
    <div className="rst-layout">
      <aside className="rst-profile" aria-label="Restaurant profile">
        <div className="rst-profile__top">
          {avatar}
          <div className="rst-profile__identity rst-desktop">
            <h1 className="rst-name">{partner.name}</h1>
            {typeBadge}
          </div>
          <div className="rst-mobile rst-profile__stats">{stats}</div>
        </div>
        <div className="rst-desktop rst-profile__stats">{stats}</div>
        <div className="rst-mobile rst-profile__identity">
          <h1 className="rst-name">{partner.name}</h1>
          {typeBadge}
        </div>
        {bio}
        {actions}
        {closedCard}
        {notifyError}
      </aside>
      <section className="rst-content" aria-label="Restaurant dishes">
        {tabs}
        {tab === 'reels' ? reelsPanel : menuPanel}
      </section>
    </div>
    {isStoryOpen && storyGroup && <StoryViewer groups={[storyGroup]} startIndex={0} onClose={() => setIsStoryOpen(false)} onSeen={markStorySeen} showStoreLink={false} canLike onLiked={markStoryLiked} />}
  </main>
}

const MenuCard = ({ food, diet, isClosed, highlighted }) => {
  const unavailable = food.isAvailable === false
  const subLine = unavailable ? 'Currently unavailable' : (food.description || food.category || '')
  return <article id={`rst-dish-${food._id}`} className={`rst-card ${unavailable ? 'is-unavailable' : ''} ${highlighted ? 'is-highlighted' : ''}`}>
    <FoodMedia food={food} className="rst-card__thumb" />
    <div className="rst-card__body">
      <div className="rst-card__name-row">
        {diet && <span className={`rst-diet rst-diet--${diet}`} role="img" aria-label={diet === 'veg' ? 'Veg' : 'Non-veg'}><span /></span>}
        <h2 className="rst-card__name">{food.name}</h2>
      </div>
      <span className="rst-card__price">{formatPrice(food.price)}</span>
      {subLine && <p className="rst-card__sub">{subLine}</p>}
    </div>
    {unavailable
      ? <button type="button" className="rst-add rst-add--off" disabled>Sold out</button>
      : isClosed
        ? <button type="button" className="rst-add rst-add--off" disabled aria-label={`Add ${food.name} — restaurant closed`}>Closed</button>
        : <Link className="rst-add" to={`/order/${food._id}`} aria-label={`Add ${food.name} to cart`}>ADD</Link>}
  </article>
}

const EmptyCard = ({ icon, title, text, action }) => {
  const IconComponent = icon
  return <div className="rst-empty">
  <span className="rst-empty__icon"><IconComponent size={24} strokeWidth={1.5} aria-hidden="true" /></span>
  <strong>{title}</strong>
  {text && <span>{text}</span>}
  {action}
</div>
}

const StoreSkeleton = () => <div className="rst-layout rst-skeleton" role="status" aria-live="polite" aria-label="Loading restaurant">
  <div className="rst-profile">
    <div className="rst-profile__top"><span className="rst-sk rst-sk--avatar" /><div className="rst-sk-lines"><span className="rst-sk rst-sk--line" /><span className="rst-sk rst-sk--line rst-sk--short" /></div></div>
    <span className="rst-sk rst-sk--line" />
    <span className="rst-sk rst-sk--line rst-sk--short" />
    <div className="rst-actions"><span className="rst-sk rst-sk--btn" /><span className="rst-sk rst-sk--btn" /></div>
  </div>
  <div className="rst-content">
    <span className="rst-sk rst-sk--tabs" />
    <div className="rst-menu">{[0, 1, 2].map(key => <div key={key} className="rst-card"><span className="rst-sk rst-sk--thumb" /><div className="rst-sk-lines"><span className="rst-sk rst-sk--line" /><span className="rst-sk rst-sk--line rst-sk--short" /></div></div>)}</div>
  </div>
</div>

export default RestaurantPage
