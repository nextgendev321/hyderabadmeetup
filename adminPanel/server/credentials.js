import crypto from 'node:crypto';
import { promisify } from 'node:util';
import mongoose from 'mongoose';

/**
 * Passwords admins have changed themselves (from the admin panel), stored as scrypt hashes — never in plain text.
 *
 * An account's password comes from its ADMIN_PASSWORD… setting until the admin changes it here. The record also keeps
 * a hash of the setting as it was at that moment: if the setting is later changed (e.g. on Vercel, to reset a
 * forgotten password), the record no longer matches and the new setting is the password again.
 */
const Credential = mongoose.model(
  'AdminCredential',
  new mongoose.Schema(
    {
      _id: String, // username, lower-case
      hash: { type: String, required: true }, // the changed password
      settingHash: { type: String, required: true }, // the ADMIN_PASSWORD… setting when it was changed
    },
    { timestamps: true },
  ),
);

const scrypt = promisify(crypto.scrypt);
const KEY_BYTES = 64;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(password), salt, KEY_BYTES);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [kind, saltHex, keyHex] = String(stored).split('$');
  if (kind !== 'scrypt' || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const key = await scrypt(String(password), Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(key, expected);
}

/** A hash to compare against when no account matched, so a wrong username takes as long as a wrong password. */
export const DUMMY_HASH = await hashPassword(crypto.randomBytes(16).toString('hex'));

// Whether a record's settingHash still matches the account's setting, remembered so each request doesn't re-run scrypt.
const settingMatches = new Map();
async function settingUnchanged(record, setting) {
  const key = `${record.settingHash}\n${setting}`;
  if (!settingMatches.has(key)) settingMatches.set(key, await verifyPassword(setting, record.settingHash));
  return settingMatches.get(key);
}

/**
 * The account's password in force: `{ changed: false }` (its setting) or `{ changed: true, hash }` (changed here).
 * `stamp` changes whenever the password does; sessions are tied to it.
 */
export async function currentPassword(account) {
  const record = await Credential.findById(account.username.toLowerCase()).lean();
  if (record && (await settingUnchanged(record, account.password))) return { changed: true, hash: record.hash, stamp: record.hash };
  return { changed: false, stamp: account.password };
}

export async function savePassword(account, newPassword) {
  const [hash, settingHash] = await Promise.all([hashPassword(newPassword), hashPassword(account.password)]);
  await Credential.findOneAndUpdate({ _id: account.username.toLowerCase() }, { $set: { hash, settingHash } }, { upsert: true });
  return hash;
}
