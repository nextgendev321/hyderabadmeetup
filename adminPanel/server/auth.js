import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';

export const COOKIE = 'hm_admin';
const TTL_SECONDS = 12 * 60 * 60;

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();

/** Constant-time comparison so response timing doesn't leak how much of a guess was right. */
export function checkCredentials(username, password) {
  const userOk = crypto.timingSafeEqual(digest(username), digest(config.adminUser));
  const passOk = crypto.timingSafeEqual(digest(password), digest(config.adminPass));
  return userOk && passOk;
}

export function issueSession(res, username) {
  const token = jwt.sign({ sub: username }, config.jwtSecret, { expiresIn: TTL_SECONDS });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.isProd,
    maxAge: TTL_SECONDS * 1000,
    path: '/',
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

export function readSession(req) {
  const token = req.cookies?.[COOKIE];
  if (!token) return null;
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
}

/** Auth gate + basic CSRF defence: state-changing calls must carry the custom header (forms can't set it). */
export function requireAdmin(req, res, next) {
  const session = readSession(req);
  if (!session) return res.status(401).json({ error: 'Please sign in again.' });
  if (req.method !== 'GET' && req.get('X-Requested-With') !== 'hm-admin') {
    return res.status(403).json({ error: 'Request blocked.' });
  }
  req.admin = session.sub;
  next();
}
