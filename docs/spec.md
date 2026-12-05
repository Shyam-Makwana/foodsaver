# FoodSaver rebuild: product + UX spec

Status: draft v1, 2026-12-05. Source of truth for the rebuild. No code here.

## 1. Positioning and name

**One line:** FoodSaver moves leftover cooked food from weddings, events, restaurants and homes to NGOs and people nearby, before it expires.

**Name:** keep "FoodSaver" for continuity with the original project and resume. One risk: FoodSaver is a registered vacuum-sealer brand. Fine for a portfolio demo; if this ever launches publicly, rename (candidate: "Annsetu", Hindi for "food bridge").

## 2. Roles and journeys

**Roles.** One account type with a profile `org_type` (individual, NGO, restaurant, caterer, hostel/canteen, other). Anyone can post and request; the UI leans donor or receiver based on `org_type`. A visitor (not logged in) can browse everything except exact addresses and phone numbers.

**Visitor (recruiter, first-timer)**
1. Lands on `/`: live impact counters, a preview of real live listings, three steps, two CTAs.
2. Opens Browse, sees pins and cards with expiry fuses, opens a listing.
3. Taps "Request pickup" and gets a sheet: sign up, log in, or "Try the demo" (one tap, no form).

**Donor**
1. Post food wizard (4 steps, under a minute): photo, what and how much, timing and safety, pickup place.
2. Gets in-app notification (plus email if Brevo is set) when someone requests.
3. Reviews requests on the listing, accepts one (others are auto-declined with a polite reason) or rejects with a reason.
4. After handover, taps "Confirm pickup". Meals count toward their stats and the city total.
5. Can edit while no request is accepted, or remove the listing at any time.

**Receiver (NGO or individual)**
1. Browse "Near me" (geolocation, distance sort) or by city; filter veg/non veg, category, servings.
2. Requests with a pickup time and a short note; phone prefilled from profile.
3. Tracks status on a timeline. On accept, sees exact address, map pin, donor phone, "Get directions" (OSM link).
4. Can cancel before pickup with a reason.

**Old features kept (and fixed)**

| Old feature | Old problem | New behaviour |
|---|---|---|
| Signup/login with photo | 3 char password, 1h JWT in localStorage, gender required | 8+ char password, PBKDF2 hash, HttpOnly session cookie (30 days), gender dropped, avatar optional |
| Donate food (function name, food name, mobile, description, persons it feeds, hygiene 1 to 5, type, cooked/expiry time, address, map pin, photo) | Self rated hygiene number means little; meal type, not diet | Same fields, plus diet (veg / non veg) and a 3 item safety checklist replacing the 1 to 5 rating |
| Live unexpired food list + map | Exposed donor phone and address to anyone; Google Maps key | Public sees approximate pin (about 300 m); exact details only after accept; Leaflet + OSM |
| Request food with pickup time | Any request instantly locked the food; donor could not choose; double requests possible | Up to 5 pending requests per listing; donor accepts one |
| Reject with reason | Endpoint never responded; crashed after sending mail; deleted history | Proper state change, reason stored, timeline kept |
| Confirm picked up | Never responded; no ownership check | Donor only, idempotent |
| Delete food | Any logged in user could delete any listing | Donor only, soft delete |
| My donations / my received food + detail pages | Worked, but no status history | Status tabs and request timeline |
| Profile view/edit | OK | Kept, plus change password |
| Password reset by email | Link hardcoded to Heroku | Signed one-time token, 1h, link built from request origin |
| Top contributors | Crashed under 3 users; counted requests not pickups | Leaderboard by meals actually picked up, month and all time |
| Expiry countdown timer | Separate page | Expiry fuse on every card and detail page |
| Contact form | Did nothing | Stored in D1, forwarded by email if configured |

**New features**

| Feature | MVP / Later | Why |
|---|---|---|
| Demo login (donor and NGO), seeded realistic data in Ahmedabad and Mumbai, nightly re-seed with times relative to now | MVP | Recruiter can try the full loop in 30 seconds; map is never empty |
| Live expiry countdown ("fuse") | MVP | Urgency at a glance; the signature visual |
| Near me: geolocation, distance sort, radius 2/5/10/25 km | MVP | Core receiver need |
| Filters: diet, category, min servings | MVP | Cheap, high value |
| In-app notifications inbox + unread badge (poll every 60 s) | MVP | Works without email |
| Request status timeline | MVP | Trust and clarity |
| Auto-expire listings and stale requests (cron every 5 min + query time filter) | MVP | Correctness |
| Impact counters on landing (meals, kg, live listings) | MVP | First impression, cached 5 min |
| Share listing link (Web Share API, copy fallback, OG tags with photo) | MVP | Spreads listings on WhatsApp |
| Report a listing (unsafe, spoiled, spam, wrong location) | MVP | Food safety trust; 3 reports auto-hide |
| Dark mode (system, toggle) | MVP | Polish |
| PWA install + offline shell | Later | Nice, not core |
| Saved searches / alert when food posted near me | Later | Needs email volume |
| Receiver side "I collected it" confirmation, ratings | Later | Two sided trust |
| Hindi / Gujarati UI | Later | Reach |
| Admin moderation page | Later | Reports auto-hide covers MVP |

## 3. Pages

Mobile: bottom tab bar (Browse, Post, Activity, Inbox, Profile). Desktop: top bar with the same items.

| Route | Auth | Purpose and key content |
|---|---|---|
| `/` | public | Hero with live listing preview cards, impact counters, 3 steps, CTAs, latest 6 listings, "Try the demo" band, footer |
| `/browse` | public | Split view: map + list (mobile toggles Map / List, list default). Near me, city picker, filters, sort (closest, expiring soon, newest). Cards: photo, title, veg mark, servings, area, distance, fuse |
| `/food/:id` | public | Photo, title, veg mark, servings, category, event type, cooked at, fuse, description, safety checklist, approximate map, donor first name + org type + "member since". Share, Report. Request sheet. Donor sees requests list with Accept / Reject here |
| `/post` | auth | 4 step wizard with progress: 1 Photo (camera or gallery, client resize), 2 Food (title, event type, diet, category, servings, description), 3 Timing and safety (cooked at, good until, checklist), 4 Pickup (search address, drag pin, use my location, notes, phone). Review screen, then Publish |
| `/food/:id/edit` | donor | Same wizard prefilled; locked once a request is accepted |
| `/activity/donations` | auth | Tabs: Live, Reserved, Completed, Expired/removed. Card shows pending request count |
| `/activity/requests` | auth | Tabs: Active, Completed, Closed (rejected, cancelled, expired) |
| `/requests/:id` | donor or requester | Timeline, pickup time, the other party's contact (after accept), map + directions, actions for current state |
| `/inbox` | auth | Notifications grouped Today / Earlier, unread dot, mark all read, each links to its request or listing |
| `/profile` | auth | Avatar, name, org, city, phone, email, my impact (meals given, meals received), edit, change password, log out |
| `/leaderboard` | public | Top 10 donors (meals) and top 10 receivers (pickups), month / all time, city filter |
| `/how-it-works` | public | Steps for donors and receivers, food safety guidance, FAQ, about the original project, contact form |
| `/login`, `/signup` | public | Short forms, "Try the demo" buttons, return to the page that sent you |
| `/forgot`, `/reset/:token` | public | Email form; new password form. If email is not configured, say so plainly |
| `*` | public | 404: "This plate is empty." Links to Browse and Home |

## 4. Data and API

### 4.1 D1 tables
IDs are `TEXT` ULIDs. Times are `INTEGER` unix ms (UTC); UI shows IST. Booleans are `INTEGER` 0/1.

- **users**: id PK, email TEXT UNIQUE COLLATE NOCASE, password_hash TEXT, password_salt TEXT, name TEXT, phone TEXT (E.164, +91), org_type TEXT, org_name TEXT NULL, city TEXT, avatar_photo_id TEXT NULL, is_demo INTEGER, created_at, updated_at.
- **sessions**: id TEXT PK (SHA-256 of cookie token), user_id FK, expires_at, created_at. Index (user_id).
- **password_resets**: token_hash PK, user_id FK, expires_at, used_at NULL.
- **photos**: id PK, owner_id FK, kind TEXT (listing, avatar), mime TEXT ('image/webp'), width, height, size_bytes, bytes BLOB, created_at. Index (owner_id).
- **listings**: id PK, donor_id FK, title TEXT, event_type TEXT (wedding, party, restaurant, caterer, home, canteen, other), description TEXT, diet TEXT (veg, non_veg), category TEXT (meal, snacks, sweets, bakery, beverages, other), servings INTEGER, safety_checks INTEGER (bitmask), cooked_at, expires_at, status TEXT (available, reserved, picked_up, expired, removed), photo_id FK, address TEXT, area TEXT, city TEXT, state TEXT, pincode TEXT NULL, lat REAL, lng REAL, approx_lat REAL, approx_lng REAL, contact_phone TEXT, pickup_notes TEXT NULL, hidden INTEGER, is_demo INTEGER, created_at, updated_at, picked_up_at NULL.
  Indexes: (status, expires_at), (city, status, expires_at), (donor_id, created_at DESC), (lat, lng).
- **requests**: id PK, listing_id FK, receiver_id FK, status TEXT (requested, accepted, rejected, cancelled, picked_up, expired), pickup_at, note TEXT NULL, phone TEXT, reason TEXT NULL, cancelled_by TEXT NULL (donor, receiver, system), created_at, updated_at.
  Indexes: (listing_id, status), (receiver_id, created_at DESC), UNIQUE (listing_id, receiver_id) WHERE status IN ('requested','accepted').
- **request_events**: id PK, request_id FK, from_status, to_status, actor_id NULL (NULL = system), note NULL, created_at. Index (request_id, created_at). Powers the timeline.
- **notifications**: id PK, user_id FK, type TEXT, title TEXT, body TEXT, link TEXT, read_at NULL, email_status TEXT (sent, skipped, failed, none), created_at. Index (user_id, read_at, created_at DESC).
- **reports**: id PK, listing_id FK, reporter_id FK, reason TEXT, details TEXT NULL, created_at. UNIQUE (listing_id, reporter_id).
- **contact_messages**: id PK, name, email, topic, message, created_at.
- **rate_limits**: key TEXT PK, count INTEGER, window_start INTEGER.

Notes: approx coords are the real pin rounded and offset by a fixed per listing jitter (about 300 m), computed once at write. Distance search: bounding box in SQL, haversine sort in the Worker. Photos are capped well under D1's 2 MB row limit.

### 4.2 Conventions
- JSON only, base `/api`. Auth = HttpOnly, Secure, SameSite=Lax cookie `fs_session`. Mutating requests must send `X-Requested-With: fetch` (CSRF guard) and pass an Origin check.
- Errors: `{ "error": { "code": "NOT_FOUND", "message": "...", "fields": { "servings": "..." } } }`. Codes: 400 BAD_REQUEST, 401 UNAUTHENTICATED, 403 FORBIDDEN, 404 NOT_FOUND, 409 CONFLICT, 413 TOO_LARGE, 422 VALIDATION, 429 RATE_LIMITED, 503 EMAIL_DISABLED.
- Validation with zod, shared types between Worker and SPA.
- Lists use cursor pagination: `?cursor=&limit=20` returns `{ items, nextCursor }`.
- Ownership: every listing mutation checks `listing.donor_id = session.user_id`; every request action checks the actor is the listing's donor or the request's receiver as the table below says. Failures return 404 for things the user cannot see and 403 for things they can see but not change.

### 4.3 Endpoints

| Method + path | Auth | Request | Response | Errors |
|---|---|---|---|---|
| POST /auth/signup | none | name, email, password, phone, org_type, org_name?, city | 201 user | 409 email taken, 422, 429 |
| POST /auth/login | none | email, password | 200 user | 401 bad credentials, 429 (10 per 15 min per IP+email) |
| POST /auth/demo | none | role: donor or receiver | 200 user (demo account) | 429 |
| POST /auth/logout | user | none | 204 | |
| GET /auth/me | optional | none | 200 user or null | |
| POST /auth/forgot | none | email | 200 always (no account leak), `emailEnabled` flag | 429, 503 if email disabled |
| POST /auth/reset | none | token, password | 204, all sessions revoked | 400 invalid/expired token, 422 |
| PATCH /me | user | name, phone, org_type, org_name, city, avatar_photo_id | 200 user | 422 |
| POST /me/password | user | current, next | 204 | 401, 422; blocked for demo |
| POST /photos | user | raw `image/webp` body, `?kind=` | 201 { id, width, height } | 413 over 400 KB, 415 not WebP, 429 (30 per hour) |
| GET /photos/:id | none | none | WebP bytes, `Cache-Control: public, max-age=31536000, immutable` | 404 |
| GET /listings | none | lat, lng, radius_km, city, diet, category, min_servings, sort, cursor | items with approx coords, distance_km, donor first name | 400 |
| GET /listings/:id | none | none | listing; exact address, phone, lat/lng only for donor or accepted receiver; `myRequest` if any; `requests` if donor | 404 (also when hidden or removed, unless donor) |
| POST /listings | user | wizard fields + photo_id | 201 listing | 422 |
| PATCH /listings/:id | donor | editable fields | 200 listing | 403, 409 if reserved/closed, 422 |
| DELETE /listings/:id | donor | reason? | 204; status removed; open requests cancelled (system) | 403, 409 if picked_up |
| GET /me/listings | user | status, cursor | items with pending_count | |
| POST /listings/:id/requests | user | pickup_at, note?, phone | 201 request | 403 own listing, 409 not available / already requested / 5 pending, 422 pickup outside window, 429 more than 3 active requests |
| GET /me/requests | user | status, cursor | items with listing summary | |
| GET /requests/:id | donor or receiver | none | request, listing, other party contact (after accept), events | 404 |
| POST /requests/:id/accept | donor | none | 200 request | 409 not in requested, listing not available or expired |
| POST /requests/:id/reject | donor | reason (5 to 200 chars) | 200 | 409, 422 |
| POST /requests/:id/cancel | receiver (requested or accepted), donor (accepted) | reason (required if accepted) | 200 | 403, 409 |
| POST /requests/:id/picked-up | donor | none | 200 (idempotent) | 409 not accepted |
| GET /notifications | user | unread?, cursor | items | |
| GET /notifications/unread-count | user | none | { count } | |
| POST /notifications/read | user | ids or all: true | 204 | |
| POST /listings/:id/report | user | reason, details? | 201 | 409 already reported, 403 own listing |
| GET /stats | none | city? | meals_saved, kg_saved, live_listings, live_servings, donors, receivers (cached 5 min) | |
| GET /leaderboard | none | period (month, all), city? | donors[], receivers[] top 10 | |
| GET /geo/search | none | q (3+ chars), lat?, lng? | up to 5 places (Photon, India bias) | 429 |
| GET /geo/reverse | none | lat, lng | address parts (Nominatim) | 429 |
| POST /contact | none | name, email, topic, message | 201 | 422, 429 |

Geo calls go through the Worker so we can set a proper User-Agent, cache results (Cache API, 1 day) and respect Nominatim's 1 request per second policy. The client debounces search by 400 ms.

### 4.4 Validation rules
- Password 8 to 72 chars, not equal to email. PBKDF2-SHA256, 100k iterations (Workers limit), 16 byte salt.
- Phone: 10 digit Indian mobile `^[6-9]\d{9}$`, stored as +91.
- Title 3 to 80, description up to 500, note up to 200, reason 5 to 200. Trim all strings; strip HTML.
- Servings 1 to 2000. cooked_at between now minus 24 h and now. expires_at at least now plus 30 min, at most cooked_at plus 48 h and now plus 72 h.
- All 3 safety checks required: kept covered, cooked within the stated time, no allergens hidden (or listed in the description).
- lat/lng inside India bounds (6 to 37.5 N, 68 to 97.5 E). City from a fixed list plus "Other".
- pickup_at between now plus 10 min and listing expires_at.
- Photo: client resizes to max 1200 px long edge, WebP quality 0.8, stepping down to 0.6 until under 300 KB; server rejects over 400 KB or non WebP magic bytes. Avatar 256 px.
- Demo accounts cannot change email or password and never receive email.

### 4.5 State machines

**Request**
```
requested --accept (donor)--------------> accepted --picked-up (donor)--> picked_up
requested --reject (donor, reason)------> rejected
requested --cancel (receiver)-----------> cancelled
requested --system: sibling accepted----> rejected ("Another request was accepted")
requested --system: listing expired/removed or pickup_at passed--> expired / cancelled
accepted  --cancel (either, reason)-----> cancelled   (listing back to available if not expired)
accepted  --system: 48 h after pickup_at, unconfirmed--> expired (not counted in impact)
```
**Listing:** available to reserved (on accept), reserved to picked_up, reserved to available (accepted request cancelled), available or reserved to removed (donor), available to expired (time). Each transition runs in one D1 batch with a guard (`WHERE status = ?`) so double clicks and races return 409.

**Cron (every 5 min):** expire listings past expires_at, expire their open requests, expire stale pending requests, send "Did the pickup happen?" reminder 2 h after pickup_at, close accepted ones after 48 h. Nightly: re-seed demo listings with times relative to now.

### 4.6 Notifications and emails
Every row below writes an in-app notification. Email goes out via Brevo only if `BREVO_API_KEY` is set and the user is not demo; otherwise `email_status = skipped`. Email failure never fails the request.

| Event | Donor | Receiver |
|---|---|---|
| Signup | Welcome (in-app + email) | same |
| New request | "Riya from Roti Bank requested 40 servings, pickup 9:30 pm" (in-app + email) | "Request sent" (in-app) |
| Accepted | none | "Accepted. Pickup details inside" with address and phone (in-app + email) |
| Rejected | none | "Not this time" with reason (in-app + email) |
| Auto-rejected (sibling accepted) | none | "This food went to another group" (in-app) |
| Cancelled by receiver | "Request withdrawn" with reason (in-app + email if it was accepted) | none |
| Cancelled by donor | none | "Pickup cancelled" with reason (in-app + email) |
| Picked up | "Thank you. 40 meals rescued" (in-app + email) | "Pickup confirmed" (in-app + email) |
| Listing expired with no pickup | "Your listing expired" (in-app) | open requesters: "Listing expired" (in-app) |
| Pickup reminder | "Did the pickup happen?" (in-app + email) | none |
| Listing hidden by reports | "Your listing was hidden for review" (in-app + email) | none |
| Password reset | email only | same |

## 5. Visual direction

**Idea: "Steel tiffin, calm and clear."** Simple and clean, like a well made real product, not flashy. A cool steel grey base (a nod to the Indian steel tiffin), one warm haldi (turmeric) yellow for actions, and plenty of white space. No 3D, no WebGL, no particle effects, no heavy scroll animations, no gradients. One small memorable touch only: the expiry countdown bar (below).

**Colour tokens**

| Token | Light | Dark | Use |
|---|---|---|---|
| bg | #F2F4F3 | #0D1513 | Page (cool steel, not cream) |
| surface | #FFFFFF | #16211E | Cards, sheets |
| ink | #11201B | #E6ECE9 | Text, primary dark fills |
| haldi | #F2A900 | #FFC233 | Primary buttons (ink text on it), active tab, fuse start |
| chilli | #D62839 | #FF5C69 | Urgent (under 1 h), errors, non veg mark |
| leaf | #1E8A4C | #3FBF75 | Success, veg mark, picked up |
| steel | #5D6B71 | #93A3AA | Secondary text, borders at 30% |

Contrast: ink on haldi is about 10:1; never use white text on haldi. Veg and non veg follow India's familiar square dot marks (leaf square, chilli triangle in a square), always paired with a text label.

**Type**
- Display: **Bricolage Grotesque** (600 to 800). Headlines and the impact numbers only.
- Body and UI: **Atkinson Hyperlegible Next** (400, 600). Built for legibility, good for low vision and outdoor phone use.
- Numbers in timers and counters use `font-variant-numeric: tabular-nums`.
- Scale: 14, 16 (base), 18, 22, 28, 36, 48 (hero mobile 36, desktop 56).

**Shape and spacing**
- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64. Page gutter 16 mobile, 24 tablet, 32 desktop. Max content width 1200.
- Radius: 6 (inputs, chips), 12 (cards, buttons), 20 (sheets, hero map), full (avatars, pills). Cards have a 1 px steel border, no heavy shadows.
- Touch targets 44 px minimum.

**Motion**
- UI transitions 150 to 250 ms, ease-out (`cubic-bezier(0.2, 0.8, 0.2, 1)`); sheets 280 ms.
- Animate only transform and opacity. No scroll triggered animation, no parallax. Counters are static numbers.
- `prefers-reduced-motion`: fuse updates without transition, sheets fade instead of slide.

**Hero concept.** Calm two column layout on desktop: headline, subline and two CTAs on the left; on the right a static preview of three real live listing cards (photo, title, servings, countdown) pulled from the API. Below, one quiet row of three impact numbers. On mobile it stacks: text, CTAs, then the cards. The map lives on Browse, not the landing page, to keep first load light.

**The one memorable touch: the expiry countdown ("fuse").** Every listing card has a thin 4 px bar that shortens as expiry nears, with "2 h 14 m left" beside it. It is haldi normally and turns chilli under 1 hour, with the label in bold. It updates once a minute, no animation. Visitors grasp "this food has a clock" in one second, and it repeats across card, map popup and detail page. Everything else stays plain: a picked up listing just shows a leaf green "Picked up" badge.

**Empty states.** One line of plain text, one action, a small simple line icon. Examples: Browse "No food nearby right now. Try a bigger radius." [Widen to 25 km]. Donations "You have not posted food yet." [Post food]. Inbox "All caught up."

**Loading.** Skeleton cards matching the real layout; map shows tiles first, pins fade in. No full page spinners. Buttons show an inline spinner and keep their width. Optimistic UI only for marking notifications read.

**Error copy style.** Say what happened and what to do, no blame, no codes. "We could not load food near you. Check your connection and try again." [Try again]. Field errors sit under the field: "Enter a 10 digit mobile number." Conflict: "Someone else just got this one. Here is similar food nearby."

## 6. Landing page copy

- **Hero headline:** Extra food tonight? Someone nearby needs it.
- **Subline:** FoodSaver connects leftover food from weddings, events, restaurants and homes with NGOs and people close by, before it goes bad.
- **Primary CTA:** Post food
- **Secondary CTA:** Find food near me
- **Demo band:** Just looking? Try it as a donor or an NGO. No signup. [Try as donor] [Try as NGO]
- **Counters:** `12,480` meals saved · `4,990 kg` kept out of the bin · `38` listings live right now. (Live numbers; kg is servings x 0.4 kg, stated in the FAQ.)

**How it works**
1. **Post it.** Snap a photo, say how many it feeds and when it is good until. Takes under a minute.
2. **Pick a match.** Nearby NGOs and volunteers ask for a pickup time. You choose who gets it.
3. **Hand it over.** Confirm the pickup. Every meal adds to your city's count.

**Footer line:** Built to cut food waste in India. Started as a student project, rebuilt in 2026.

## 7. Accessibility and QA

**Accessibility (WCAG 2.2 AA)**
- Text contrast 4.5:1, UI 3:1, in both themes. Never colour alone: veg mark has a label, fuse has text time.
- Every flow works by keyboard. Visible focus ring (2 px ink or haldi offset). Skip link.
- Map is optional: every pin has a matching list item; list view is default on mobile; map popups reachable by keyboard.
- Countdown text updates once a minute in an `aria-live="off"` region (no spam); under 1 h, an `aria-label` reads "Expires in 45 minutes".
- Forms: real labels, `autocomplete` attrs, errors linked with `aria-describedby`, error summary on submit.
- Alt text: listing photo alt is the listing title; donors can add more in description.
- Respect reduced motion; zoom to 200% without loss; `lang="en-IN"`; dates in IST with 12 h clock.

**End to end flows to test**
1. Visitor: landing, browse, open listing, request, prompted to sign in, demo login, request lands.
2. Signup, logout, login, wrong password, rate limit.
3. Forgot password with Brevo on (email link works once, expires in 1 h) and off (clear message).
4. Donor posts with camera photo (large HEIC/JPEG from phone resizes under 300 KB), address search, pin drag, use my location.
5. Two receivers request; donor accepts one; the other gets auto-rejected; timeline correct for both.
6. Donor rejects with reason; receiver sees reason in inbox and email.
7. Receiver cancels after accept; listing returns to Live.
8. Donor confirms pickup; counters, profile impact and leaderboard update.
9. Listing expires by cron; open requests expire; disappears from browse.
10. Ownership: another user calling edit, delete, accept, reject, picked-up gets 403/404; double click accept gets one success.
11. Exact address and phone never appear in public listing JSON or HTML.
12. Report a listing 3 times from 3 accounts; it hides; donor is notified.
13. Share link opens the listing with OG preview; expired link shows "This food is no longer available" plus nearby listings.
14. Notifications: unread badge, mark all read, links go to the right page.
15. Geolocation denied: falls back to city picker without errors.
16. Email disabled: every flow still works, in-app notifications appear.

**Screen sizes:** 390 x 844 (phone), 820 x 1180 (tablet), 1440 x 900 (desktop). Check each in light and dark, top of page and scrolled, plus landscape phone for the wizard and map.

**Performance budget:** JS under 200 KB gzip on landing (map lazy loaded below the fold on mobile), LCP under 2.5 s on mid range Android over 4G, Lighthouse a11y 100 and performance 90+.
