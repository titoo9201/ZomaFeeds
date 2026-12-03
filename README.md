<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/public/logo-dark.png" />
  <img src="frontend/public/logo-light.png" width="260" alt="ZomaFeeds logo" />
</picture>

# ZomaFeeds

**Food, but make it watchable.**

Scroll bite-sized food reels and stories from restaurants near you, order in a tap, and watch a real rider carry it to your door on a live map — or bring your restaurant or your bike onto ZomaFeeds and start earning instantly.

[![Node.js](https://img.shields.io/badge/Node.js-runtime-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![MongoDB](https://img.shields.io/badge/MongoDB-8%20(Mongoose)-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-realtime-010101?logo=socketdotio&logoColor=white)](https://socket.io)
[![Leaflet](https://img.shields.io/badge/Leaflet-OpenStreetMap-199900?logo=leaflet&logoColor=white)](https://leafletjs.com)
[![Auth](https://img.shields.io/badge/Auth-JWT%20%2B%20email%20OTP-black?logo=jsonwebtokens&logoColor=white)](#email-otp-auth-all-three-roles)
[![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)](#-features)
[![License](https://img.shields.io/badge/License-Proprietary-lightgrey)](#-license)

</div>

---

## 📑 Table of contents

- [Overview](#-overview)
- [Features](#-features)
- [Tech stack](#-tech-stack)
- [Architecture](#-architecture)
- [Data model](#-data-model)
- [Key flows](#-key-flows)
- [Bill breakdown](#-bill-breakdown)
- [Project structure](#-project-structure)
- [Getting started](#-getting-started)
- [Environment variables](#-environment-variables)
- [Deployment notes](#-deployment-notes)
- [API reference](#-api-reference)
- [Design system](#-design-system)
- [Roadmap](#-roadmap)
- [Contributing](#-contributing)
- [Contact](#-contact)

---

## 🍜 Overview

**ZomaFeeds** is a full-stack, **three-sided** food delivery platform built around a simple idea borrowed from Instagram: **you decide what to eat by watching it, not by reading a menu** — and then you watch it actually arrive, live, on a map.

Three experiences live in one codebase, each behind its own role-based route guard and its own auth cookie — so one browser can even be logged in as a customer, a restaurant and a rider at the same time:

- **For foodies** — a Home feed with restaurant **stories**, search, filters and delivery-time estimates; a Reels-style vertical feed of real dishes; restaurant pages; a saved-address book; a multi-item cart (one restaurant at a time) with a single-page checkout and a full GST/fee breakdown; and a live order tracker that shows a real rider gliding toward you.
- **For restaurant partners** — a dashboard to run the kitchen: accept/reject orders, set opening hours and an open/closed switch, manage the menu, post 24-hour stories (and see who viewed and liked them), add Instagram-style music with synced lyrics to every reel or story, set cuisines, preparation time and a packaging charge, and see exactly which rider picked up which order.
- **For delivery riders** — a step-by-step delivery flow: a full-screen "New order!" card with a distance breakdown, Accept/Deny, "Reach pickup" → "Pick order" → "Reach drop" → "Drop order", each with one-tap navigation and calling, a live map tab, and a Today / Yesterday / Past 30 days earnings dashboard with the rider's rating.

Everything — auth, media storage, email, real-time location, routing, geocoding, and the music search — is wired to real, working services (MongoDB, ImageKit, Brevo, OpenStreetMap/OSRM, a JioSaavn API), not mocked stubs. Payment is intentionally a dummy flow (UPI/Card/COD selection with a realistic bill), since no real payment gateway is wired in — see [Roadmap](#-roadmap).

Login and signup are **email-OTP only** for all three roles — there are no passwords anywhere in the app.

Every screen is **live**: an order being paid, accepted, picked up or delivered, a story being viewed or liked, a new comment or notification — it shows up on the other screens within a fraction of a second, with no refresh (see [Live updates](#live-updates--every-screen-without-a-refresh)).

---

## ✨ Features

### 🧑‍🍳 For foodies

| | |
|---|---|
| 🏠 | **Home feed** — a top bar with a **"Delivering to …" location pill**, a search box and a **notification bell with an unread count**; restaurant **story rings**; filter chips; dish cards (restaurant avatar, area · distance · ETA, rating badge, like/comment/save, "Order ₹price"); and a **Popular kitchens** list (a sidebar on desktop, a section on mobile) |
| ⭕ | **Restaurant stories** — a ring of nearby restaurants with active stories (colourful ring = unseen, grey = all seen, unseen first). Tap to open a full-screen player: progress bars, tap left/right to go back/forward, hold to pause, swipe sideways to switch restaurant, swipe down to close, "Visit store". If the restaurant added **music**, its chosen clip plays over the story with **synced lyrics or a music sticker** (the style the restaurant picked), the track name at the top and a mute button. A **heart** button likes the story |
| 🔎 | **Search** — matches dish names, descriptions and restaurant names, plus restaurants by name, address and cuisine |
| 🎚️ | **Filters** — Rating 4+ (dish average ≥ 4), Veg (pure-veg restaurant or a "Main Course - Veg" dish) and Near me (restaurants within 5 km, nearest first), plus category chips |
| ⏱️ | **Delivery-time estimate** — every restaurant shows an ETA range: the restaurant's own preparation time plus travel time at an average 20 km/h, rounded to a 5-minute range (e.g. "35–40 mins") |
| 🎬 | **Reels-first discovery** — a vertical, swipeable feed of food videos *or photos* with autoplay, in a frosted-glass layout on both mobile and desktop |
| 📍 | **30 km discovery radius, two delivery tiers** — restaurants within 30 km of your saved location (`$geoNear`), sorted by rating: up to 15 km at the normal delivery fee, 15–30 km still orderable at a distance-scaled premium fee (clearly labelled). If nothing is within 30 km, Home and Reels say "no restaurant available in your area yet" instead of showing an empty feed |
| ❤️💬🔖 | **Like, save & comment** on any reel — live counts, comment avatars and timestamps, **edit your own comment**, **like comments**, and delete your own (inline or by long-press) |
| 🏪 | **Restaurant page** (`/food-partner/:id`) — avatar with story ring, stats, rating, veg/non-veg badge, cuisines, opening status ("Open till 11:30 PM" / "Opens at 6:00 PM"), "Notify me", and Reels-grid / Menu-list tabs with Add buttons |
| ⭐ | **Dish + restaurant ratings** — every reel shows its own average rating, and checkout shows both the dish's rating and the restaurant's overall rating |
| 🏠💌 | **Labelled address book** — save multiple addresses (Home, Girlfriend, Boyfriend, Friend, Relative, Other), each set from your live GPS location *or* a pasted Google Maps link, confirmed on a draggable-pin map (Map/Satellite toggle). Each address has a free-text address plus optional **house/flat no.** and **landmark** fields, shown to the restaurant and rider so they can find the door; the actual location always comes from the confirmed pin |
| 🛒 | **Multi-item cart, one restaurant at a time** — add as many dishes as you like from one restaurant; adding from a *different* restaurant warns you first ("this will replace your current cart") |
| 🧺 | **Single-page checkout** — every item with its own quantity stepper, address and payment sheets, and a live bill preview with the ETA *before* you place the order |
| 🧾 | **Full itemised bill** — item total → restaurant GST (5%) → packaging charge → distance-based delivery fee → platform fee → GST on fees (18%) → grand total. See [Bill breakdown](#-bill-breakdown) |
| 💳 | **Dummy payment flow** — UPI, Card or Cash on Delivery (no real money moves); a COD total is rounded to a whole rupee (a "Round off (COD only)" line reconciles it) |
| ⏳ | **Auto-cancel if the restaurant doesn't answer** — while an order waits for the restaurant, the tracking screen shows a countdown; if the restaurant hasn't accepted or rejected it in time (10 minutes by default), the order is cancelled automatically and refunded if it was prepaid |
| 🛵🗺️ | **Live order tracking** — a real Leaflet/OpenStreetMap route from the moment the order is placed (pickup → drop). Once a rider is assigned the map always shows the **whole restaurant → home road** (faint) with the part the rider **still has to ride** drawn on top in solid red (to the restaurant before pickup, to your door after), a rider marker that **glides and rotates to face the direction of travel**, an "Arriving in N mins" pill, and restaurant/rider contact cards (with the rider's rating) and one-tap `tel:` calling. Every status change arrives live |
| 🔗 | **A "Track" tab** that replaces "Cart" in the bottom nav only while an order is in progress, and disappears again once it's delivered |
| 🌟 | **Post-delivery rating screen** — the moment the rider marks the order delivered (`order:delivered` over Socket.IO), tracking switches to a rating prompt: a 1–5 star dish review (with optional text) plus separate 1–5 star ratings **with optional written reviews** for the restaurant and the rider |
| 🔔 | **Notifications** — "Notify me" for closed restaurants (sent when the partner switches back on *or* when the opening time arrives), a notification when your rider picks up your food, an unread badge on the bell, and **mark all as read** |
| 🔑 | **Email-OTP login and signup** — no passwords: enter your email, get a 4-digit code, done |
| 🔈 | **Reel sound control** — a reel plays its own audio by default; if the partner added music, the video mutes and the song plays instead, with its **lyrics or music sticker** on the reel. One global mute toggle — muting only silences the song, so lyrics stay in time |
| 🔄 | **Reels refresh** — tapping the Reels tab while already on it re-fetches and jumps to the first reel; pulling down on the first reel triggers pull-to-refresh |
| 📲 | **Installable PWA** — a real manifest + service worker, so Chrome/Android offer "Install app" |
| ⚡ | **Live everywhere** — tracking, the Track tab, the notification bell, the profile's order list and story rings update the moment something changes, without reloading |
| 🍪 | **One-time cookie notice** — a dismissible notice explaining that a cookie keeps you logged in; dismissal is remembered in `localStorage`. Its file and class names avoid the words "cookie"/"consent" so ad blockers such as Brave Shields don't block it (which used to blank the whole app in dev) |
| 🌗 | **Light/dark theme** with separate light/dark logos, remembered across visits; a red play-button app icon and favicon |

### 🍽️ For restaurant partners

| | |
|---|---|
| 📊 | **Dashboard-first login** — kitchen status, revenue stats, the live order board, menu tiles, recent comments/reviews and the stories manager on one screen |
| 🟢🕘 | **Open/closed switch + opening hours** — the restaurant takes orders only when the switch is on **and** the current time is inside its opening–closing window. Hours are read in the restaurant's timezone (India by default), overnight windows like 18:00–02:00 work, and equal times mean open all day |
| 🧾 | **Order board** — Today / Yesterday / Past, with orders-served and revenue stats (your item-total share, not the customer's full bill); history for the last 30 days or 6 months, and a **customer filter** by name, email or phone |
| ✅❌ | **Accept / Reject** — accepting moves the order into your kitchen queue; rejecting requires a reason and refunds a paid order automatically. Orders you don't answer in time are auto-cancelled |
| 🚚🛵 | **See exactly who's delivering** — once a rider claims the order, the card shows their name and live status ("heading here for pickup" → "out for delivery with …"), with one-tap call buttons for the customer and the rider |
| ⚡ | **Live dashboard** — new paid orders, rider claims, pickups, deliveries, cancellations, new comments, reviews and ratings appear instantly (no refresh); a quiet 8-second refresh stays on as a safety net |
| ⭕ | **Stories** — post a photo or a video up to 30 s (max 50 MB) that customers nearby see in their story rings for **24 hours**. Optionally **add music** with the Instagram-style editor (below) — a photo then stays on screen for the clip length; for a video the clip can't be longer than the video and replaces its sound. Each story shows time left and live **view and like counts**; tap them (or "Activity" in the full-screen player) for the **viewer list**: who watched, how long ago, and a heart for who liked it. Delete any story. Expired stories and their media are removed automatically |
| 🍜 | **Cuisines & prep time** — pick up to 6 cuisines (shown on cards, the restaurant page, and searchable) and a preparation time that feeds the customer-facing ETA |
| 📦💰 | **Optional packaging charge** — a flat per-order fee, shown as its own line on every bill |
| 📍 | **30 km reach, two delivery tiers** — the same for every restaurant: 15 km at the normal fee, 15–30 km at a premium fee; customers beyond 30 km never see you |
| 🍕 | **Full menu control** — add, edit (name, description, price, category, availability) or delete any item; upload a **photo or a video** for each reel (videos 5–30 s, checked when the file is picked) |
| 🎵 | **Instagram-style music editor** (reels and stories) — "Add music" opens a full-screen editor: search JioSaavn with previews, then edit **on top of your actual photo/video** while the clip loops. Pick how the song looks — **4 synced-lyrics styles** (bold, typewriter, karaoke, italic; lyrics from LRCLIB) or a **music sticker** / **album-art sticker**, or music only — drag the sticker anywhere, tap the **duration circle** for a 5–30 s clip (capped to the video's length), and scroll the **gradient waveform** to choose the part that plays (dots mark the lyric lines). A new song starts at its first sung line. Customers see exactly that style, in sync, on the reel or story |
| ⭐💬 | **Ratings, comments and likes** on your own reels, per item and restaurant-wide |
| 🏪 | **Editable kitchen profile** — name, contact, phone, address, location (GPS or a pasted Google Maps link, confirmed on a map), restaurant type, cuisines, prep time, packaging charge, photo |
| 🗑️☁️ | **Cloud storage cleans up after itself** — deleting a reel or story, or replacing a profile picture, deletes the old file from ImageKit too |
| 📧 | **Automatic emails** — a welcome email on signup, then an itemised bill, out-for-delivery and delivered emails as the order moves along |

### 🛵 For delivery riders

| | |
|---|---|
| 🧭 | **Step-by-step delivery flow** — one full-screen step at a time: **New order!** (map, trip/pickup/drop distances, Accept/Deny) → **Reach pickup** (live map, call the restaurant, Navigate) → **Pick order** (order ID, items, restaurant/customer details) → **Reach drop** (live map, call the customer) → **Drop order** ("Collect ₹X" for COD, "Mark as Delivered" otherwise) |
| 📡 | **10 km pickup radius** — a rider is only offered, and can only claim, orders whose restaurant is within 10 km of the rider's last known location |
| 👉 | **Swipe-to-confirm** — every one-way action (accept, reached pickup/drop, delivered) is a drag slider, so a stray tap can't trigger it |
| 🗺️ | **Map tab** (`/rider/map`) — the rider's live GPS position, the active order's route and pickup/drop pins, a recenter button and a status card |
| 🧭 | **"Navigate" opens Google Maps** — a deep link (`google.com/maps/dir/?api=1&destination=…&travelmode=driving`) for turn-by-turn directions; the in-app map stays as an overview |
| 📝 | **Readable addresses next to Navigate** — the restaurant's and customer's text address (with house no. and landmark) is shown on every step |
| 🛰️ | **Real GPS tracking** — `navigator.geolocation.watchPosition`, sent to the server every 15 s (plus an immediate first fix) and broadcast over Socket.IO to the customer's tracking screen |
| 🧭 | **Direction-aware marker** — the bike icon rotates to face the direction of travel and glides between fixes (`requestAnimationFrame` tween) |
| 🔒 | **Proximity-gated delivery** — "Delivered" unlocks only within ~200 m of the drop point. For COD, one swipe both completes the delivery and settles the payment |
| 🖼️ | **Profile picture, phone & vehicle number** — shown to the customer on the tracking screen, with one-tap calling both ways throughout the delivery |
| 💰⭐ | **Earnings & rating** — Today / Yesterday / Past 30 days tiles (deliveries + earnings, where "Past 30 days" includes today and yesterday), lifetime totals, and the rider's average rating from customers |
| 🚫 | **Distance-based delivery pricing** — ₹20 (0–3 km) / ₹30 (3–7 km) / ₹40 (7–15 km), then ₹50 + ₹12 per extra km from 15 km out to the 30 km limit; an address beyond 30 km is rejected before a rider ever sees it |

### 🛠️ Under the hood

- **Role-based route guards** on the frontend for all three roles — a customer, partner or rider can never render another role's page. Each role has its own app shell (top bar / bottom nav).
- **`InternalOnly` navigation guard** — register/login screens only render when reached by clicking through the app; typing the URL directly bounces you to the landing page.
- **Email-OTP auth only** — `POST /api/auth/otp/request` emails a 4-digit code (bcrypt-hashed, valid 5 minutes, max 5 attempts); register and login both require it. Auth pages have no role switch — each role has its own login/register pair.
- **HTTP-only JWT cookies, one per role** (`token_user`, `token_foodPartner`, `token_rider`), checked against MongoDB on every protected request. A browser can be logged in as all three roles at once without one login silently logging the others out; logging out of one role leaves the others alone. Sessions from the older single `token` cookie keep working. `GET /api/auth/me?role=…` returns that role's session.
- **Live updates over Socket.IO** — each socket tells the server its role in the handshake and joins that account's personal room (`user_<id>`, `partner_<id>`, `rider_<id>`). Every order change goes through one helper, `services/orderEvents.js` → `publishOrder()`, which notifies the order room, the customer, the restaurant, the rider (or the riders lobby). Only an order's own customer, rider or restaurant may join its room (payloads carry phone numbers and addresses). Rooms are re-joined after a reconnect, screens re-fetch when the tab comes back into view, and a short polling fallback stays on.
- **Background jobs** started with the server: `orderAutoCancel` (every 30 s — cancels and refunds unanswered orders), `openingNotifier` (every minute — sends "now open" notifications when a restaurant's opening time arrives) and `storyCleanup` (every 10 minutes — deletes expired stories and their media).
- **Atomic, race-safe delivery claiming** — `acceptDelivery` is a single `findOneAndUpdate` guarded by `rider: null`, so two riders can never both win the same order.
- **Cart contents are re-validated server-side** — `resolveCartItems()` re-checks that every item belongs to the same restaurant before quoting or creating an order.
- **iOS Safari-safe auth cookies** — `backend/src/utils/authCookie.js` sets *and clears* the cookie with matching `SameSite=None; Secure` attributes in production.
- **GPS/Google-Maps-link only, no free-text geocoding** — every location comes from GPS or a pasted Google Maps link (`POST /api/geo/parse-maps-link`, which follows short-link redirects), confirmed on a draggable-pin map. Order creation never geocodes; it reads the stored, confirmed coordinates on both ends. The display address is free text, never geocoded.
- **Server is the only source of truth for money** — every rupee is computed in `pricing.service.js` at order time; the client only *previews* a bill via `/api/orders/quote`.
- **`validateModifiedOnly` Mongoose pattern** on partial updates, so a legacy document missing a newer field never blocks an unrelated edit. New fields (cuisines, prep time, story music, story views/likes, song lyrics + sticker, review texts, …) are optional with defaults — no migration needed.
- **Every endpoint is try/catch-wrapped**, returning a JSON error message instead of Express's default HTML error page.

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 7, React Router 7, Axios, `lucide-react` icons, `react-leaflet` 5, `socket.io-client` |
| **Styling** | Plain CSS with CSS variables (design tokens in `styles/theme.css`), one stylesheet per feature, `data-theme` light/dark |
| **Backend** | Node.js, Express 5, Socket.IO 4 |
| **Database** | MongoDB, Mongoose 8 |
| **Real-time** | Socket.IO — role-cookie-authenticated connections; personal rooms per account (`user_` / `partner_` / `rider_<id>`), per-order rooms (`order_<id>`), `riders_lobby` and `customers` |
| **Maps & routing** | Leaflet + OpenStreetMap tiles, Esri World Imagery satellite (client); OSRM routing + Nominatim (legacy fallback only) (server, free/public); Google Maps deep links for rider navigation (no API key) |
| **Auth** | JWT in one `httpOnly` cookie per role, email OTP hashed with `bcryptjs` |
| **File uploads** | Multer (in-memory) → ImageKit (video/image CDN) |
| **Email** | Brevo transactional email API (HTTPS, not SMTP) |
| **Music** | JioSaavn-compatible API (search + audio) and LRCLIB (synced lyrics, free, no key) |
| **PWA** | Web app manifest + a minimal pass-through service worker (no caching) |
| **Linting** | ESLint 9 (flat config) |

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph UserClient["🧑‍🍳 Customer SPA"]
        Home["Home<br/>(stories · search · filters · popular kitchens)"]
        Reels["Reels · Saved · Restaurant page"]
        Checkout["Cart + checkout<br/>(address / payment sheets)"]
        Tracking["Live order tracking<br/>(map · countdown · rating)"]
    end

    subgraph PartnerClient["🍽️ Partner SPA"]
        PDash["Dashboard<br/>(orders · menu · hours · stories)"]
        PProfile["Kitchen profile<br/>(cuisines · prep time · packaging fee)"]
    end

    subgraph RiderClient["🛵 Rider SPA"]
        RFlow["Delivery flow<br/>(new order → reach → pick → drop)"]
        RMap["Map tab"]
        RProfile["Earnings + rating"]
    end

    subgraph API["⚙️ Express 5 REST API"]
        AuthC["Auth + OTP"]
        FoodC["Food / reels"]
        PartnerC["Food partner"]
        StoryC["Stories"]
        OrderC["Orders<br/>(quote · lifecycle · route)"]
        RiderC["Rider"]
        UserC["User<br/>(location · addresses)"]
        GeoC["Geo<br/>(reverse geocode · parse Maps link)"]
        ReviewC["Reviews & comments"]
        SongC["Songs<br/>(search · lyrics)"]
        NotifC["Notifications"]
    end

    subgraph Jobs["⏲️ Background jobs"]
        AutoCancel["orderAutoCancel (30 s)"]
        OpenNotify["openingNotifier (1 min)"]
        StoryClean["storyCleanup (10 min)"]
    end

    subgraph Realtime["📡 Socket.IO"]
        Rooms["order_&lt;id&gt; rooms<br/>riders_lobby room"]
    end

    subgraph Services["🧮 Backend services"]
        Pricing["pricing.service<br/>(GST · platform fee · delivery slabs)"]
        MapSvc["map.service<br/>(Maps-link parsing · route · radius)"]
        Mail["mail.service (Brevo)"]
        Storage["storage.service (ImageKit)"]
    end

    DB[("MongoDB<br/>via Mongoose")]
    ImageKit[["ImageKit<br/>video / image CDN"]]
    Brevo[["Brevo<br/>transactional email"]]
    Nominatim[["Nominatim<br/>geocoding"]]
    OSRM[["OSRM<br/>routing"]]
    Saavn[["JioSaavn API<br/>song search"]]
    Lrclib[["LRCLIB<br/>synced lyrics"]]

    UserClient <-- "Axios, JWT cookie" --> API
    PartnerClient <-- "Axios, JWT cookie" --> API
    RiderClient <-- "Axios, JWT cookie" --> API

    UserClient <-. "live rider location + order status" .-> Realtime
    RiderClient -. "rider:location, join_order" .-> Realtime
    PartnerClient <-. "order:changed, story:activity, partner:activity" .-> Realtime
    Realtime -. "order:updated, order:changed, order:delivered, order:new, notification:new, stories:changed" .-> API

    API --> DB
    Jobs --> DB
    AutoCancel -. "order:updated" .-> Realtime
    StoryClean --> Storage

    OrderC --> Pricing
    OrderC --> MapSvc
    PartnerC --> MapSvc
    StoryC --> MapSvc
    UserC --> MapSvc
    GeoC --> MapSvc

    FoodC -- "reel media" --> ImageKit
    StoryC -- "story media" --> ImageKit
    PartnerC -- "profile picture" --> ImageKit
    RiderC -- "profile picture" --> ImageKit
    Storage --> ImageKit
    AuthC -- "OTP · welcome email" --> Brevo
    OrderC -- "bill · out-for-delivery · delivered emails" --> Brevo
    MapSvc -- "reverse / legacy geocode" --> Nominatim
    MapSvc -- "route + distance" --> OSRM
    SongC -- "search a track" --> Saavn
    SongC -- "lyrics" --> Lrclib
```

---

## 🗂️ Data model

```mermaid
erDiagram
    USER ||--o{ ORDER : places
    USER ||--o{ REVIEW : writes
    USER ||--o{ COMMENT : writes
    USER ||--o{ LIKE : gives
    USER ||--o{ SAVE : bookmarks
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ NOTIFYREQUEST : requests
    USER ||--o{ SAVEDADDRESS : owns

    FOODPARTNER ||--o{ FOOD : owns
    FOODPARTNER ||--o{ STORY : posts
    FOODPARTNER ||--o{ NOTIFYREQUEST : "reopen alert for"

    RIDER ||--o{ ORDER : delivers

    FOOD ||--o{ ORDER : "ordered as"
    FOOD ||--o{ REVIEW : "reviewed in"
    FOOD ||--o{ COMMENT : "commented on"
    FOOD ||--o{ LIKE : "liked in"
    FOOD ||--o{ SAVE : "saved in"

    USER {
        string fullName
        string email
        string phone
        string profilePicture
        geopoint location
        string locationLabel "shown in the Delivering to pill"
    }
    SAVEDADDRESS {
        string label "Home / Girlfriend / Boyfriend / Friend / Relative / Other"
        string address "editable text"
        string houseNo "optional"
        string landmark "optional"
        number lat
        number lng
    }
    FOODPARTNER {
        string name
        string contactName
        string phone
        string restaurantType
        array cuisines "max 6"
        number prepTimeMinutes "default 20"
        boolean isOpen
        string openingTime
        string closingTime
        geopoint location
        number packagingCharge
    }
    STORY {
        string mediaUrl
        string mediaType "image / video"
        number duration "seconds, max 30"
        object song "optional clip + lyrics + sticker"
        date expiresAt "24 h after posting"
        array viewers
        array views "user + viewedAt (first view)"
        array likes
    }
    RIDER {
        string name
        string phone
        string vehicleNumber
        string profilePicture
        boolean isOnline
        geopoint currentLocation
    }
    FOOD {
        string name
        string category
        number price
        string mediaType "video / image"
        boolean isAvailable
        object song "optional clip"
    }
    ORDER {
        array items "food + quantity, always one restaurant"
        string address
        string status "pending..delivered / rejected / cancelled"
        string riderStatus "unassigned..delivered"
        string paymentStatus
        string paymentMethod
        number total
        number deliveryFee
        number distanceKm
        number etaMinMinutes
        number etaMaxMinutes
        object billBreakdown
        geopoint pickupLocation
        geopoint dropLocation
        number foodPartnerRating "1-5, optional"
        string foodPartnerReviewText "optional"
        number riderRating "1-5, optional"
        string riderReviewText "optional"
    }
    REVIEW {
        number rating
        string text
    }
    COMMENT {
        string text
        array likes
    }
    NOTIFICATION {
        string message
        boolean read
    }
    NOTIFYREQUEST {
        boolean fulfilled
    }
```

A song (on a reel or a story) is `{ id, title, artist, image, url, duration, startTime, clipDuration, lyrics, sticker }` — `clipDuration` is 5–30 seconds, `lyrics` are the synced lines covering the clip (`[{ time, text }]`, stored with the song so viewers never call the lyrics provider), and `sticker` is `{ style, x, y }` with `style` one of `lyrics-bold`, `lyrics-typewriter`, `lyrics-karaoke`, `lyrics-italic`, `sticker-compact`, `sticker-art`, `none` and `x`/`y` its position in % of the frame. Shared by both models via `backend/src/utils/song.js`.

---

## 🔁 Key flows

### Order lifecycle — order → restaurant → rider → delivered

Every step is pushed live to all three screens by `publishOrder()` (see [Live updates](#live-updates--every-screen-without-a-refresh)), so the map, status text, restaurant board and rider lists change without a refresh.

```mermaid
sequenceDiagram
    actor U as Customer
    participant FE as Customer app
    participant API as Express API
    participant P as Restaurant partner
    participant R as Rider

    U->>FE: Pick address + payment method, tap "Place Order"
    FE->>API: POST /api/orders (server computes the full bill + ETA)
    API-->>FE: order created (status: pending)
    FE->>API: PATCH /api/orders/:id/pay
    API-->>FE: payment recorded, autoCancelAt set
    API-->>P: order:changed → new order appears on the dashboard
    FE->>U: "Waiting for the restaurant..." + countdown

    alt Restaurant doesn't answer in time (default 10 min)
        API->>API: orderAutoCancel → status cancelled, prepaid → refunded
        API-->>U: order:updated (socket)
    else Restaurant accepts
        P->>API: PATCH /api/orders/:id/respond (accept)
        API->>API: status → preparing
        API-->>U: order:updated (Accepted / Cooking) + order-bill email
        API-->>R: "order:new" to each online rider within 10 km
    end

    R->>API: PATCH /api/orders/:id/accept-delivery
    API->>API: riderStatus → assigned (atomic claim)
    API-->>U: live map + rider contact card appear (socket)
    API-->>P: dashboard shows "Rider X heading here for pickup"

    R->>API: PATCH /api/orders/:id/pickup
    API->>API: riderStatus → picked_up
    API-->>U: in-app notification "picked up"

    R->>API: PATCH /api/orders/:id/start-delivery
    API->>API: status → out_for_delivery
    API-->>U: "out for delivery" email + live map update

    R->>API: PATCH /api/orders/:id/deliver (swipe, within ~200 m of drop)
    API->>API: status → delivered; COD → paymentStatus paid (same action)
    API-->>U: order:delivered → rating screen
    API-->>U: "delivered" email (itemised receipt)
    U->>API: PATCH /api/orders/:id/rate (stars + optional review texts)
```

### Restaurant stories

```mermaid
flowchart LR
    Post(["Partner: Add story"]) --> Media["Photo, or video ≤ 30 s<br/>(max 50 MB)"]
    Media --> Song{"Add a song?"}
    Song -->|"Yes"| Pick["Music editor: search JioSaavn,<br/>lyrics / sticker style, 5–30 s clip"]
    Song -->|"No"| Upload
    Pick --> Upload["POST /api/stories<br/>(media + duration + song)"]
    Upload --> Live["Visible for 24 h to customers<br/>within the service radius"]
    Live --> Ring["Home / restaurant page story ring<br/>(unseen first)"]
    Ring --> Viewer["Full-screen viewer<br/>song + lyrics loop · POST /:id/seen"]
    Viewer -->|"♥"| Like["POST /:id/like"]
    Viewer -. "story:activity (live)" .-> Counts["Restaurant: view / like counts<br/>+ viewer list"]
    Like -. "story:activity (live)" .-> Counts
    Live -->|"after 24 h"| Clean["storyCleanup removes<br/>the story + its media"]
```

### Live updates — every screen, without a refresh

```mermaid
flowchart LR
    Change(["Any order change<br/>pay · accept · reject · cooking · claim ·<br/>pickup · on the way · delivered · auto-cancel"]) --> Pub["publishOrder()<br/>services/orderEvents.js"]
    Pub -->|"order:updated (full order)"| Room["order_&lt;id&gt;<br/>customer tracking page"]
    Pub -->|"order:changed"| U["user_&lt;id&gt;<br/>Track tab · bell · profile"]
    Pub -->|"order:changed"| P["partner_&lt;id&gt;<br/>dashboard board"]
    Pub -->|"order:changed"| R["rider_&lt;id&gt; or riders_lobby<br/>active trip · available list"]
    Story(["Story viewed / liked"]) -->|"story:activity"| P
    NewStory(["Story posted / deleted"]) -->|"stories:changed"| C["customers<br/>story rings"]
    Note(["Notification saved"]) -->|"notification:new"| U
    Feedback(["Comment · review · rating"]) -->|"partner:activity"| P
```

Each tab connects once its role shell knows who is logged in, sending its role in the handshake (`socket.auth.role`); the server picks that role's cookie and joins the personal room. As a safety net the customer tracking page polls every 5 s (3 s while waiting for the restaurant), the restaurant board every 8 s and the rider dashboard every 6 s, and every screen re-fetches when its tab becomes visible or the socket reconnects. In development the browser console logs `[live] connected — screens update instantly` (or why it can't connect).

### Location capture — GPS or a Google Maps link, confirmed on a map

Every location — a restaurant's address, a customer's saved address, or the Home-feed location — is captured the same way, with no free-text address ever geocoded. The Home-feed picker (`LocationPrompt`, opened from the "Delivering to …" pill) reuses this flow: pick a saved address instantly, or confirm a new pin and optionally save it under a label.

```mermaid
flowchart TD
    Start(["Set a location"]) --> Method{"GPS or Maps link?"}
    Method -->|"Use my current location"| GPS["navigator.geolocation<br/>→ {lat, lng}"]
    Method -->|"Paste Google Maps link"| Link["POST /api/geo/parse-maps-link<br/>follows short-link redirects,<br/>extracts {lat, lng} + placeAddress"]
    GPS --> Pin["PinConfirmMap<br/>(Map/Satellite toggle, draggable pin)"]
    Link --> Pin
    Link -.->|"placeAddress, for a named place"| AddrField["Editable address text<br/>+ house no. + landmark"]
    Pin -->|"drag to the exact spot"| Confirmed["Confirmed {lat, lng} + address text saved as-is"]
    AddrField --> Confirmed
```

### Cart — multiple dishes, one restaurant

```mermaid
flowchart TD
    Tap(["Tap 'Order' on a dish"]) --> Check{"Cart already has items<br/>from a different restaurant?"}
    Check -->|"No — empty or same restaurant"| Add["Add to cart<br/>(merge quantity if already present)"]
    Check -->|"Yes"| Warn["Warn: 'this will replace<br/>your current cart'"]
    Warn -->|"Confirm"| Replace["Clear cart, start fresh"] --> Add
    Warn -->|"Cancel"| Stay["Keep the current cart"]
    Add --> Cart["/cart — items, quantity steppers,<br/>running bill + ETA"]
    Cart --> Checkout["Address + payment sheets →<br/>POST /api/orders/quote, then POST /api/orders"]
```

### Delivery pricing — from confirmed pins to an accepted or rejected order

```mermaid
flowchart TD
    Pickup["FoodPartner.location"] --> Route["OSRM route → distance in km"]
    Drop["Selected address {lat, lng}"] --> Route
    Route --> Slab{"Distance vs.<br/>15 km / 30 km bands"}
    Slab -->|"0–3 km"| Fee20["₹20"]
    Slab -->|"3–7 km"| Fee30["₹30"]
    Slab -->|"7–15 km"| Fee40["₹40"]
    Slab -->|"15–30 km (premium)"| FeePremium["₹50 + ₹12 × extra km<br/>beyond 15 km, rounded up"]
    Slab -->|"beyond 30 km"| Reject["409 — outside delivery range"]
    Slab -->|"OSRM itself failed"| Default["Standard delivery fee —<br/>never block the order"]
    Fee20 & Fee30 & Fee40 & FeePremium & Default --> Bill["itemsTotal + restaurantGST<br/>+ packagingCharge + deliveryFee<br/>+ platformFee + serviceGST"]
    Bill --> PlaceOrder["POST /api/orders<br/>(recomputed server-side, never trusts the client)"]
```

### Email-OTP auth (all three roles)

```mermaid
flowchart LR
    Start(["Register / Login<br/>(customer · partner · rider)"]) --> Req["POST /api/auth/otp/request<br/>{ email, role, purpose }"]
    Req --> Mail["4-digit code emailed via Brevo<br/>(valid 5 min, max 5 attempts)"]
    Mail --> Enter["User enters the code"]
    Enter --> Submit["register / login request with otp"]
    Submit --> Check["bcrypt compare against the otp collection"]
    Check --> Sign["Sign JWT, set httpOnly cookie"]
    Sign --> Land["/home · /dashboard · /rider/dashboard"]
```

---

## 🧾 Bill breakdown

Every order's `total` is the sum of six separately stored fields, computed server-side at order creation (`pricing.service.js`) — never trusted from the client. With Cash on Delivery, one more adjustment is applied when the payment method is confirmed:

| Component | How it's calculated | Who it belongs to |
|---|---|---|
| **Item total** | `price × quantity` | The restaurant |
| **Restaurant GST** | 5% of item total | Passed through to tax |
| **Packaging charge** | Flat, set by the restaurant (default ₹0) | The restaurant |
| **Delivery fee** | ₹20 (0–3 km) / ₹30 (3–7 km) / ₹40 (7–15 km); 15–30 km: ₹50 + ₹12 per extra km (rounded up) | The rider (their whole earning per delivery) |
| **Platform fee** | Flat ₹6 per order | ZomaFeeds |
| **GST on fees** | 18% of (delivery fee + platform fee) | Passed through to tax |
| **Round off** *(COD only)* | Grand total rounded to the nearest rupee | Absorbed by the platform |

A restaurant's dashboard revenue is its item-total share; a rider's earnings are the sum of the delivery fees of completed orders. Every rate — GST, platform fee, the 15/30 km bands, the premium fee and the **10 km rider pickup radius** — lives in `backend/src/config/pricingConfig.js`.

---

## 📁 Project structure

```text
ZomaFeeds/
├── backend/
│   ├── server.js                  # loads .env, connects DB, starts HTTP + Socket.IO and the background jobs
│   └── src/
│       ├── app.js                 # express app, middleware, route mounting
│       ├── socket.js              # Socket.IO — role-cookie auth, personal + order rooms, guarded join_order
│       ├── db/db.js               # mongoose connection
│       ├── config/
│       │   ├── pricingConfig.js   # GST, platform fee, 15/30 km bands, premium fee, rider pickup radius
│       │   └── cuisines.js        # cuisine options (mirrors frontend/src/config/cuisines.js)
│       ├── controllers/           # auth, food, food-partner, story, order, rider, user, geo, review, comment, song, notification
│       ├── models/                # user, foodpartner, rider, food, story, order, review, comment, likes, save, notification, notifyRequest, otp
│       ├── routes/                # express routers
│       ├── middlewares/           # authUser / authFoodPartner / authRider / authAny
│       ├── services/
│       │   ├── storage, mail, otp, map, pricing
│       │   ├── orderAutoCancel.js # cancels + refunds unanswered orders
│       │   ├── openingNotifier.js # "now open" notifications on schedule
│       │   ├── storyCleanup.js    # deletes expired stories + media
│       │   ├── orderEvents.js     # publishOrder(): one live push to customer, restaurant, rider
│       │   └── liveEvents.js      # story / comment / review live pushes
│       └── utils/
│           ├── authCookie.js      # one cookie per role: set / read / clear with matching attributes
│           ├── openingHours.js    # open-now check in the restaurant's timezone
│           ├── eta.js             # prep time + travel → ETA range
│           ├── song.js            # shared song schema/parsing (clip, lyrics, sticker) for reels and stories
│           └── emailValidation.js
│
└── frontend/                      # see frontend/README.md for details
    ├── public/                    # logos (light/dark), favicon.ico + PWA icons + manifest, service worker, landing images
    └── src/
        ├── App.jsx                # theme, session, routes, site notice
        ├── routes/AppRoutes.jsx   # all routes for all three roles + shells and guards
        ├── pages/
        │   ├── auth/              # LandingPage, User/FoodPartner/Rider Login & Register
        │   ├── general/           # Home, Reels, Saved, RestaurantPage, CartPage, OrderPage, PaymentPage (tracking), UserProfile
        │   ├── food-partner/      # Dashboard, CreateFood, ManageFood, Profile
        │   └── rider/             # RiderDashboard, RiderMap, RiderProfile
        ├── components/
        │   ├── stories/           # StoryRings, StoryViewer (lyrics, like, activity sheet), StoryViewersList
        │   ├── song/              # SongStudio (full-screen music editor), SongOverlay (lyrics / sticker on media)
        │   ├── partner/           # StoriesManager, CategoryChips
        │   ├── rider/             # NewOrderCard, RiderReachScreen, RiderOrderScreen, SwipeToConfirm, useRiderLocation
        │   └── …                  # BottomNav (customer shell), AuthShell, ReelFeed, ReelComments, SongPicker, CheckoutSheet,
        │                          # AddressLocation, AddressDetailsForm, PinConfirmMap, RiderTrackingMap, SiteNotice, BrandMark, …
        ├── hooks/                 # useSmoothMarker, useCurrentLocation
        ├── config/                # api, socket, live (socket hooks), cart, notifications, cuisines, address/pricing/geo helpers, map icons
        └── styles/                # theme.css tokens + one CSS file per feature
```

---

## 🚀 Getting started

### Prerequisites

- **Node.js** 18+ and npm
- A **MongoDB** instance (local or Atlas)
- An **ImageKit** account (video/image storage)
- A **Brevo** account with a verified sender email and an API key (needed for OTP login emails)
- A reachable **JioSaavn API** instance for song search
- No API key needed for maps — OSRM, OpenStreetMap/Esri tiles and Google Maps deep links are free/public

### Clone

```bash
git clone https://github.com/titoo9201/ZomaFeeds.git
cd ZomaFeeds
```

### Backend

```bash
cd backend
npm install
cp .env.example .env   # then fill it in — see Environment variables
npm run dev            # nodemon server.js — http://localhost:3000
```

### Frontend

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173 (talks to http://localhost:3000 by default)
```

### Lint & production build (frontend)

```bash
npm run lint           # ESLint
npm run build          # outputs to frontend/dist
npm run preview        # preview the production build locally
```

> **Login needs email.** Login and signup are OTP-only, so Brevo must be configured. Without `MAIL_USER` / `BREVO_API_KEY` the code email is silently skipped (only a console warning), and if Brevo rejects the request (e.g. an IP restriction, 401) the OTP request fails with a 502 — either way no one can log in.

---

## 🔐 Environment variables

### Backend — `backend/.env`

Git-ignored; **never commit it.** `backend/.env.example` lists every variable — the required ones first, then the optional ones commented out with their defaults.

| Variable | Required | Purpose |
|---|---|---|
| `FRONTEND_URL` | ✅ | Origin allowed by CORS and by the Socket.IO server |
| `JWT_SECRET` | ✅ | Secret used to sign/verify auth cookies (and Socket.IO handshakes) |
| `MONGODB_URL` | ✅ | MongoDB connection string |
| `IMAGEKIT_PUBLIC_KEY` | ✅ | ImageKit public key |
| `IMAGEKIT_PRIVATE_KEY` | ✅ | ImageKit private key |
| `IMAGEKIT_URL_ENDPOINT` | ✅ | ImageKit delivery URL endpoint |
| `SAAVN_API_BASE_URL` | ✅ | Base URL of a JioSaavn-compatible search API |
| `MAIL_USER` | ✅ | Sender email address — must be verified as a Sender in Brevo |
| `BREVO_API_KEY` | ✅ | Brevo transactional email API key |
| `PORT` | — | HTTP port (default `3000`) |
| `NODE_ENV` | — | `development` on your machine, `production` on the live server — `production` switches the auth cookie to `SameSite=None; Secure` (empty behaves like `development`) |
| `ORDER_AUTO_CANCEL_MINUTES` | — | Minutes a restaurant has to accept/reject an order before it's auto-cancelled (default `10`) |
| `RESTAURANT_TIMEZONE` | — | Timezone used for opening hours (default `Asia/Kolkata`) |
| `LRCLIB_API_BASE_URL` | — | Synced-lyrics provider (default `https://lrclib.net/api`, free, no key) |

> If `MAIL_USER` / `BREVO_API_KEY` are unset, every email — including OTP codes — is skipped with a console warning instead of crashing, so the app runs but no one can receive a login code.

### Frontend — `frontend/.env` (optional)

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Backend URL for API calls and Socket.IO (default `http://localhost:3000`) |

---

## 🚢 Deployment notes

Lessons from deploying to Render — worth knowing wherever this is hosted:

- **SPA routing needs a rewrite rule.** `frontend/public/_redirects` (`/* /index.html 200`) covers Netlify-style hosts; on Render, also add Source `/*` → Destination `/index.html` → Action `Rewrite` under **Redirects/Rewrites**.
- **`.env` never reaches the host.** Add every variable by hand in the host's dashboard (including `VITE_API_BASE_URL` for the frontend build).
- **Free-tier services sleep.** Point an uptime monitor at `GET /` for the backend and the JioSaavn API instance every 5 minutes. The background jobs (auto-cancel, opening notifications, story cleanup) only run while the backend is awake.
- **Brevo IP restrictions.** If Brevo's "authorised IPs" is on, requests from a host with changing IPs are rejected (401) and OTP emails stop — allow the host's IPs or turn the restriction off for API keys.
- **A restaurant needs a confirmed map pin** (GPS or Maps link) before it can take orders.
- **Prefer an HTTPS email API over SMTP** — most free hosts block outbound SMTP ports.
- **`backend/package.json` has an explicit `"start"` script** (`node server.js`) for hosts that run `npm start`.
- **Cross-domain auth cookies need `SameSite=None; Secure`, both when set and when cleared** — see `backend/src/utils/authCookie.js`.
- **Deploy backend and frontend together.** Cookies are per role (`token_user` / `token_foodPartner` / `token_rider`) and the frontend sends its role to `/api/auth/me` and the socket handshake; old single-`token` sessions still work until they expire.
- **Live updates need WebSockets (or long-polling) to reach the backend.** Socket.IO falls back to long-polling on its own; the screens also poll every few seconds, so nothing breaks if a proxy blocks WebSockets — updates are just slower.

---

## 📡 API reference

All protected routes read a JWT from that role's `httpOnly` cookie set at login (`token_user`, `token_foodPartner`, `token_rider`; an older single `token` cookie is still accepted for its role). Routes any role may call accept whichever role cookies the browser has.

<details>
<summary><strong>Auth — <code>/api/auth</code></strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/me?role=` | — | Session for that role (`user`/`foodPartner`/`rider`) — role + account (incl. `locationLabel`); 401 when not logged in as that role. Without `role`, the first role found |
| POST | `/otp/request` | — | Email a 4-digit OTP — `{ email, role: user\|foodPartner\|rider, purpose: register\|login }` |
| POST | `/user/register` | — | Register a customer — `fullName`, `email`, `otp` (+ optional `profilePicture`) |
| POST | `/user/login` | — | Log in a customer — `email`, `otp` |
| GET | `/user/logout` | — | Log out the customer only (clears `token_user`) |
| GET | `/user/profile` | user | The logged-in customer's profile |
| PATCH | `/user/profile` | user | Update name / email / phone / picture (old picture deleted from ImageKit) |
| POST | `/food-partner/register` | — | Register a restaurant — `otp`, details, confirmed `{lat, lng}`, optional `cuisines` and `prepTimeMinutes` |
| POST | `/food-partner/login` | — | Log in a restaurant — `email`, `otp` |
| GET | `/food-partner/logout` | — | Log out the restaurant only (clears `token_foodPartner`) |

</details>

<details>
<summary><strong>Food / reels — <code>/api/food</code></strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/` | foodPartner | Upload a reel (video **or photo**, optional `song` JSON with clip, lyrics and sticker) |
| GET | `/` | user | Reels within 30 km with liked/saved/rating, restaurant distance and ETA; empty + `hasUserLocation: true` means nothing is within 30 km |
| POST | `/like` | user | Toggle like |
| POST | `/save` | user | Toggle save |
| GET | `/save` | user | Saved reels (with distance/ETA) |
| PATCH | `/:id` | foodPartner | Edit name/description/price/category/availability/song (`removeSong` to detach) |
| DELETE | `/:id` | foodPartner | Delete an owned item and its media |

</details>

<details>
<summary><strong>Food partners — <code>/api/food-partner</code></strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/` | user | Partners within 30 km, with distance, ETA, cuisines, rating |
| GET | `/me` | foodPartner | Own profile + menu + stats |
| PATCH | `/me` | foodPartner | Update profile (location, packaging charge, `cuisines`, `prepTimeMinutes`, picture) — multipart |
| PATCH | `/me/hours` | foodPartner | Toggle open/closed and/or update opening hours |
| POST | `/:id/notify-me` | user | Notify me when this restaurant opens |
| GET | `/:id` | user | Public restaurant page data + menu |

</details>

<details>
<summary><strong>Stories — <code>/api/stories</code></strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/` | user | Active stories from restaurants in your service radius, grouped by restaurant, unseen groups first — `{ groups: [{ foodPartner, stories: [{ _id, mediaUrl, mediaType, duration, song, createdAt, seen, liked }], allSeen }] }` |
| POST | `/:id/seen` | user | Mark a story as seen (the first view records who and when) |
| POST | `/:id/like` | user | Toggle a like → `{ liked, likeCount }` |
| GET | `/me` | foodPartner | Your active stories with `viewCount`, `likeCount` and `expiresAt` |
| GET | `/:id/viewers` | foodPartner | Who viewed your story, newest first — `{ viewers: [{ fullName, profilePicture, viewedAt, liked }], viewCount, likeCount }` |
| POST | `/` | foodPartner | Post a story — multipart `media` (photo or video ≤ 30 s) + `duration` + optional `song` JSON |
| DELETE | `/:id` | foodPartner | Delete a story and its media |

</details>

<details>
<summary><strong>Orders — <code>/api/orders</code></strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/quote` | user | Preview the bill + ETA for `items: [{food, quantity}]` (one restaurant) and a confirmed `{lat, lng}`; `paymentMethod: 'cod'` previews the rounded total |
| POST | `/` | user | Place an order — items re-validated, bill and ETA computed server-side |
| GET | `/my` | user | Order history |
| GET | `/partner/incoming?days=` | foodPartner | Orders bucketed Today/Yesterday/Past + stats, with customer (incl. email) and rider contact info |
| GET | `/rider/available` | rider | Unclaimed orders whose restaurant is within 10 km of the rider — also returns `radiusKm`, `hasRiderLocation` |
| GET | `/rider/active` | rider | The rider's in-progress delivery |
| GET | `/:id` | user | One order (with `autoCancelAt` while pending, rider rating) |
| GET | `/:id/route` | user or rider | `{ route, deliveryRoute, leg }` — `route`: rider → next stop (restaurant before pickup, customer after) with live duration for the ETA (null until the rider has a location); `deliveryRoute`: the whole restaurant → customer road (fetched once per order) |
| PATCH | `/:id/pay` | user | Dummy payment (UPI/Card/COD) |
| PATCH | `/:id/rate` | user | Rate restaurant and/or rider (1–5) with optional `foodPartnerReviewText` / `riderReviewText` |
| PATCH | `/:id/respond` | foodPartner | Accept or reject (with reason) a pending order |
| PATCH | `/:id/advance` | foodPartner | Advance status one step (blocked once a rider has claimed it) |
| PATCH | `/:id/accept-delivery` | rider | Atomically claim an order (within the 10 km radius) |
| PATCH | `/:id/pickup` | rider | Mark picked up |
| PATCH | `/:id/start-delivery` | rider | Mark out for delivery |
| PATCH | `/:id/deliver` | rider | Mark delivered (within ~200 m of the drop; settles COD) |

</details>

<details>
<summary><strong>Riders — <code>/api/rider</code></strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/register` | — | Register a rider — `otp`, details, optional profile picture |
| POST | `/login` | — | Log in a rider — `email`, `otp` |
| GET | `/logout` | — | Log out the rider only (clears `token_rider`) |
| GET | `/me` | rider | Profile + Today/Yesterday/Past 30 days earnings, lifetime totals, `averageRating`, `ratingCount` |
| PATCH | `/me` | rider | Update name/phone/vehicle number/picture |
| PATCH | `/status` | rider | Go online/offline |
| PATCH | `/location` | rider | Push a GPS fix (relayed live to the active order's room) |

</details>

<details>
<summary><strong>User location & addresses — <code>/api/user</code></strong> · <strong>Geo — <code>/api/geo</code></strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| PATCH | `/api/user/location` | user | Set the Home-feed location (saved address or confirmed pin) and its `label` for the "Delivering to" pill |
| GET | `/api/user/addresses` | user | Saved addresses |
| POST | `/api/user/addresses` | user | Save an address — confirmed `{lat, lng}`, `label`, `address`, optional `houseNo`, `landmark` |
| PATCH | `/api/user/addresses/:id` | user | Update a saved address |
| DELETE | `/api/user/addresses/:id` | user | Remove a saved address |
| GET | `/api/geo/reverse` | — | Reverse-geocode `lat`/`lng` for display |
| POST | `/api/geo/parse-maps-link` | — | Extract `{lat, lng}` (+ `placeAddress`) from a Google Maps link, following short links; India only |

</details>

<details>
<summary><strong>Reviews & comments</strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/reviews` | user | 1–5 star dish review (only after the order is delivered) |
| GET | `/api/reviews/:foodId` | any | Reviews + average rating |
| POST | `/api/comments` | user | Add a comment |
| GET | `/api/comments/:foodId` | any | List comments (with `createdAt`, `likeCount`, `liked`) |
| PATCH | `/api/comments/:id` | user | Edit your own comment |
| POST | `/api/comments/:id/like` | user | Toggle a like → `{ liked, likeCount }` |
| DELETE | `/api/comments/:id` | user | Delete your own comment |

</details>

<details>
<summary><strong>Notifications & songs</strong></summary>

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/notifications/my` | user | In-app notifications |
| GET | `/api/notifications/unread-count` | user | `{ count }` for the bell badge |
| PATCH | `/api/notifications/read-all` | user | Mark all as read |
| PATCH | `/api/notifications/:id/read` | user | Mark one as read |
| GET | `/api/songs/search?query=` | foodPartner | Search tracks for a reel or story |
| GET | `/api/songs/lyrics?title=&artist=&duration=` | foodPartner | Synced lyrics from LRCLIB → `{ lines: [{ time, text }] }` (empty when the song has none — lyrics are optional) |

</details>

<details>
<summary><strong>Socket.IO events</strong></summary>

| Event | Direction | Description |
|---|---|---|
| *(handshake)* | client → server | `auth: { role }` — the tab's role; the server reads that role's cookie and joins `user_` / `partner_` / `rider_<id>` (customers also join `customers`) |
| `join_order` / `leave_order` | client → server | Follow an order live — allowed only for its customer, rider or restaurant |
| `rider:location` | rider → server → order room | The rider's live GPS fix (accepted from riders only) |
| `order:updated` | server → order room | Full order on every status/payment change (incl. auto-cancel) |
| `order:changed` | server → customer / restaurant / rider (or `riders_lobby`) | `{ orderId, status, riderStatus, paymentStatus }` — screens re-fetch what they show |
| `order:delivered` | server → order room | Fired once when delivered — switches the customer to the rating screen |
| `order:new` | server → each online rider within 10 km of the restaurant | A freshly accepted order is ready for pickup |
| `order:assigned` | server → `riders_lobby` / rider | An order was just claimed |
| `notification:new` | server → customer | A notification was saved — bell badge and profile list refresh |
| `stories:changed` | server → `customers` | A restaurant posted or deleted a story — story rings refresh |
| `story:activity` | server → restaurant | `{ storyId, viewCount, likeCount }` — counts and the open viewer list update |
| `partner:activity` | server → restaurant | New comment, review or rating on its dishes — dashboard panel refreshes |

</details>

---

## 🎨 Design system

The UI follows a Google Stitch design for every screen (mobile + desktop, light + dark).

| Token | Light | Dark |
|---|---|---|
| Background | `#FFFFFF` | `#000000` |
| Surface / soft surface | `#FFFFFF` / `#F5F5F6` | `#121214` / `#1E1E22` |
| Text | `#0F0F10` | `#FAFAFA` |
| Primary (brand red) | `#D7141A` | `#D7141A` (red *text* becomes `#FAFAFA` in dark) |
| Success / warning | `#1A7F37` / `#B45309` | same |

- **Fonts** — Bricolage Grotesque for display headings, Inter for everything else.
- **Radii** — 12 / 20 / 28 px and full pills. **Breakpoint** — 960 px switches mobile layouts (bottom nav) to desktop layouts (top bar, multi-column grids).
- **Story rings** use the brand gradient (also the music editor's waveform window); reels use a frosted-glass overlay on both mobile and desktop. The music editor is always dark, like a camera screen.
- **Icons** — a red play-button with a food cloche: `favicon.ico` (16/32/48), `favicon-16/32.png`, `apple-touch-icon.png` (180), PWA `icon-192/512.png` (rounded) and `icon-192/512-maskable.png` (full-bleed, symbol inside the safe zone); links carry `?v=2` to bust old cached icons.
- **Theme** — set with `data-theme` on `<html>`, toggled from every shell and remembered; logos swap between `logo-light.png` and `logo-dark.png`.
- Tokens live in `frontend/src/styles/theme.css`; every feature has its own stylesheet with its own class prefix.

---

## 🗺️ Roadmap

- [ ] Real payment gateway integration (Razorpay/Stripe) behind the existing dummy-payment UI
- [ ] Push notifications (web push) alongside in-app notifications
- [ ] Admin/moderation panel for reported reels, stories and reviews
- [ ] Self-serve order history beyond 6 months (currently up to 1 year on request by email)
- [ ] Peak-hour surge multiplier on delivery pricing
- [ ] A real "decline" record for riders (denying an order currently just hides it for that session)
- [ ] A dedicated locality/area field for restaurants (the area on feed cards is currently derived from the free-text address)

---

## 🤝 Contributing

1. Fork the repo and create a feature branch: `git checkout -b feature/my-feature`
2. Run `npm run lint` and `npm run build` in `frontend/` before pushing
3. Commit with a clear message, push, and open a Pull Request describing what changed and why

---

## 📄 License

No open-source license has been published for this project yet — all rights reserved by the author.

---

## 📬 Contact

<div align="center">

**Built by Titoo Singh**

[![Gmail](https://img.shields.io/badge/Email-titoos67%40gmail.com-EA4335?logo=gmail&logoColor=white)](mailto:titoos67@gmail.com)
[![GitHub](https://img.shields.io/badge/GitHub-titoo9201-181717?logo=github&logoColor=white)](https://github.com/titoo9201)
[![Instagram](https://img.shields.io/badge/Instagram-titoo__9201-E4405F?logo=instagram&logoColor=white)](https://www.instagram.com/titoo_9201/)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-titoo--singh--dev-0A66C2?logo=linkedin&logoColor=white)](https://www.linkedin.com/in/titoo-singh-dev/)

**ZomaFeeds team:** [zomafeeds@gmail.com](mailto:zomafeeds@gmail.com)

</div>
