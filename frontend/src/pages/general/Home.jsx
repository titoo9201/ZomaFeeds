import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, MapPin, ChevronDown, Star, Navigation, Heart, MessageCircle, Bookmark, Play, WifiOff, SearchX, Store, X } from 'lucide-react'
import ThemeToggle from '../../components/ThemeToggle'
import { NotificationBell } from '../../components/BottomNav'
import { useSession } from '../../components/SessionContext'
import api from '../../config/api'
import LocationPrompt from '../../components/LocationPrompt'
import NoNearbyRestaurants from '../../components/NoNearbyRestaurants'
import StoryRings from '../../components/stories/StoryRings'
import { STANDARD_DELIVERY_RANGE_KM } from '../../config/pricing'
import '../../styles/home.css'

const TOP_FOODS_LIMIT = 12
const KITCHENS_PREVIEW = 3
const NEAR_ME_KM = 5

// Short labels for the dish-category circles (mobile, Stitch c_01).
const CATEGORY_LABELS = {
  Starters: 'Starters',
  'Main Course - Veg': 'Veg mains',
  'Main Course - Non Veg': 'Non-veg',
  'Breads / Indian Breads': 'Breads',
  'Rice & Biryani': 'Biryani',
  'Fast Food / Quick Bites': 'Quick bites',
  'Soups & Salads': 'Soups',
  'Desserts / Sweets (Meetha)': 'Desserts',
  'Beverages / Drinks': 'Drinks'
}

const partnerOf = food => (typeof food.foodPartner === 'object' && food.foodPartner) ? food.foodPartner : null
const partnerIdOf = food => partnerOf(food)?._id || food.foodPartner

// "Shop 4, 100 Ft Rd, Indiranagar, Bengaluru 560038" → "Indiranagar" (the locality before the city).
const areaOf = address => {
  if (!address) return ''
  const parts = address.split(',').map(part => part.replace(/\b\d{6}\b/g, '').trim()).filter(Boolean)
  if (!parts.length) return ''
  return parts.length >= 3 ? parts[parts.length - 2] : parts[parts.length - 1]
}
const formatKm = km => Number.isFinite(km) ? `${km.toFixed(1)}km` : ''
const formatEta = partner => Number.isFinite(partner?.etaMinMinutes) && Number.isFinite(partner?.etaMaxMinutes) ? `${partner.etaMinMinutes}–${partner.etaMaxMinutes} mins` : ''
const compact = value => {
  const number = Number(value) || 0
  if (number < 1000) return String(number)
  return `${(number / 1000).toFixed(number < 10000 ? 1 : 0).replace(/\.0$/, '')}k`
}
const isVegFood = food => partnerOf(food)?.restaurantType === 'Veg' || food.category === 'Main Course - Veg'

const Home = () => {
  const session = useSession()
  const [params, setParams] = useSearchParams()
  const searchTerm = params.get('q') || ''
  const isPickerRequested = params.get('location') === '1'

  const [partners, setPartners] = useState([])
  const [foods, setFoods] = useState([])
  const [debouncedSearch, setDebouncedSearch] = useState(searchTerm.trim().toLowerCase())
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [hasUserLocation, setHasUserLocation] = useState(null)
  const [isAutoPrompt, setIsAutoPrompt] = useState(false)
  const [filters, setFilters] = useState({ rating: false, veg: false, near: false })
  const [category, setCategory] = useState('')
  const [showAllKitchens, setShowAllKitchens] = useState(false)
  const [pendingAction, setPendingAction] = useState('')
  const pickerRef = useRef(null)

  const updateParams = useCallback(patch => setParams(previous => {
    const next = new URLSearchParams(previous)
    Object.entries(patch).forEach(([key, value]) => { if (value) next.set(key, value); else next.delete(key) })
    return next
  }, { replace: true }), [setParams])

  const loadFeed = useCallback(() => Promise.all([api.get('/api/food-partner'), api.get('/api/food')])
    .then(([partnerResponse, foodResponse]) => {
      setPartners(partnerResponse.data.foodPartners || [])
      setFoods(foodResponse.data.foodItems || [])
      setHasUserLocation(foodResponse.data.hasUserLocation)
      setError('')
      return foodResponse.data.hasUserLocation
    }), [])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchTerm.trim().toLowerCase()), 280)
    return () => window.clearTimeout(timer)
  }, [searchTerm])

  useEffect(() => {
    loadFeed()
      .then(hasLocation => setIsAutoPrompt(!hasLocation))
      .catch(() => setError('Unable to load food discovery right now.'))
      .finally(() => setIsLoading(false))
  }, [loadFeed])

  const retry = () => {
    setIsLoading(true)
    setError('')
    loadFeed().catch(() => setError('Unable to load food discovery right now.')).finally(() => setIsLoading(false))
  }

  const isPickerOpen = isPickerRequested || isAutoPrompt
  useEffect(() => {
    if (isPickerRequested) pickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [isPickerRequested])

  const openPicker = () => updateParams({ location: '1' })
  const closePicker = () => { setIsAutoPrompt(false); updateParams({ location: null }) }
  // The "Delivering to" label lives in the session (Guard → /api/auth/me), so reload to pick it up.
  const handleLocationSet = () => {
    const next = new URLSearchParams(params)
    next.delete('location')
    const query = next.toString()
    window.location.replace(`/home${query ? `?${query}` : ''}`)
  }

  const isSearching = Boolean(debouncedSearch)
  const activeFilterCount = Number(filters.rating) + Number(filters.veg) + Number(filters.near) + Number(Boolean(category))
  const toggleFilter = key => setFilters(previous => ({ ...previous, [key]: !previous[key] }))
  const clearFilters = () => { setFilters({ rating: false, veg: false, near: false }); setCategory('') }

  const partnerPopularity = useMemo(() => new Map(partners.map(partner => [partner._id, (partner.customersServed || 0) + (partner.reviewCount || 0)])), [partners])

  const searchedFoods = useMemo(() => foods.filter(food => {
    if (!isSearching) return true
    const partner = partnerOf(food)
    return `${food.name} ${food.description || ''} ${partner?.name || ''}`.toLowerCase().includes(debouncedSearch)
  }), [foods, isSearching, debouncedSearch])

  const visibleFoods = useMemo(() => {
    let list = searchedFoods.filter(food => {
      const partner = partnerOf(food)
      if (filters.rating && !(Number(food.averageRating) >= 4)) return false
      if (filters.veg && !isVegFood(food)) return false
      if (filters.near && !(Number.isFinite(partner?.distanceKm) && partner.distanceKm <= NEAR_ME_KM)) return false
      if (category && food.category !== category) return false
      return true
    })
    // Radius-filtered feeds already come back rating-sorted from the server; only re-sort the popularity fallback.
    if (!hasUserLocation || isSearching) list = [...list].sort((a, b) => (partnerPopularity.get(partnerIdOf(b)) || 0) - (partnerPopularity.get(partnerIdOf(a)) || 0))
    if (filters.near) list = [...list].sort((a, b) => (partnerOf(a)?.distanceKm ?? Infinity) - (partnerOf(b)?.distanceKm ?? Infinity))
    return isSearching || activeFilterCount ? list : list.slice(0, TOP_FOODS_LIMIT)
  }, [searchedFoods, filters, category, hasUserLocation, isSearching, activeFilterCount, partnerPopularity])

  const filteredPartners = useMemo(() => isSearching
    ? partners.filter(partner => `${partner.name} ${partner.address || ''} ${(partner.cuisines || []).join(' ')}`.toLowerCase().includes(debouncedSearch))
    : [], [partners, isSearching, debouncedSearch])

  // First photo of each restaurant's dishes — fallback artwork when a kitchen has no profile picture.
  const dishImageByPartner = useMemo(() => {
    const map = new Map()
    // Prefer a photo dish; fall back to the restaurant's first video dish (its first frame is shown).
    foods.forEach(food => {
      const id = partnerIdOf(food)
      if (!id || !food.video) return
      const current = map.get(id)
      if (!current || (current.type !== 'image' && food.mediaType === 'image')) map.set(id, { src: food.video, type: food.mediaType === 'image' ? 'image' : 'video' })
    })
    return map
  }, [foods])

  const categories = useMemo(() => {
    const map = new Map()
    foods.forEach(food => {
      if (!food.category) return
      const current = map.get(food.category)
      if (!current) map.set(food.category, { name: food.category, media: food.video, mediaType: food.mediaType })
      else if (current.mediaType !== 'image' && food.mediaType === 'image') map.set(food.category, { ...current, media: food.video, mediaType: 'image' })
    })
    return [...map.values()]
  }, [foods])

  const popularKitchens = useMemo(() => [...partners].sort((a, b) => (partnerPopularity.get(b._id) || 0) - (partnerPopularity.get(a._id) || 0)), [partners, partnerPopularity])
  const shownKitchens = showAllKitchens ? popularKitchens : popularKitchens.slice(0, KITCHENS_PREVIEW)

  const updateFood = (id, patch) => setFoods(previous => previous.map(food => food._id === id ? { ...food, ...patch } : food))
  const likeFood = async food => {
    setPendingAction(`like-${food._id}`)
    setActionError('')
    try { const { data } = await api.post('/api/food/like', { foodId: food._id }); updateFood(food._id, { liked: data.liked, likeCount: data.likeCount }) } catch { setActionError('Unable to update this like.') } finally { setPendingAction('') }
  }
  const saveFood = async food => {
    setPendingAction(`save-${food._id}`)
    setActionError('')
    try { const { data } = await api.post('/api/food/save', { foodId: food._id }); updateFood(food._id, { saved: data.saved, savesCount: data.savesCount }) } catch { setActionError('Unable to update this save.') } finally { setPendingAction('') }
  }

  const hasNoNearbyRestaurants = !isLoading && !error && hasUserLocation && foods.length === 0
  const showDiscovery = !isLoading && !error && !hasNoNearbyRestaurants
  const locationLabel = session?.account?.locationLabel

  const chips = <div className="hm-chips" role="group" aria-label="Filters">
    <button type="button" className={`hm-chip ${filters.rating ? 'is-active' : ''}`} aria-pressed={filters.rating} onClick={() => toggleFilter('rating')}><Star size={14} strokeWidth={1.5} fill="currentColor" aria-hidden="true" />Rating 4+</button>
    <button type="button" className={`hm-chip ${filters.veg ? 'is-active' : ''}`} aria-pressed={filters.veg} onClick={() => toggleFilter('veg')}><span className="hm-chip__veg" aria-hidden="true" />Veg</button>
    <button type="button" className={`hm-chip ${filters.near ? 'is-active' : ''}`} aria-pressed={filters.near} onClick={() => toggleFilter('near')}><Navigation size={14} strokeWidth={1.5} aria-hidden="true" />Near me</button>
  </div>

  const kitchensSection = popularKitchens.length > 0 && <section className="hm-kitchens" aria-label="Popular kitchens">
    <div className="hm-kitchens__head">
      <h2>Popular kitchens</h2>
      {popularKitchens.length > KITCHENS_PREVIEW && <button type="button" className="hm-link" onClick={() => setShowAllKitchens(value => !value)}>{showAllKitchens ? 'Show less' : 'See all'}</button>}
    </div>
    {shownKitchens.map(partner => <KitchenCard key={partner._id} partner={partner} fallbackImage={dishImageByPartner.get(partner._id)} />)}
  </section>

  return <main className="hm-page">
    <header className="hm-mobile-head">
      <button type="button" className="hm-deliver" onClick={openPicker} aria-label={locationLabel ? `Delivering to ${locationLabel}. Change location` : 'Set your delivery location'}>
        <MapPin size={20} strokeWidth={1.5} className="hm-deliver__pin" aria-hidden="true" />
        <span className="hm-deliver__text">
          <span className="hm-deliver__eyebrow">Delivering to</span>
          <span className="hm-deliver__label"><span>{locationLabel || 'Set location'}</span><ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" /></span>
        </span>
      </button>
      <div className="hm-mobile-head__tools"><NotificationBell /><ThemeToggle /></div>
    </header>

    <div className="hm-body">
      <label className="hm-search">
        <span className="sr-only">Search dishes or restaurants</span>
        <Search size={16} strokeWidth={1.5} aria-hidden="true" />
        <input type="search" value={searchTerm} onChange={event => updateParams({ q: event.target.value })} placeholder="Search dishes, reels, or kitchens..." />
      </label>

      {isPickerOpen && <div ref={pickerRef} className="hm-picker"><LocationPrompt onLocationSet={handleLocationSet} onSkip={closePicker} /></div>}

      {isLoading ? <HomeSkeleton /> : error ? <div className="hm-state hm-state--error" role="alert">
        <span className="hm-state__row"><WifiOff size={20} strokeWidth={1.5} aria-hidden="true" /><span>{error}</span></span>
        <button type="button" className="hm-btn" onClick={retry}>Retry</button>
      </div> : hasNoNearbyRestaurants ? <NoNearbyRestaurants onChangeLocation={isPickerOpen ? undefined : openPicker} /> : null}

      {showDiscovery && <>
        <section className="hm-discover" aria-label="Stories and filters">
          {!isSearching && <StoryRings className="hm-stories" />}
          {!isSearching && categories.length > 1 && <div className="hm-cats" role="group" aria-label="Food categories">
            {categories.map(item => <button key={item.name} type="button" className={`hm-cat ${category === item.name ? 'is-active' : ''}`} aria-pressed={category === item.name} onClick={() => setCategory(current => current === item.name ? '' : item.name)}>
              <span className="hm-cat__img">{item.mediaType === 'image' ? <img src={item.media} alt="" loading="lazy" /> : <video src={`${item.media}#t=0.5`} muted playsInline preload="metadata" aria-hidden="true" />}</span>
              <span className="hm-cat__label">{CATEGORY_LABELS[item.name] || item.name}</span>
            </button>)}
          </div>}
          {chips}
        </section>

        <div className="hm-grid">
          <section className="hm-feed-col" aria-label="Food video feed">
            {isSearching && <div className="hm-results">
              <h2 className="hm-results__title">Search results for “{searchTerm.trim()}”</h2>
              {filteredPartners.map(partner => <RestaurantResult key={partner._id} partner={partner} fallbackImage={dishImageByPartner.get(partner._id)} />)}
            </div>}
            {actionError && <p className="error-text hm-action-error" role="alert">{actionError}</p>}
            {visibleFoods.length > 0
              ? <div className="hm-feed">{visibleFoods.map(food => <FeedCard key={food._id} food={food} onLike={likeFood} onSave={saveFood} pendingAction={pendingAction} />)}</div>
              : <div className="hm-empty">
                <span className="hm-empty__icon" aria-hidden="true">{isSearching ? <SearchX size={20} strokeWidth={1.5} /> : <Store size={20} strokeWidth={1.5} />}</span>
                <div className="hm-empty__text">
                  <strong>{activeFilterCount ? 'No dishes match these filters' : isSearching ? `No food reel matched “${searchTerm.trim()}”.` : 'No food reels yet.'}</strong>
                  <span>{activeFilterCount ? (filters.near && !hasUserLocation ? 'Set your delivery location to see kitchens near you.' : 'Try removing a filter to see more dishes.') : isSearching ? 'Try a different dish or restaurant name.' : 'Kitchens near you haven’t posted any dishes yet.'}</span>
                </div>
                {activeFilterCount > 0 && <button type="button" className="hm-btn hm-btn--soft" onClick={clearFilters}><X size={14} strokeWidth={1.5} aria-hidden="true" />Clear filters</button>}
              </div>}
          </section>
          <aside className="hm-aside">{kitchensSection}</aside>
        </div>
      </>}
    </div>
  </main>
}

const Placeholder = ({ partner }) => <span className="hm-placeholder" aria-hidden="true"><span>{partner.name?.trim()?.slice(0, 1)?.toUpperCase() || <Store size={24} strokeWidth={1.5} />}</span></span>

// Small square thumbnail (search results): the restaurant's own photo first, then a dish.
const KitchenImage = ({ partner, fallbackImage }) => {
  if (partner.profilePicture) return <img src={partner.profilePicture} alt={`${partner.name}`} loading="lazy" />
  if (fallbackImage?.type === 'image') return <img src={fallbackImage.src} alt={`${partner.name}`} loading="lazy" />
  if (fallbackImage?.type === 'video') return <video src={fallbackImage.src} muted playsInline preload="metadata" aria-label={partner.name} />
  return <Placeholder partner={partner} />
}

// Wide banner (Popular kitchens): a dish photo like Stitch, with the restaurant's photo as a small
// avatar. A portrait profile photo is only used as the banner when there's no dish media, and is
// anchored to the top so faces aren't cropped off.
const KitchenBanner = ({ partner, dish }) => {
  if (!dish) return partner.profilePicture ? <img className="hm-kitchen__portrait" src={partner.profilePicture} alt={`${partner.name}`} loading="lazy" /> : <Placeholder partner={partner} />
  return <>
    {dish.type === 'image' ? <img src={dish.src} alt="" loading="lazy" /> : <video src={dish.src} muted playsInline preload="metadata" aria-hidden="true" />}
    <span className="hm-kitchen__avatar" aria-hidden="true">{partner.profilePicture ? <img src={partner.profilePicture} alt="" loading="lazy" /> : <span>{partner.name?.trim()?.slice(0, 1)?.toUpperCase() || '?'}</span>}</span>
  </>
}

const RatingBadge = ({ value, size = 'sm' }) => Number(value) > 0
  ? <span className={`hm-rating hm-rating--${size}`}><Star size={size === 'sm' ? 12 : 14} strokeWidth={1.5} fill="currentColor" aria-hidden="true" /><span className="tabular">{Number(value).toFixed(1)}</span><span className="sr-only"> out of 5</span></span>
  : <span className={`hm-rating hm-rating--${size} hm-rating--new`}>New</span>

const FeedMedia = ({ food }) => {
  const videoRef = useRef(null)
  const isVideo = food.mediaType !== 'image'
  useEffect(() => {
    const video = videoRef.current
    if (!isVideo || !video || !('IntersectionObserver' in window)) return undefined
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6) video.play().catch(() => {})
      else video.pause()
    }, { threshold: [0, 0.6] })
    observer.observe(video)
    return () => observer.disconnect()
  }, [isVideo])
  return isVideo
    ? <video ref={videoRef} src={food.video} muted loop playsInline preload="metadata" aria-label={food.name} />
    : <img src={food.video} alt={food.name} loading="lazy" />
}

const FeedCard = ({ food, onLike, onSave, pendingAction }) => {
  const partner = partnerOf(food)
  const partnerLink = partner?._id ? `/food-partner/${partner._id}` : null
  const meta = [areaOf(partner?.address), formatKm(partner?.distanceKm), formatEta(partner)].filter(Boolean).join(' · ')
  const isPremiumDistance = partner?.distanceKm > STANDARD_DELIVERY_RANGE_KM
  const isClosed = partner && partner.isOpen === false
  const isBusy = Boolean(pendingAction)
  const AvatarWrap = partnerLink ? Link : 'span'
  return <article className="hm-card">
    <header className="hm-card__head">
      <AvatarWrap {...(partnerLink ? { to: partnerLink } : {})} className="hm-card__who">
        <span className="hm-card__ring">{partner?.profilePicture ? <img src={partner.profilePicture} alt="" /> : <span className="hm-card__initial" aria-hidden="true">{partner?.name?.trim()?.slice(0, 1)?.toUpperCase() || '?'}</span>}</span>
        <span className="hm-card__id">
          <span className="hm-card__name">{partner?.name || 'Food partner'}</span>
          {(meta || isClosed) && <span className="hm-card__meta tabular">{meta}{isClosed && <span className="hm-card__closed">{meta ? ' · ' : ''}Closed</span>}</span>}
        </span>
      </AvatarWrap>
      {partner && <RatingBadge value={partner.averageRating} />}
    </header>
    <Link to={partnerLink ? `${partnerLink}?food=${food._id}` : `/order/${food._id}`} className="hm-card__media" aria-label={`View ${food.name}`}>
      <FeedMedia food={food} />
      {food.mediaType !== 'image' && <span className="hm-card__play" aria-hidden="true"><Play size={16} strokeWidth={1.5} fill="currentColor" /></span>}
      {isPremiumDistance && <span className="hm-card__badge tabular">{partner.distanceKm}km · higher delivery fee</span>}
    </Link>
    <div className="hm-card__body">
      <div className="hm-card__actions">
        <div className="hm-card__social">
          <button type="button" className={`hm-act ${food.liked ? 'is-liked' : ''}`} aria-label={food.liked ? 'Unlike' : 'Like'} aria-pressed={Boolean(food.liked)} disabled={isBusy} onClick={() => onLike(food)}>
            <Heart size={20} strokeWidth={1.5} fill={food.liked ? 'currentColor' : 'none'} aria-hidden="true" /><span className="tabular">{compact(food.likeCount)}</span>
          </button>
          <Link to="/reels" className="hm-act" aria-label={`${food.commentsCount || 0} comments`}>
            <MessageCircle size={20} strokeWidth={1.5} aria-hidden="true" /><span className="tabular">{compact(food.commentsCount)}</span>
          </Link>
          <button type="button" className={`hm-act ${food.saved ? 'is-saved' : ''}`} aria-label={food.saved ? 'Remove from saved' : 'Save'} aria-pressed={Boolean(food.saved)} disabled={isBusy} onClick={() => onSave(food)}>
            <Bookmark size={20} strokeWidth={1.5} fill={food.saved ? 'currentColor' : 'none'} aria-hidden="true" />{Number(food.savesCount) > 0 && <span className="tabular">{compact(food.savesCount)}</span>}
          </button>
        </div>
        {food.isAvailable === false
          ? <span className="hm-order is-disabled" aria-disabled="true">Unavailable</span>
          : food.foodPartner?.isOpen === false
            ? <span className="hm-order is-disabled" aria-disabled="true">Closed</span>
            : <Link to={`/order/${food._id}`} className="hm-order tabular">Order ₹{food.price}</Link>}
      </div>
      <p className="hm-card__caption"><strong>{food.name}</strong>{food.description ? <> — {food.description}</> : null}</p>
    </div>
  </article>
}

const KitchenCard = ({ partner, fallbackImage }) => {
  const cuisines = partner.cuisines?.length ? partner.cuisines.join(' · ') : partner.restaurantType
  const eta = formatEta(partner)
  return <Link to={`/food-partner/${partner._id}`} className="hm-kitchen">
    <span className="hm-kitchen__img">
      <KitchenBanner partner={partner} dish={fallbackImage} />
      <RatingBadge value={partner.averageRating} size="md" />
    </span>
    <span className="hm-kitchen__body">
      <span className="hm-kitchen__text">
        <span className="hm-kitchen__name">{partner.name}</span>
        {cuisines && <span className="hm-kitchen__cuisines">{cuisines}</span>}
      </span>
      {eta && <span className="hm-kitchen__eta tabular">{eta}</span>}
    </span>
  </Link>
}

const RestaurantResult = ({ partner, fallbackImage }) => {
  const meta = [formatKm(partner.distanceKm), formatEta(partner), partner.isOpen === false ? 'Closed' : ''].filter(Boolean).join(' · ')
  return <div className="hm-result">
    <Link to={`/food-partner/${partner._id}`} className="hm-result__main">
      <span className="hm-result__img"><KitchenImage partner={partner} fallbackImage={fallbackImage} /></span>
      <span className="hm-result__text">
        <span className="hm-result__name">{partner.name}</span>
        <span className="hm-result__meta tabular">{meta || (partner.cuisines?.length ? partner.cuisines.join(' · ') : partner.address)}</span>
      </span>
    </Link>
    {partner.reviewCount > 0 && <Link to={`/food-partner/${partner._id}`} className="hm-result__rating" aria-label={`Rated ${partner.averageRating} from ${partner.reviewCount} reviews`}>
      <span className="hm-result__star" aria-hidden="true">★</span><span className="tabular">{Number(partner.averageRating).toFixed(1)} ({partner.reviewCount})</span>
    </Link>}
  </div>
}

const HomeSkeleton = () => <div className="hm-skeleton" role="status" aria-live="polite">
  <span className="sr-only">Loading food discovery...</span>
  <div className="hm-skeleton__rings" aria-hidden="true">{[0, 1, 2, 3, 4].map(item => <span key={item} className="hm-skel hm-skel--ring" />)}</div>
  <div className="hm-skeleton__grid" aria-hidden="true">
    {[0, 1].map(item => <div key={item} className="hm-skeleton__card">
      <div className="hm-skeleton__row"><span className="hm-skel hm-skel--avatar" /><span className="hm-skeleton__lines"><span className="hm-skel hm-skel--line" /><span className="hm-skel hm-skel--line hm-skel--short" /></span></div>
      <span className="hm-skel hm-skel--media" />
    </div>)}
  </div>
</div>

export default Home
