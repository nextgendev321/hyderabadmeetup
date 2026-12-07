# Hyderabad Meet — Admin panel

Manage the website's **profiles** (including which 6 the home page shows in **Profiles in focus**) and replace its page photos. Changes are stored in MongoDB and appear on the landing page on its next page load.

**Everything else (copy, menus, locations, contact details) is edited in code:** `landingPage/src/content/defaultContent.js`.

## Run locally

```bash
# 1. Admin panel (API on :4000 + admin UI on :5181)
cd adminPanel
npm ci --ignore-scripts
npm run dev

# 2. Landing page (:5180) — reads content from the API via landingPage/.env.development
cd landingPage
npm ci --ignore-scripts
npm run dev
```

Open the admin at <http://localhost:5181> and sign in with `ADMIN_USERNAME` / `ADMIN_PASSWORD` from `adminPanel/.env`.

## Configuration (`adminPanel/.env`)

| Key | Purpose |
| --- | --- |
| `DB_URI` | MongoDB connection string (Atlas) |
| `username`, `password` | Database user — inserted into `DB_URI` |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Admin panel sign-in (keep different from the DB password; min. 12 chars) |
| `JWT_SECRET` | Signs admin sessions; keeps you signed in across restarts |
| `DB_NAME` | Optional, default `hyderabadmeet` |
| `CORS_ORIGINS` | Landing page origin(s) allowed to read content, default `http://localhost:5180` |
| `PUBLIC_URL` | Public URL of this server in production (used for uploaded image links) |

See `.env.example`.

## What can be edited

- **Profiles** — every profile on the website, in website order: add, edit (photo, name, category, age, location, entry/price, tag, description, write-up), duplicate, reorder and remove. Saving a profile in the editor, or removing one, publishes straight away. Ages must be 18 or over.
  - **Profiles in focus** (home page): press “Show on home page” on up to 6 profiles and order them at the top of the page. The small heading's count (“THE EDIT · 01—06”) is added automatically from how many are chosen; only the text before it (“THE EDIT”) is stored. With none chosen the section is hidden.
  - The next 10 profiles fill “A wider point of view”; every profile is on the Profiles page, chosen ones first.
  - Choosing, reordering and the section heading are published with the “Save & publish” bar.
- **Photos** — the home hero, the home “experience” section and the About page. Each can be uploaded, linked, or set back to the original photo from the code. Profile photos are edited with the profiles.
- **History** — a snapshot is kept before every change (last 30); restore any of them, or reset to the original page photos.

Locations and all other text are edited in `defaultContent.js`. Its `events` are only the starting profile list (copied into the database on first run) and what the site shows if the admin API can't be reached. Profile URLs are built from the profile name (`Anika Reddy` → `/profiles/anika-reddy`, see `withProfileUrls` in `landingPage/src/lib/utils.js`); a profile's `slug` is its fixed id.

## How it works

- The database holds one document: `{ photos: { "<slot>": "<url>" }, profiles: [ … ], focus: { heading, slugs } }`. A photo slot is `home.hero`, `home.experience` or `pages.about`; a missing slot means “use the photo in the code”. `focus.slugs` are the ids of the (up to 6) home-page profiles, in order. Older documents are converted on startup (`server/profiles.js`); the old document stays in History.
- `GET /api/content` (public) returns `{ photos, profiles, focus }` with uploaded paths as absolute URLs. The landing page combines them with `defaultContent.js` (see `landingPage/src/content/ContentContext.jsx`).
- `PUT /api/admin/profiles` saves `{ profiles, focus }` together.
- `/api/admin/*` requires the admin session cookie (httpOnly, SameSite=Strict) plus an `X-Requested-With: hm-admin` header on writes. Sign-in is rate-limited.
- Saves are validated (safe image URLs; profiles need a known location, an age of 18+ and a unique id; home-page choices must be existing profiles) and version-checked so two open tabs can't overwrite each other.
- Uploads are re-encoded to WebP (max 2400 px, metadata such as GPS stripped) into `adminPanel/uploads/`.

## Production

`npm run build` then `npm start` serves the API **and** the built admin UI from one port. Set `NODE_ENV=production` (secure cookies), `PUBLIC_URL`, and `CORS_ORIGINS` to the live landing page URL; build the landing page with `VITE_API_URL=https://<admin-host>/api`.
The admin server needs the `landingPage` folder next to it (it reads the photo list from `defaultContent.js`). Uploaded images live on the server's disk — use a persistent volume (or move them to object storage) when deploying.
