import mongoose from 'mongoose';
import { config } from './config.js';
import { loadSlots, photosFromLegacy } from './slots.js';

const SITE_ID = 'site';
const HISTORY_LIMIT = 30;

/**
 * One document holds everything the admin panel manages:
 *   data.photos — replacement photos, { "<slot key>": "<url>" }
 *   data.focus  — the home page's "Profiles in focus" section, { heading, profiles }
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

/** Older documents held the whole site's content; keep only their photo changes. */
async function normalise(data, fallbackFocus) {
  const out = { photos: data?.photos ?? photosFromLegacy(data, await loadSlots()) };
  const focus = data?.focus ?? fallbackFocus;
  if (focus) out.focus = focus;
  return out;
}

export async function getContent() {
  let doc = await Content.findById(SITE_ID).lean();
  if (!doc) {
    doc = (await Content.create({ _id: SITE_ID, data: { photos: {} }, version: 1 })).toObject();
  } else if (!doc.data?.photos) {
    // One-time migration from the old full-content document. The old document is kept in History.
    const data = await normalise(doc.data);
    await History.create({ data: doc.data, section: 'migration', version: doc.version, savedBy: 'system' });
    doc = await Content.findOneAndUpdate({ _id: SITE_ID }, { $set: { data }, $inc: { version: 1 } }, { new: true, lean: true });
    console.log(`[db] moved to photos-only content (${Object.keys(data.photos).length} replaced photo(s) kept)`);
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

/** A history entry as current-format data. Snapshots from before "Profiles in focus" existed keep the current section. */
export async function getHistoryData(id, currentFocus) {
  if (!mongoose.isValidObjectId(id)) return null;
  const entry = await History.findById(id).lean();
  return entry ? normalise(entry.data, currentFocus) : null;
}
