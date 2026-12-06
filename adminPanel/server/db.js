import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { config, ROOT } from './config.js';

const SITE_ID = 'site';
const HISTORY_LIMIT = 30;

/** The whole site's content lives in one document, mirroring the landing page's content shape. */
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

export function loadSeed() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'seed', 'defaultContent.json'), 'utf8'));
}

export async function getContent() {
  let doc = await Content.findById(SITE_ID).lean();
  if (!doc) {
    doc = (await Content.create({ _id: SITE_ID, data: loadSeed(), version: 1 })).toObject();
    console.log('[db] seeded site content from defaults');
  }
  return doc;
}

/**
 * Replace one top-level section (site, home, events, areas, pages) or the whole document.
 * `expectedVersion` gives optimistic locking so two open admin tabs can't silently overwrite each other.
 */
export async function saveContent({ section, value, expectedVersion, savedBy }) {
  const current = await getContent();
  if (expectedVersion != null && expectedVersion !== current.version) {
    const err = new Error('Content was changed elsewhere. Reload to get the latest version, then reapply your edit.');
    err.status = 409;
    throw err;
  }
  await History.create({ data: current.data, section, version: current.version, savedBy });
  const nextData = section ? { ...current.data, [section]: value } : value;
  const updated = await Content.findOneAndUpdate(
    { _id: SITE_ID, version: current.version },
    { $set: { data: nextData }, $inc: { version: 1 } },
    { new: true, lean: true },
  );
  if (!updated) {
    const err = new Error('Content was changed elsewhere. Reload and try again.');
    err.status = 409;
    throw err;
  }
  // Trim old history.
  const stale = await History.find({}, { _id: 1 }).sort({ createdAt: -1 }).skip(HISTORY_LIMIT).lean();
  if (stale.length) await History.deleteMany({ _id: { $in: stale.map((s) => s._id) } });
  return updated;
}

export async function listHistory() {
  return History.find({}, { section: 1, version: 1, savedBy: 1, createdAt: 1 }).sort({ createdAt: -1 }).lean();
}

export async function getHistoryEntry(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return History.findById(id).lean();
}
