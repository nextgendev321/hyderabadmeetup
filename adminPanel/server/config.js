import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/*
 * Read .env directly instead of loading it into process.env.
 * Windows env vars are case-insensitive, so the `username` key in .env
 * would collide with the system USERNAME variable and silently lose.
 */
let fileEnv = {};
try {
  fileEnv = dotenv.parse(fs.readFileSync(path.join(ROOT, '.env')));
} catch {
  /* no .env — rely on real environment variables (e.g. in production) */
}

/**
 * UPPERCASE keys: a real environment variable overrides .env (standard behaviour, handy for
 * deployments and local testing). Lowercase keys (`username`, `password`) are read from .env only.
 */
const pick = (...keys) => {
  for (const k of keys) if (k === k.toUpperCase() && process.env[k]) return process.env[k];
  for (const k of keys) if (fileEnv[k] != null && fileEnv[k] !== '') return fileEnv[k];
  return undefined;
};

/** Running as a Vercel serverless function (see ../api/index.js and ../vercel.json). */
const onVercel = Boolean(process.env.VERCEL);
const isProd = process.env.NODE_ENV === 'production' || onVercel;

/**
 * DB_URI may carry its own credentials, but when `username`/`password` are set in .env
 * they are the database user's credentials and take precedence (URL-encoded for safety).
 * An explicit DB_URI environment variable is used as-is (e.g. a local MongoDB for testing).
 */
function buildDbUri() {
  const uri = pick('DB_URI', 'MONGO_URI'); // MONGO_URI accepted as an alias
  if (!uri || process.env.DB_URI) return uri;
  // In .env: `username`/`password`. As environment variables (e.g. on Vercel): DB_USER/DB_PASSWORD.
  const user = fileEnv.username ?? pick('DB_USER');
  const pass = fileEnv.password ?? pick('DB_PASSWORD');
  if (!user || !pass) return uri;
  try {
    const u = new URL(uri);
    u.username = encodeURIComponent(user);
    u.password = encodeURIComponent(pass);
    return u.toString();
  } catch {
    return uri;
  }
}

/**
 * Admin accounts: ADMIN_USERNAME + ADMIN_PASSWORD is the first; add more with
 * ADMIN_USERNAME_2 + ADMIN_PASSWORD_2, ADMIN_USERNAME_3 + ADMIN_PASSWORD_3 … up to _9.
 * To change a password, change its setting and restart (or redeploy): that account is signed out everywhere.
 */
function adminAccounts() {
  const out = [];
  for (let n = 1; n <= 9; n += 1) {
    const suffix = n === 1 ? '' : `_${n}`;
    const userKey = `ADMIN_USERNAME${suffix}`;
    const passKey = `ADMIN_PASSWORD${suffix}`;
    const username = pick(userKey)?.trim();
    const password = pick(passKey);
    if (username || password) out.push({ username, password, userKey, passKey });
  }
  return out;
}

export const config = {
  isProd,
  onVercel,
  port: Number(pick('PORT') ?? 4000),
  dbUri: buildDbUri(),
  dbName: pick('DB_NAME') ?? 'hyderabadmeet',
  // Admin panel sign-in — deliberately separate from the database credentials. See adminAccounts() below.
  admins: adminAccounts(),
  // A fixed JWT_SECRET keeps admins signed in across restarts; otherwise a random one is used.
  jwtSecret: pick('JWT_SECRET') ?? crypto.randomBytes(32).toString('hex'),
  jwtSecretIsEphemeral: !pick('JWT_SECRET'),
  // Public origin of this API, used to turn /uploads/… paths into absolute URLs.
  publicUrl: (pick('PUBLIC_URL') ?? '').replace(/\/$/, ''),
  // Browsers send the Origin without a trailing slash or path, so "https://site.app/" is reduced to "https://site.app".
  corsOrigins: (pick('CORS_ORIGINS') ?? 'http://localhost:5180')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  uploadsDir: path.join(ROOT, 'uploads'),
  // With a Vercel Blob token, uploads are stored in Vercel Blob (required on Vercel: its disk is read-only).
  blobToken: pick('BLOB_READ_WRITE_TOKEN'),
  uiDist: path.join(ROOT, 'dist'),
};

const missing = [
  !config.dbUri && 'MONGO_URI',
  !config.admins.length && 'ADMIN_USERNAME and ADMIN_PASSWORD',
  // Serverless instances come and go: without a fixed secret every instance would sign admins out.
  onVercel && config.jwtSecretIsEphemeral && 'JWT_SECRET',
  onVercel && !config.blobToken && 'BLOB_READ_WRITE_TOKEN',
].filter(Boolean);

/**
 * Setup problems (names of settings only, never their values). A broken setup stops the local server;
 * on Vercel the function keeps running and /api/health lists the problems (see app.js).
 */
export const setupProblems = [];
function fail(message) {
  console.error(`[config] ${message}`);
  if (onVercel) setupProblems.push(message);
  else process.exit(1);
}
for (const a of config.admins) {
  if (!a.username || !a.password) fail(`Set both ${a.userKey} and ${a.passKey} (or neither).`);
  if (a.password.length < 12) fail(`${a.passKey} must be at least 12 characters.`);
}
const names = config.admins.filter((a) => a.username).map((a) => a.username.toLowerCase());
if (new Set(names).size !== names.length) fail('Two admin accounts have the same username.');
if (missing.length) {
  fail(`Missing required setting(s) ${onVercel ? "in the Vercel project's Environment Variables" : 'in adminPanel/.env'}: ${missing.join(', ')}`);
}

// Local uploads folder. Never on Vercel: its disk is read-only, and uploads go to Vercel Blob there.
if (!config.blobToken && !onVercel) fs.mkdirSync(config.uploadsDir, { recursive: true });
