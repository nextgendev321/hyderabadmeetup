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

const isProd = process.env.NODE_ENV === 'production';

/**
 * DB_URI may carry its own credentials, but when `username`/`password` are set in .env
 * they are the database user's credentials and take precedence (URL-encoded for safety).
 * An explicit DB_URI environment variable is used as-is (e.g. a local MongoDB for testing).
 */
function buildDbUri() {
  const uri = pick('DB_URI', 'MONGO_URI'); // MONGO_URI accepted as an alias
  if (!uri || process.env.DB_URI) return uri;
  const user = fileEnv.username;
  const pass = fileEnv.password;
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

export const config = {
  isProd,
  port: Number(pick('PORT') ?? 4000),
  dbUri: buildDbUri(),
  dbName: pick('DB_NAME') ?? 'hyderabadmeet',
  // Admin panel sign-in — deliberately separate from the database credentials.
  adminUser: pick('ADMIN_USERNAME'),
  adminPass: pick('ADMIN_PASSWORD'),
  // A fixed JWT_SECRET keeps admins signed in across restarts; otherwise a random one is used.
  jwtSecret: pick('JWT_SECRET') ?? crypto.randomBytes(32).toString('hex'),
  jwtSecretIsEphemeral: !pick('JWT_SECRET'),
  // Public origin of this API, used to turn /uploads/… paths into absolute URLs.
  publicUrl: (pick('PUBLIC_URL') ?? '').replace(/\/$/, ''),
  corsOrigins: (pick('CORS_ORIGINS') ?? 'http://localhost:5180').split(',').map((s) => s.trim()).filter(Boolean),
  uploadsDir: path.join(ROOT, 'uploads'),
  uiDist: path.join(ROOT, 'dist'),
};

const missing = [
  !config.dbUri && 'DB_URI',
  !config.adminUser && 'ADMIN_USERNAME',
  !config.adminPass && 'ADMIN_PASSWORD',
].filter(Boolean);
if (config.adminPass && config.adminPass.length < 12) {
  console.error('[config] ADMIN_PASSWORD must be at least 12 characters.');
  process.exit(1);
}
if (missing.length) {
  console.error(`[config] Missing required setting(s) in adminPanel/.env: ${missing.join(', ')}`);
  process.exit(1);
}

fs.mkdirSync(config.uploadsDir, { recursive: true });
