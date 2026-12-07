import mongoose from 'mongoose';
import { config } from './config.js';
import { isCurrent, upgrade } from './profiles.js';

const SITE_ID = 'site';
const HISTORY_LIMIT = 30;

/**
 * One document holds everything the admin panel manages:
 *   data.photos   — replacement page photos, { "<slot key>": "<url>" }
 *   data.profiles — every profile on the site, in order
 *   data.focus    — the home page's "Profiles in focus": { heading, slugs: [ids of up to 6 profiles] }
 * See profiles.js for how older shapes are converted.
 */
const Content = mongoose.model(
  'Content',
  new mongoose.Schema(
    { _id: String, data: { type: mongoose.Schema.Types.Mixed, required: true }, version: { type: Number, default: 1 } },
    { timestamps: true, minimize: false },
  ),
);

/** Snapshots taken before every save, so an admin can roll back a mistake. */
const History = mongoose.model(
  'ContentHistory',
  new mongoose.Schema(
    { data: { type: mongoose.Schema.Types.Mixed, required: true }, section: String, version: Number, savedBy: String },
    { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
  ),
);

export async function connectDb() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(config.dbUri, { dbName: config.dbName, serverSelectionTimeoutMS: 15000 });
  console.log(`[db] connected (database "${config.dbName}")`);
}

export async function getContent() {
  let doc = await Content.findById(SITE_ID).lean();
  if (!doc) {
    try {
      doc = (await Content.create({ _id: SITE_ID, data: await upgrade({ photos: {} }), version: 1 })).toObject();
    } catch (err) {
      if (err?.code !== 11000) throw err;
      doc = await Content.findById(SITE_ID).lean(); // another request (or serverless instance) created it first
    }
  } else if (!isCurrent(doc.data)) {
    // One-time conversion of an older document (e.g. profiles still in the code). The old document is kept in History.
    const data = await upgrade(doc.data);
    await History.create({ data: doc.data, section: 'migration', version: doc.version, savedBy: 'system' });
    doc = await Content.findOneAndUpdate({ _id: SITE_ID }, { $set: { data }, $inc: { version: 1 } }, { new: true, lean: true });
    console.log(`[db] content converted: ${data.profiles.length} profile(s), ${data.focus.slugs.length} in focus`);
  }
  return doc;
}

/**
 * Replace parts of the document, e.g. { photos } or { focus }; other parts are kept.
 * `expectedVersion` gives optimistic locking so two open admin tabs can't silently overwrite each other.
 */
export async function saveData({ patch, expectedVersion, savedBy, section }) {
  const current = await getContent();
  if (expectedVersion != null && expectedVersion !== current.version) {
    const err = new Error('Content was changed elsewhere. Reload to get the latest version, then reapply your edit.');
    err.status = 409;
    throw err;
  }
  await History.create({ data: current.data, section, version: current.version, savedBy });
  const updated = await Content.findOneAndUpdate(
    { _id: SITE_ID, version: current.version },
    { $set: { data: { ...current.data, ...patch } }, $inc: { version: 1 } },
    { new: true, lean: true },
  );
  if (!updated) {
    const err = new Error('Content was changed elsewhere. Reload and try again.');
    err.status = 409;
    throw err;
  }
  const stale = await History.find({}, { _id: 1 }).sort({ createdAt: -1 }).skip(HISTORY_LIMIT).lean();
  if (stale.length) await History.deleteMany({ _id: { $in: stale.map((s) => s._id) } });
  return updated;
}

export async function listHistory() {
  return History.find({}, { section: 1, version: 1, savedBy: 1, createdAt: 1 }).sort({ createdAt: -1 }).lean();
}

/** A history entry as current-format data. Parts a snapshot doesn't have (saved before they existed) keep their current value. */
export async function getHistoryData(id, currentData) {
  if (!mongoose.isValidObjectId(id)) return null;
  const entry = await History.findById(id).lean();
  return entry ? upgrade(entry.data, currentData) : null;
}
