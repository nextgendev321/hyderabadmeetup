import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config, setupProblems } from './config.js';
import { connectDb, getContent, saveData, listHistory, getHistoryData } from './db.js';
import { photosSchema, profilesPageSchema, formatZod } from './schemas.js';
import { loadDefaultContent, loadSections } from './slots.js';
import { checkCredentials, issueSession, clearSession, readSession, requireAdmin, passwordMatches } from './auth.js';
import { savePassword } from './credentials.js';
import { uploadMiddleware, processUpload } from './upload.js';

/**
 * The Express app, shared by the local server (index.js) and the Vercel function (../api/index.js).
 * It connects to MongoDB on the first /api request and reuses the connection afterwards.
 */
export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // landing page (another origin) loads /uploads images
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'connect-src': ["'self'"],
        // Forcing https only makes sense behind TLS; on http://localhost it makes browsers
        // request the admin UI's scripts over https, which fails and leaves a blank page.
        'upgrade-insecure-requests': config.isProd ? [] : null,
      },
    },
    strictTransportSecurity: config.isProd,
  }),
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

let ready = null;
/** Connect to the database and make sure the content document exists (converting an older one) — once per instance. */
export function whenReady() {
  if (!ready) {
    ready = connectDb()
      .then(() => getContent())
      .catch((err) => {
        ready = null; // try again on the next request
        throw err;
      });
  }
  return ready;
}

// Missing/invalid settings (on Vercel): every API call explains what to fix instead of crashing.
app.use('/api', (_req, res, next) => {
  if (!setupProblems.length) return next();
  res.status(500).json({ ok: false, error: 'The server is not set up yet.', problems: setupProblems });
});

app.use('/api', (req, _res, next) => (req.path === '/health' ? next() : whenReady().then(() => next(), next)));

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Turn stored "/uploads/x.webp" paths into absolute URLs the landing page can load. */
function absolutise(value, origin) {
  if (typeof value === 'string') return value.startsWith('/uploads/') ? origin + value : value;
  if (Array.isArray(value)) return value.map((v) => absolutise(v, origin));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, absolutise(v, origin)]));
  }
  return value;
}
const originOf = (req) => config.publicUrl || `${req.protocol}://${req.get('host')}`;

/* ---------- Public ---------- */

/** Also checks the database, so a deployment can be verified in one request. Never reveals settings' values. */
app.get('/api/health', async (_req, res) => {
  try {
    await whenReady();
    res.json({
      ok: true,
      database: 'connected',
      uploads: config.blobToken ? 'vercel-blob' : config.onVercel ? 'not set up (BLOB_READ_WRITE_TOKEN missing)' : 'local disk',
      // Names only (never values), to check what the hosting passes to the server.
      blobSettingsSeen: Object.keys(process.env).filter((k) => k.startsWith('BLOB_')).sort(),
    });
  } catch (err) {
    console.error('[health] database:', err);
    res.status(500).json({
      ok: false,
      database: 'unreachable',
      reason: err?.name ?? 'Error',
      hint: 'Check MONGO_URI (and DB_USER/DB_PASSWORD) and MongoDB Atlas → Network Access → 0.0.0.0/0.',
    });
  }
});

app.get(
  '/api/content',
  cors({ origin: config.corsOrigins, methods: ['GET'] }),
  asyncRoute(async (req, res) => {
    const doc = await getContent();
    res.set('Cache-Control', 'no-cache'); // always revalidate so edits show on next load
    res.json(
      absolutise({ photos: doc.data.photos ?? {}, focus: doc.data.focus ?? null, profiles: doc.data.profiles ?? [] }, originOf(req)),
    );
  }),
);

// Uploads kept on this machine's disk (local use). On Vercel they are in Vercel Blob, with their own URLs.
if (!config.blobToken) {
  app.use('/uploads', express.static(config.uploadsDir, { immutable: true, maxAge: '365d', fallthrough: false }));
}

/* ---------- Auth ---------- */

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  // Only failed attempts count: behind the Netlify proxy every admin can share one address.
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
});

app.post(
  '/api/admin/login',
  loginLimiter,
  asyncRoute(async (req, res) => {
    const { username = '', password = '' } = req.body ?? {};
    const account = await checkCredentials(username, password);
    if (!account) return res.status(401).json({ error: 'Incorrect username or password.' });
    await issueSession(res, account);
    res.json({ user: account.username });
  }),
);

app.post('/api/admin/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

app.get(
  '/api/admin/me',
  asyncRoute(async (req, res) => {
    const s = await readSession(req);
    if (!s) return res.status(401).json({ error: 'Not signed in.' });
    res.json({ user: s.sub });
  }),
);

/* ---------- Admin content ---------- */

const admin = express.Router();
admin.use(requireAdmin);

admin.get(
  '/content',
  asyncRoute(async (_req, res) => {
    const doc = await getContent();
    res.json({ data: doc.data, version: doc.version, updatedAt: doc.updatedAt });
  }),
);

admin.get('/sections', asyncRoute(async (_req, res) => res.json(await loadSections())));

/** Locations, for the profile editor. */
admin.get(
  '/site-info',
  asyncRoute(async (_req, res) => {
    const c = await loadDefaultContent();
    res.json({ areas: c.areas.map((a) => ({ slug: a.slug, name: a.name })) });
  }),
);

/** Saves the Profiles page: every profile, and the heading and choice of profiles for the home page's "Profiles in focus". */
admin.put(
  '/profiles',
  asyncRoute(async (req, res) => {
    const parsed = profilesPageSchema.safeParse({ profiles: req.body?.profiles, focus: req.body?.focus });
    if (!parsed.success) return res.status(400).json({ error: 'Some fields need attention.', details: formatZod(parsed.error) });
    const { profiles, focus } = parsed.data;
    const c = await loadDefaultContent();
    const areas = new Set(c.areas.map((a) => a.slug));
    const problems = [];
    const seen = new Set();
    for (const p of profiles) {
      if (!areas.has(p.area)) problems.push(`“${p.title}” uses a location that doesn't exist (“${p.area}”)`);
      if (seen.has(p.slug)) problems.push(`Two profiles share the id “${p.slug}”`);
      seen.add(p.slug);
    }
    if (new Set(focus.slugs).size !== focus.slugs.length) problems.push('A profile is chosen for the home page twice');
    for (const s of focus.slugs) if (!seen.has(s)) problems.push(`The home page lists a profile that doesn't exist (“${s}”)`);
    if (problems.length) return res.status(400).json({ error: 'Some changes conflict with other content.', details: problems });
    const updated = await saveData({ patch: { profiles, focus }, expectedVersion: req.body?.version, savedBy: req.admin, section: 'profiles' });
    res.json({ data: updated.data, version: updated.version, updatedAt: updated.updatedAt });
  }),
);

admin.put(
  '/photos',
  asyncRoute(async (req, res) => {
    const parsed = photosSchema.safeParse(req.body?.photos);
    if (!parsed.success) return res.status(400).json({ error: 'Some photos need attention.', details: formatZod(parsed.error) });
    const updated = await saveData({ patch: { photos: parsed.data }, expectedVersion: req.body?.version, savedBy: req.admin, section: 'photos' });
    res.json({ data: updated.data, version: updated.version, updatedAt: updated.updatedAt });
  }),
);

admin.post(
  '/upload',
  (req, res, next) => uploadMiddleware(req, res, (err) => next(err)),
  asyncRoute(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Choose an image to upload.' });
    res.status(201).json(await processUpload(req.file));
  }),
);

admin.get('/history', asyncRoute(async (_req, res) => res.json(await listHistory())));

admin.post(
  '/history/:id/restore',
  asyncRoute(async (req, res) => {
    const current = await getContent();
    const data = await getHistoryData(req.params.id, current.data);
    if (!data) return res.status(404).json({ error: 'That version no longer exists.' });
    const updated = await saveData({ patch: data, savedBy: req.admin, section: 'restore' });
    res.json({ data: updated.data, version: updated.version, updatedAt: updated.updatedAt });
  }),
);

admin.post(
  '/reset',
  asyncRoute(async (req, res) => {
    const updated = await saveData({ patch: { photos: {} }, savedBy: req.admin, section: 'reset' });
    res.json({ data: updated.data, version: updated.version, updatedAt: updated.updatedAt });
  }),
);

/**
 * An admin changes their own password; the current one is required. The new password is stored hashed in the
 * database, the account is signed out on every other device, and this browser gets a fresh session.
 * (A forgotten password is reset by changing the account's ADMIN_PASSWORD… setting — see credentials.js.)
 */
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in 15 minutes.' },
});

admin.post(
  '/password',
  passwordLimiter,
  asyncRoute(async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'Enter your current password and a new one.' });
    }
    // 400, not 401: a wrong current password must not sign the admin out of the panel.
    if (!(await passwordMatches(req.account, currentPassword))) {
      return res.status(400).json({ error: 'Your current password is incorrect.' });
    }
    if (newPassword.length < 12) return res.status(400).json({ error: 'The new password must be at least 12 characters.' });
    if (newPassword.length > 200) return res.status(400).json({ error: 'The new password must be at most 200 characters.' });
    if (newPassword === currentPassword) return res.status(400).json({ error: 'The new password must be different from the current one.' });
    await savePassword(req.account, newPassword);
    await issueSession(res, req.account);
    res.json({ ok: true });
  }),
);

app.use('/api/admin', admin);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

/* ---------- Admin UI (production build) ---------- */

if (fs.existsSync(config.uiDist)) {
  app.use(express.static(config.uiDist, { index: false }));
  app.get('*', (_req, res) => res.sendFile(path.join(config.uiDist, 'index.html')));
}

/* ---------- Errors ---------- */

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Images must be 15 MB or smaller.' });
  if (err?.status === 404 || err?.statusCode === 404) return res.status(404).end();
  const status = err?.status ?? 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server.' : err.message });
});
