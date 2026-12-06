import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { connectDb, getContent, saveContent, listHistory, getHistoryEntry, loadSeed } from './db.js';
import { sectionSchemas, crossCheck, formatZod } from './schemas.js';
import { checkCredentials, issueSession, clearSession, readSession, requireAdmin } from './auth.js';
import { uploadMiddleware, processUpload } from './upload.js';

const app = express();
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

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get(
  '/api/content',
  cors({ origin: config.corsOrigins, methods: ['GET'] }),
  asyncRoute(async (req, res) => {
    const doc = await getContent();
    res.set('Cache-Control', 'no-cache'); // always revalidate so edits show on next load
    res.json(absolutise(doc.data, originOf(req)));
  }),
);

app.use(
  '/uploads',
  express.static(config.uploadsDir, { immutable: true, maxAge: '365d', fallthrough: false }),
);

/* ---------- Auth ---------- */

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
});

app.post('/api/admin/login', loginLimiter, (req, res) => {
  const { username = '', password = '' } = req.body ?? {};
  if (!checkCredentials(username, password)) return res.status(401).json({ error: 'Incorrect username or password.' });
  issueSession(res, username);
  res.json({ user: username });
});

app.post('/api/admin/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

app.get('/api/admin/me', (req, res) => {
  const s = readSession(req);
  if (!s) return res.status(401).json({ error: 'Not signed in.' });
  res.json({ user: s.sub });
});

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

admin.put(
  '/content/:section',
  asyncRoute(async (req, res) => {
    const { section } = req.params;
    const schema = sectionSchemas[section];
    if (!schema) return res.status(404).json({ error: `Unknown section "${section}".` });

    const parsed = schema.safeParse(req.body?.data);
    if (!parsed.success) return res.status(400).json({ error: 'Some fields need attention.', details: formatZod(parsed.error) });

    const current = await getContent();
    const merged = { ...current.data, [section]: parsed.data };
    const problems = crossCheck(merged);
    if (problems.length) return res.status(400).json({ error: 'Some changes conflict with other content.', details: problems });

    const updated = await saveContent({
      section,
      value: parsed.data,
      expectedVersion: req.body?.version,
      savedBy: req.admin,
    });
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
    const entry = await getHistoryEntry(req.params.id);
    if (!entry) return res.status(404).json({ error: 'That version no longer exists.' });
    const updated = await saveContent({ section: null, value: entry.data, savedBy: req.admin });
    res.json({ data: updated.data, version: updated.version, updatedAt: updated.updatedAt });
  }),
);

admin.post(
  '/reset',
  asyncRoute(async (req, res) => {
    const updated = await saveContent({ section: null, value: loadSeed(), savedBy: req.admin });
    res.json({ data: updated.data, version: updated.version, updatedAt: updated.updatedAt });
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

await connectDb();
await getContent(); // seed on first run
const server = app.listen(config.port, () => {
  console.log(`[api] http://localhost:${config.port}  (landing origins allowed: ${config.corsOrigins.join(', ')})`);
  if (config.jwtSecretIsEphemeral) console.log('[api] JWT_SECRET not set — admin sessions reset when the server restarts.');
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `[api] Port ${config.port} is already in use — the admin API is probably already running in another terminal.\n` +
        `      Stop that one first, or set PORT=<another port> in adminPanel/.env.`,
    );
  } else {
    console.error('[api] Server error:', err);
  }
  process.exit(1);
});
