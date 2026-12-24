# kAppit

**Sakay na, kapit na.**

A map-first app for Filipinos anywhere in the world. It shows the kababayan, the
hosted meals, and the Filipino businesses already around you, and gives you a
reason to walk over.

Launching in the South Bay of San Diego first, where roughly one in eight people
in Chula Vista is Filipino and community still moves through church groups,
family, and word of mouth. All three require already knowing somebody. kAppit
organizes by the thing that actually decides whether you go: distance.

## What's on the map

Three kinds of things, plus a feed.

| | |
|---|---|
| **People** | Kababayan nearby who have chosen to be visible. Kapit someone to connect. |
| **Food share** | Its own category. Someone cooked too much and has seats at the table. |
| **Events** | Birthdays, karaoke, sports, church, outdoors, gatherings. Anyone can host. |
| **Businesses** | Filipino restaurants, bakeries, supermarkets. Claimable by owners. |

The feed runs in two lanes: people you have connected with, and everyone nearby.

## Stack

- Vite, React 19, TypeScript, React Router
- MapLibre GL with OpenFreeMap vector tiles, recolored at runtime to the brand
  palette. No API key and no per-tile cost.
- Supabase for auth, Postgres with PostGIS, realtime, and storage. Schema in
  `supabase/schema.sql`.
- The client runs on seed data (`src/lib/seed.ts`) until `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY` are set in `.env.local`.
- `VITE_TURNSTILE_SITE_KEY` turns the captcha on. Without it the widget does not
  render and nothing is blocked, so local development needs no key. It only does
  anything once Bot and Abuse Protection is on for the Supabase project: the
  token is checked there, not here.

## Running it

```bash
npm install
npm run dev          # http, fine on a laptop
npm run dev:https    # self-signed https, needed to test geolocation on a phone
npm run build        # must pass before committing
```

Browsers refuse geolocation over plain http, so testing on a phone over Wi-Fi
needs the https address. Accept the certificate warning once.

## Location privacy

Designed before any screen, because an app that puts people on a map can get
someone hurt.

- People and events render at coordinates offset 200 to 400 metres from the truth.
- The offset is **deterministic**, seeded from each record's own id. Re-rolling it
  per request would let an attacker average a few dozen reads and recover the true
  point. A pin that never drifts cannot be averaged.
- The same function exists twice: `jitter_point()` in Postgres and a client mirror
  in `src/lib/geo.ts`. The public views have no exact-coordinate column to leak.
- A host's address reaches a guest only after the host confirms them.
- The "open to dating" badge renders only for viewers who have opted in themselves.

## Conventions

Deliberate and load-bearing.

1. **Never hardcode a hex.** Use the CSS variables in `src/styles/tokens.css`.
2. **Vermilion (`--verm`) means live, and nothing else.** Food-share pins, pulsing
   rings, the Sakay na button.
3. **Flan (`--flan`) means host or create.** The Host button, non-food event pins,
   new-arrival badges, count chips.
4. **Marcellus is weight 400, headings only. Figtree for everything else.**
5. **English UI.** Filipino words are fixed brand vocabulary only: kAppit/kapit,
   Kap, Sakay na, Sabit, Konduktor, Tara na, "Kumusta, kababayan!". Never full
   Tagalog sentences. Nav is Map, Events, Feed, Chats, Profile.
6. **Kap** (`public/brand/kap.png`) appears only in onboarding, empty states, and
   success moments. Never on the map, never a persistent helper.
7. **Responsive by restructure, not reflow.** Under 768px a full-screen map with
   bottom nav and the ube handrail sheet. 768 to 1100 the sheet becomes a floating
   card. Above 1100 the nav becomes a left rail and the sheet a permanent sidebar.

## Map pins

People are a photo or initials in an ube ring with a type badge. Food share is
`--verm` and pulses when it is happening today. Every other category is `--flan`.
Businesses are `--leaf`. Below zoom 12 everything collapses to dots.

The viewer's own dot is MapLibre's GeolocateControl, drawn only after a real fix.
Nothing is ever hardcoded as "you".

**Marker structure matters.** A `.pinshell` is positioned by MapLibre and never
transitioned, wrapping the visual `.pin`. A transform transition on the marker
root makes every pin lag about 150ms behind the map while panning, because
MapLibre rewrites that exact property every frame.

## Layout

```
src/styles/      tokens and global styles
src/components/  MapView, Handrail, Nav, Shell, Icon
src/screens/     Welcome, MapScreen, Events, Feed, Settings
src/lib/         types, geo (jitter and distance), seed data, settings, db client
supabase/        schema.sql - tables, jitter trigger, public views, RLS
```

## Roadmap

1. Create-event flows: food share, and the fuller form for other categories
2. Auth (phone, Apple, Google) and Profile
3. Chat, threaded per event
4. Feed uploads and a server-side link unfurler
5. Claimable business pages and business search
6. Swap the seed file for the live Supabase views
7. Papunta, the ride layer
