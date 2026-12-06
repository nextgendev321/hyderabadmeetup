# Hyderabad Meet — Admin panel

Edit the website's events, locations, images and contact details. Changes are stored in MongoDB and appear on the landing page on its next page load.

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

- **Events** — photo (upload or link), name, category, date, location, entry/price, image tag, description, optional write-up, page address. Order decides placement: 1–6 → “Events in focus”, 7–16 → “A wider point of view”, the rest → Events page only.
- **Locations** — name, one-line description, local guide, nearby locations, order (first 6 on the home page). Locations still used by events can't be deleted.
- **Home page & images** — hero photo and headline, the “Events and local guides” photo and text, About page photo.
- **Site settings** — brand, phone, WhatsApp number and messages, footer areas, age notice.
- **History** — a snapshot is kept before every save (last 30); restore any of them, or reset to the original content.

## How it works

- `GET /api/content` (public) returns the whole site as JSON — same shape as `landingPage/src/content/defaultContent.js`. Uploaded image paths are returned as absolute URLs.
- `/api/admin/*` requires the admin session cookie (httpOnly, SameSite=Strict) plus an `X-Requested-With: hm-admin` header on writes. Sign-in is rate-limited.
- Every save is validated (required fields, safe image URLs, unique page addresses, no events pointing at missing locations) and version-checked so two open tabs can't overwrite each other.
- Uploads are re-encoded to WebP (max 2400 px, metadata such as GPS stripped) into `adminPanel/uploads/`.
- The first run seeds the database from `server/seed/defaultContent.json`. Regenerate it from the landing page defaults with `npm run seed:sync`.

## Production

`npm run build` then `npm start` serves the API **and** the built admin UI from one port. Set `NODE_ENV=production` (secure cookies), `PUBLIC_URL`, and `CORS_ORIGINS` to the live landing page URL; build the landing page with `VITE_API_URL=https://<admin-host>/api`.
Uploaded images live on the server's disk — use a persistent volume (or move them to object storage) when deploying.
