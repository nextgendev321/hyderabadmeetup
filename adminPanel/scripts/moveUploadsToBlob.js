/**
 * One-time move of photos uploaded on this machine (adminPanel/uploads/) to Vercel Blob, so the
 * Vercel deployment can show them. Every "/uploads/<file>" in the saved content is uploaded to Blob
 * and replaced by its Blob URL; the previous content is kept in History.
 *
 *   BLOB_READ_WRITE_TOKEN=<token from Vercel → Storage → your Blob store> npm run move-uploads-to-blob
 *
 * (or put BLOB_READ_WRITE_TOKEN in adminPanel/.env). Safe to run again: only "/uploads/…" paths are touched.
 */
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { config } from '../server/config.js';
import { connectDb, getContent, saveData } from '../server/db.js';
import { store } from '../server/upload.js';

if (!config.blobToken) {
  console.error('Set BLOB_READ_WRITE_TOKEN first (Vercel → Storage → your Blob store → .env.local tab).');
  process.exit(1);
}

await connectDb();
const doc = await getContent();
const json = JSON.stringify(doc.data);
const paths = [...new Set(json.match(/\/uploads\/[\w.-]+/g) ?? [])].filter((p) => json.includes(`"${p}"`));

if (!paths.length) {
  console.log('Nothing to move — no saved content points at /uploads/.');
} else {
  let out = json;
  let moved = 0;
  for (const p of paths) {
    const name = path.basename(p);
    const file = path.join(config.uploadsDir, name);
    if (!fs.existsSync(file)) {
      console.warn(`  missing on disk, left as is: ${p}`);
      continue;
    }
    const url = await store(name, fs.readFileSync(file));
    out = out.split(`"${p}"`).join(JSON.stringify(url));
    moved += 1;
    console.log(`  ${p} → ${url}`);
  }
  if (moved) {
    await saveData({ patch: JSON.parse(out), savedBy: 'move-uploads-to-blob', section: 'uploads-to-blob' });
    console.log(`Done: ${moved} photo(s) now served from Vercel Blob.`);
  }
}
await mongoose.disconnect();
