# ZomaFeeds — frontend

The React single-page app for all three ZomaFeeds roles: customers, restaurant partners and delivery riders. For the full product overview, backend, API and data model, see the [main README](../README.md).

**Stack:** React 19 · Vite 7 · React Router 7 · Axios · Socket.IO client · Leaflet / react-leaflet · lucide-react icons · plain CSS with design tokens.

---

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm run lint       # ESLint 9 (flat config)
npm run build      # production build → dist/
npm run preview    # serve the production build locally
```

The backend must be running for anything past the landing page. By default the app calls `http://localhost:3000`.

### Environment

Create `frontend/.env` (optional, git-ignored):

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Backend URL for REST calls (`config/api.js`) and Socket.IO (`config/socket.js`). Default `http://localhost:3000` |

Requests are sent with `withCredentials: true`, because auth is an `httpOnly` JWT cookie set by the backend — **one per role** (`token_user`, `token_foodPartner`, `token_rider`), so you can test as a customer, a restaurant and a rider in three tabs of the same browser. The backend's `FRONTEND_URL` must match the origin you run the app on, or CORS blocks every request (and the live socket).

---

## Routes

All routes are in `src/routes/AppRoutes.jsx`. Each role page renders inside a **shell**: the shell checks the session for its role (`GET /api/auth/me?role=user|foodPartner|rider`), connects the live socket as that account (`syncLiveIdentity`), and adds that role's top bar and bottom nav. A **focus** shell drops the bottom nav.

| Path | Page | Shell |
|---|---|---|
| `/` | `auth/LandingPage` | — |
| `/user/login`, `/user/register` | `auth/UserLogin`, `auth/UserRegister` | `InternalOnly` |
| `/food-partner/login`, `/food-partner/register` | `auth/FoodPartnerLogin`, `auth/FoodPartnerRegister` | `InternalOnly` |
| `/rider/login`, `/rider/register` | `auth/RiderLogin`, `auth/RiderRegister` | `InternalOnly` |
| `/home` | `general/Home` — stories, search, filters, feed, popular kitchens | Customer |
| `/reels`, `/saved` | `general/Reels`, `general/Saved` | Customer |
| `/food-partner/:id` | `general/RestaurantPage` | Customer |
| `/cart` | `general/CartPage` — cart + checkout | Customer |
| `/order/:foodId` | `general/OrderPage` — add to cart | Customer focus |
| `/payment/:orderId` | `general/PaymentPage` — live tracking + rating | Customer focus |
| `/user-profile` | `general/UserProfile` — account, notifications, addresses, orders | Customer |
| `/dashboard` | `food-partner/Dashboard` — orders, hours, menu, stories | Partner |
| `/profile` | `food-partner/Profile` — kitchen settings | Partner |
| `/create-food`, `/manage-food/:id` | `food-partner/CreateFood`, `food-partner/ManageFood` | Partner focus |
| `/rider/dashboard` | `rider/RiderDashboard` — duty status + delivery flow | Rider |
| `/rider/map` | `rider/RiderMap` — live map | Rider |
| `/rider/profile` | `rider/RiderProfile` — earnings, rating, details | Rider |

- **`InternalOnly`** auth pages render only when reached by clicking inside the app (router state `internal: true`). Opening the URL directly redirects to `/`.
- Auth is **email-OTP only**. `AuthShell` gives each role a login/register pair with Create account / Sign in tabs, and there is no role switch on auth pages.
- Any unknown path redirects to `/`.

---

## Folder layout

```text
src/
├── App.jsx                # theme + session + routes + SiteNotice
├── main.jsx
├── routes/AppRoutes.jsx   # routes, Guard, InternalOnly, role shells
├── pages/
│   ├── auth/              # landing + 6 auth pages
│   ├── general/           # customer pages
│   ├── food-partner/      # partner pages
│   └── rider/             # rider pages
├── components/
│   ├── stories/           # StoryRings (Home rings), StoryViewer (player: music + lyrics, like, partner activity sheet),
│   │                      # StoryViewersList (who viewed / liked), storyTime
│   ├── song/              # SongStudio (full-screen Instagram-style music editor), SongOverlay (lyrics / sticker on
│   │                      # reels, stories and previews), songStyles (styles, clip + lyric helpers)
│   ├── partner/           # StoriesManager (post / view / delete stories, live view + like counts), CategoryChips
│   ├── rider/             # NewOrderCard, RiderReachScreen, RiderOrderScreen, SwipeToConfirm, useRiderLocation
│   ├── BottomNav.jsx      # customer top bar (location pill, search, bell, theme) + mobile bottom nav
│   ├── AuthShell.jsx      # shared auth layout
│   ├── ReelFeed.jsx       # reels player (Reels + Saved), ReelComments, ReelStates
│   ├── SongPicker.jsx     # "Add music" row on the reel / story forms → opens SongStudio
│   ├── CheckoutSheet.jsx, AddressLocation.jsx, AddressDetailsForm.jsx, PinConfirmMap.jsx, …
│   ├── SiteNotice.jsx     # one-time cookie notice (named to avoid ad-blocker filters)
│   └── BrandMark.jsx, ThemeToggle.jsx, SessionContext.jsx, LoadingState.jsx, …
├── hooks/
│   ├── useSmoothMarker.js # rider marker tween + bearing
│   └── useCurrentLocation.js
├── config/                # api, socket, live (socket hooks), cart, notifications (unread badge), cuisines, address,
│                          # pricing, geo, map icons
└── styles/                # theme.css tokens + one stylesheet per feature
```

`public/` holds `logo-light.png` / `logo-dark.png`, `favicon.ico`, the PWA `manifest.json` and `icons/` (favicon 16/32, apple-touch 180, 192/512 rounded + maskable), `sw.js` (a pass-through service worker with no caching), the landing-page phone images, and `_redirects` for SPA hosting. Icon links in `index.html` and `manifest.json` carry `?v=2`; bump it when the icons change so browsers drop their cached copy.

---

## Styling conventions

- **Tokens** are in `src/styles/theme.css` (colours, radii, fonts, shadows, transitions), defined for light and dark. Screens use `var(--…)` and never hard-code theme colours.
- **Theme** is set as `data-theme="light|dark"` on `<html>`, saved in `localStorage` (`zomafeeds-theme`), and switched with `ThemeToggle`. Dark-only overrides use `:root[data-theme="dark"] …`.
- **Fonts:** Bricolage Grotesque for display text (`--font-display`) and Inter for everything else.
- **Breakpoint:** `960px`. Below it, screens use the mobile layout with a bottom nav; at or above it, the desktop layout with a top bar and grids.
- **One stylesheet per feature, one class prefix per stylesheet**, so features never collide. Pick a new, unused prefix for new work. The main ones:

| Prefix | Stylesheet | Area |
|---|---|---|
| `.hm-` | `home.css` | Home |
| `.st-` | `stories.css` | Story rings + viewer |
| `.rl-` / `.rv-` | `reels.css` / `reviews.css` | Reels, comments, reviews |
| `.rst-` | `restaurant.css` | Restaurant page |
| `.ct-` / `.cs-` | `cart.css` / `checkout-sheet.css` | Cart + checkout sheets |
| `.tk-` / `.rt-` | `tracking.css` / `rating.css` | Order tracking + rating |
| `.cp-` | `customer-profile.css` | Customer profile |
| `.au-` | `auth-shared.css` | Auth pages |
| `.pt-` | `partner.css` | Partner shared UI |
| `.pd-` / `.pc-` / `.pmf-` / `.pp-` / `.ps-` | `dashboard.css` / `create-food.css` / `manage-food.css` / `partner-profile.css` / `partner-stories.css` | Partner screens |
| `.rd-` / `.rs-` `.rx-` / `.rm-` / `.rp-` | `rider-dashboard.css` / `rider-shell.css` / `rider-map.css` / `rider-profile.css` | Rider screens |
| `.song-` | `song-picker.css` | "Add music" row |
| `.ss-` / `.so-` | `song-studio.css` / `song-overlay.css` | Music editor / lyrics + stickers on media |
| `.sv-` | `story-viewers.css` | Story viewer list |
| `.zf-` | `site-notice.css` | Cookie notice |

- **Don't name files or classes with "cookie", "consent", "banner" or "ad".** Browser blockers such as Brave Shields block or hide them, and in dev mode a blocked module blanks the whole app.

---

## Live updates

Every screen updates by itself — nothing should ever need a manual refresh. `src/config/live.js` wraps the single Socket.IO client from `src/config/socket.js`:

| Helper | What it does |
|---|---|
| `syncLiveIdentity(key, role)` | Called by the role shell once the session is known. Sends the tab's role in the handshake (`socket.auth = { role }`) so the server reads that role's cookie and puts the socket in the account's personal room; reconnects if the account changes |
| `useSocketEvent(event, handler)` | Subscribe for the component's lifetime (always calls the latest handler — no memoising needed) |
| `useOrderRoom(orderId)` | Follow one order's room. Reference-counted, so the tracking page and its map can both use it, and re-joined after every reconnect |
| `useRefreshOnReturn(refresh)` | Re-fetch when the tab becomes visible again or the socket reconnects after a drop |

Who listens to what:

| Screen | Events | Safety-net poll |
|---|---|---|
| Customer tracking (`PaymentPage`, `RiderTrackingMap`) | `order:updated`, `order:delivered`, `order:changed`, `rider:location` | 3 s while waiting for the restaurant, then 5 s |
| Customer nav, bell, profile (`BottomNav`, `UserProfile`) | `order:changed` (Track tab clears when done), `notification:new` | — |
| Story rings (`StoryRings`, `RestaurantPage`) | `stories:changed` | — |
| Restaurant dashboard (`Dashboard`) | `order:changed`, `partner:activity` (comments / reviews / ratings) | 8 s |
| Restaurant stories (`StoriesManager`, `StoryViewersList`) | `story:activity` (view / like counts, viewer list) | — |
| Rider dashboard (`RiderDashboard`) | `order:new`, `order:assigned`, `order:changed` | 6 s |

`useRiderLocation` sends each GPS fix over the socket (`rider:location`) and saves it with `PATCH /api/rider/location` (throttled).

In development the browser console shows `[live] connected — screens update instantly`, or `[live] cannot reach the server for live updates: …` when the socket can't connect — the first thing to check if a screen stops updating.

Vite dev server note: if a file is rewritten while Vite is watching it, Vite can occasionally cache an empty version ("does not provide an export named 'default'" for a file that is fine). Save the file again, or restart `npm run dev`.

## Before you push

```bash
npm run lint
npm run build
```

Both must pass. The build currently prints a warning about a chunk over 500 kB; this warning is known and does not fail the build.
