import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { DUMMY_HASH, currentPassword, verifyPassword } from './credentials.js';

export const COOKIE = 'hm_admin';
const TTL_SECONDS = 12 * 60 * 60;

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
const sameText = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

/** The account with this username (not case-sensitive), or undefined. Every account is compared in constant time. */
function findAccount(username) {
  let found;
  for (const a of config.admins) {
    if (sameText(String(username).trim().toLowerCase(), a.username.toLowerCase()) && !found) found = a;
  }
  return found;
}

/** Whether `password` is the account's password in force (changed in the admin panel, or else its setting). */
export async function passwordMatches(account, password) {
  const current = await currentPassword(account);
  return current.changed ? verifyPassword(password, current.hash) : sameText(password, account.password);
}

/** The account matching these credentials, or null. */
export async function checkCredentials(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  const account = findAccount(username);
  if (!account) {
    await verifyPassword(password, DUMMY_HASH); // don't reveal through timing which usernames exist
    return null;
  }
  return (await passwordMatches(account, password)) ? account : null;
}

/** Changes whenever the account's password does, so changing a password ends that account's existing sessions. */
const fingerprint = (account, stamp) =>
  crypto.createHmac('sha256', config.jwtSecret).update(`${account.username}\n${stamp}`).digest('hex').slice(0, 32);

export async function issueSession(res, account) {
  const { stamp } = await currentPassword(account);
  const token = jwt.sign({ sub: account.username, pv: fingerprint(account, stamp) }, config.jwtSecret, { expiresIn: TTL_SECONDS });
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

/** The signed-in session ({ sub, account }), or null. The account must still exist with the same password. */
export async function readSession(req) {
  const token = req.cookies?.[COOKIE];
  if (!token) return null;
  let s;
  try {
    s = jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
  const account = config.admins.find((a) => a.username === s.sub);
  if (!account) return null;
  const { stamp } = await currentPassword(account);
  return s.pv === fingerprint(account, stamp) ? { ...s, account } : null;
}

/** Auth gate + basic CSRF defence: state-changing calls must carry the custom header (forms can't set it). */
export async function requireAdmin(req, res, next) {
  try {
    const session = await readSession(req);
    if (!session) return res.status(401).json({ error: 'Please sign in again.' });
    if (req.method !== 'GET' && req.get('X-Requested-With') !== 'hm-admin') {
      return res.status(403).json({ error: 'Request blocked.' });
    }
    req.admin = session.sub;
    req.account = session.account;
    next();
  } catch (err) {
    next(err);
  }
}
