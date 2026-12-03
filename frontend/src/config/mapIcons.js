import L from 'leaflet'

// Map markers are drawn as Lucide-style SVG icons inside circles (the design system bans emoji
// icons). Path data is copied from Lucide (ISC licence) so no React rendering is needed here.
const svg = (paths, size = 16) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`

const STORE_PATHS = '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>'
const HOUSE_PATHS = '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'
const NAVIGATION_PATHS = '<polygon points="12 2 19 21 12 17 5 21 12 2" fill="currentColor"/>'
export const MAP_PIN_PATHS = '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>'

const makePinIcon = (paths, className) => L.divIcon({
  html: `<span class="map-marker ${className}">${svg(paths)}</span>`,
  className: 'map-marker-wrap',
  iconSize: [36, 36],
  iconAnchor: [18, 18]
})

export const RESTAURANT_ICON = makePinIcon(STORE_PATHS, 'map-marker--restaurant')
export const CUSTOMER_ICON = makePinIcon(HOUSE_PATHS, 'map-marker--customer')

// The rider marker is a red circle whose arrow is rotated to face the direction of travel
// (bearing in degrees, 0 = north).
export const makeRiderIcon = (bearing = 0) => L.divIcon({
  html: `<span class="map-marker map-marker--rider"><span class="map-marker__heading" style="transform: rotate(${bearing}deg);">${svg(NAVIGATION_PATHS, 18)}</span></span>`,
  className: 'map-marker-wrap',
  iconSize: [40, 40],
  iconAnchor: [20, 20]
})

// ---- Customer order-tracking pins (Stitch c_16): stroke 1.5, bike rider pin, own `.tk-pin` classes ----
const trackSvg = (paths, size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`
const BIKE_PATHS = '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>'
const makeTrackIcon = (paths, kind, box, glyph) => L.divIcon({
  html: `<span class="tk-pin tk-pin--${kind}">${trackSvg(paths, glyph)}</span>`,
  className: 'tk-pin-wrap',
  iconSize: [box, box],
  iconAnchor: [box / 2, box / 2]
})
export const TRACK_RESTAURANT_ICON = makeTrackIcon(STORE_PATHS, 'restaurant', 36, 16)
export const TRACK_HOME_ICON = makeTrackIcon(HOUSE_PATHS, 'home', 36, 16)
export const TRACK_RIDER_ICON = makeTrackIcon(BIKE_PATHS, 'rider', 40, 20)

// Rider screens (Stitch rd_03/rd_04): solid stop pins — red store for pickup, green house for
// drop — with a dark ring, sized per map (32px mini map, 40px full map).
export const makeStopIcon = (kind, size = 36) => L.divIcon({
  html: `<span class="map-stop map-stop--${kind}" style="width:${size}px;height:${size}px">${svg(kind === 'store' ? STORE_PATHS : HOUSE_PATHS, Math.round(size / 2))}</span>`,
  className: 'map-marker-wrap',
  iconSize: [size, size],
  iconAnchor: [size / 2, size / 2]
})
