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

## Admin accounts and passwords

- Accounts come from settings: `ADMIN_USERNAME` + `ADMIN_PASSWORD`, plus optional `ADMIN_USERNAME_2` + `ADMIN_PASSWORD_2` … up to `_9`. Passwords need 12+ characters; usernames are not case-sensitive. History shows which account made each change.
- **Change your own password:** in the admin panel, **Change password** (bottom of the sidebar). Enter the current password and the new one (12+ characters) twice. The new password is stored hashed (scrypt) in the database, in the `admincredentials` collection, and replaces the setting for that account. The account is signed out on every other device; this browser stays signed in.
- **Reset a forgotten password:** set a new `ADMIN_PASSWORD…` value for that account (locally in `adminPanel/.env`, then restart the API; on Vercel in Settings → Environment Variables, then redeploy). A changed setting always wins over a password changed in the panel, and the account is signed out everywhere; others stay signed in.
- **Remove an account:** delete its two settings and restart/redeploy — its sessions end immediately.
- Changing `JWT_SECRET` signs out every account.

## How it works

- The database holds one document: `{ photos: { "<slot>": "<url>" }, profiles: [ … ], focus: { heading, slugs } }`. A photo slot is `home.hero`, `home.experience` or `pages.about`; a missing slot means “use the photo in the code”. `focus.slugs` are the ids of the (up to 6) home-page profiles, in order. Older documents are converted on startup (`server/profiles.js`); the old document stays in History.
- `GET /api/content` (public) returns `{ photos, profiles, focus }` with uploaded paths as absolute URLs. The landing page combines them with `defaultContent.js` (see `landingPage/src/content/ContentContext.jsx`).
- `PUT /api/admin/profiles` saves `{ profiles, focus }` together.
- `/api/admin/*` requires the admin session cookie (httpOnly, SameSite=Strict) plus an `X-Requested-With: hm-admin` header on writes. Sign-in is rate-limited.
- Saves are validated (safe image URLs; profiles need a known location, an age of 18+ and a unique id; home-page choices must be existing profiles) and version-checked so two open tabs can't overwrite each other.
- Uploads are re-encoded to WebP (max 2400 px, metadata such as GPS stripped) into `adminPanel/uploads/`.

## Production

`npm run build` then `npm start` serves the API **and** the built admin UI from one port. Set `NODE_ENV=production` (secure cookies), `PUBLIC_URL`, and `CORS_ORIGINS` to the live landing page URL; build the landing page with `VITE_API_URL=https://<admin-host>/api`.

## Deploy on Vercel

The admin panel (API + admin UI) runs on Vercel as one project: `api/index.js` is a serverless function running the Express app (`server/app.js`), and the admin UI is built into `dist/` and served as static files (`vercel.json`).

1. **Project settings → Build and Deployment → Root Directory: `adminPanel`.** Leave framework/build/output on their defaults (`vercel.json` sets them).
2. **Storage → Create → Blob**, connect it to this project. That adds `BLOB_READ_WRITE_TOKEN`; uploads are stored there (Vercel's disk is read-only).
3. **Settings → Environment Variables** (Production):
   - `MONGO_URI` — the full Atlas connection string *including* user and password (or add `DB_USER` + `DB_PASSWORD`)
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD` (12+ characters); more accounts with `ADMIN_USERNAME_2`/`ADMIN_PASSWORD_2` …
   - `JWT_SECRET` — a long random string (required on Vercel)
   - `CORS_ORIGINS` — the landing page's address(es), e.g. `https://hyderabadmeetup.vercel.app` (comma-separated)
   - `VITE_SITE_URL` — the landing page's address, for the admin panel's “View” links
   - optional: `DB_NAME` (default `hyderabadmeet`)
4. **MongoDB Atlas → Network Access:** allow `0.0.0.0/0` (Vercel has no fixed IP addresses).
5. Redeploy, then check `https://<project>.vercel.app/api/health` → `{"ok":true}` and `/api/content`.
6. Photos uploaded locally before (in `adminPanel/uploads/`) are moved once with
   `BLOB_READ_WRITE_TOKEN=<token> npm run move-uploads-to-blob` (run on your machine; token from the Blob store's `.env.local` tab).
7. Landing page: `landingPage/.env.production` sets `VITE_API_URL` to the API's `/api` address; rebuild/redeploy it after changing it.

Notes: `scripts/syncContent.js` copies `landingPage/src/content/defaultContent.js` into `server/siteContent.js` on every build (Vercel only deploys `adminPanel/`) — commit the generated file. Turn off **Deployment Protection** for production if the landing page can't reach the API (it must be public). Request bodies are limited to 4.5 MB on Vercel, so the admin UI shrinks bigger photos before uploading.
