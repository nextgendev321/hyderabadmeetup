import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';

export const COOKIE = 'hm_admin';
const TTL_SECONDS = 12 * 60 * 60;

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();

/**
 * The account matching these credentials, or null. Every account is compared in constant time,
 * so response timing doesn't leak which usernames exist or how close a guess was.
 */
export function checkCredentials(username, password) {
  let found = null;
  for (const a of config.admins) {
    const userOk = crypto.timingSafeEqual(digest(String(username).trim().toLowerCase()), digest(a.username.toLowerCase()));
    const passOk = crypto.timingSafeEqual(digest(password), digest(a.password));
    if (userOk && passOk && !found) found = a;
  }
  return found;
}

/** Changes whenever the account's password does, so changing a password ends that account's existing sessions. */
const fingerprint = (a) => crypto.createHmac('sha256', config.jwtSecret).update(`${a.username}\n${a.password}`).digest('hex').slice(0, 32);

export function issueSession(res, account) {
  const token = jwt.sign({ sub: account.username, pv: fingerprint(account) }, config.jwtSecret, { expiresIn: TTL_SECONDS });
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
    const s = jwt.verify(token, config.jwtSecret);
    // The account must still exist with the same password.
    const account = config.admins.find((a) => a.username === s.sub);
    return account && s.pv === fingerprint(account) ? s : null;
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
