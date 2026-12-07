# Hyderabad Meet — Admin panel

Manage the home page's **Profiles in focus** section and replace the website's photos. Changes are stored in MongoDB and appear on the landing page on its next page load.

**Everything else (copy, menus, other profiles, locations, contact details) is edited in code:** `landingPage/src/content/defaultContent.js`. Nothing in the database overrides it.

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

- **Profiles in focus** — the whole section: its heading and up to 6 profiles (photo, name, category, age, location, description). These profiles are not in `defaultContent.js`; they also get their own pages and appear first on the Profiles page. With no profiles the section is hidden.
- **Photos** — grouped by where they appear on the site: the home hero, the home “experience” section, the About page, and the photo of each profile in `defaultContent.js`. Each can be uploaded, linked, or set back to the original photo from the code.
- **History** — a snapshot is kept before every change (last 30); restore any of them, or reset to the original photos.

To add, remove, rename or reorder the other profiles or locations, or change any other text, edit `defaultContent.js`. The first 10 profiles there fill “A wider point of view”. A new profile shows up in the admin panel's photo list automatically. Profile URLs are built from the profile name (`Anika Reddy` → `/profiles/anika-reddy`, see `withProfileUrls` in `landingPage/src/lib/utils.js`); a profile's `slug` is only its fixed id — changing it drops a replacement photo set for it.

## How it works

- The database holds one document: `{ photos: { "<slot>": "<url>" }, focus: { heading, profiles } }`. A photo slot is `home.hero`, `home.experience`, `pages.about` or `events.<profile slug>`; a missing slot means “use the photo in the code”.
- `GET /api/content` (public) returns `{ photos, focus }` with uploaded paths as absolute URLs. The landing page combines them with `defaultContent.js` (see `landingPage/src/content/ContentContext.jsx`). If the API is unreachable, the site still works but “Profiles in focus” is hidden.
- `GET /api/admin/slots` lists the replaceable photos by reading `defaultContent.js` from `../landingPage` (re-read whenever the file changes). Slots are defined in `server/slots.js`.
- `/api/admin/*` requires the admin session cookie (httpOnly, SameSite=Strict) plus an `X-Requested-With: hm-admin` header on writes. Sign-in is rate-limited.
- Saves are validated (known slots, safe image URLs; focus profiles need a known location and an id not used by any other profile) and version-checked so two open tabs can't overwrite each other.
- Uploads are re-encoded to WebP (max 2400 px, metadata such as GPS stripped) into `adminPanel/uploads/`.
- An older full-content database document is converted automatically on startup, keeping only its replaced photos; the old document stays in History.

## Production

`npm run build` then `npm start` serves the API **and** the built admin UI from one port. Set `NODE_ENV=production` (secure cookies), `PUBLIC_URL`, and `CORS_ORIGINS` to the live landing page URL; build the landing page with `VITE_API_URL=https://<admin-host>/api`.
The admin server needs the `landingPage` folder next to it (it reads the photo list from `defaultContent.js`). Uploaded images live on the server's disk — use a persistent volume (or move them to object storage) when deploying.
