import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from './config.js';

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_EDGE = 2400;
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) cb(null, true);
    else cb(Object.assign(new Error('Upload a JPG, PNG, WebP, AVIF or GIF image.'), { status: 400 }));
  },
}).single('image');

/**
 * Re-encode every upload with sharp: this validates it really is an image, strips metadata
 * (e.g. GPS location in phone photos), caps the size and converts to WebP.
 */
export async function processUpload(file) {
  // Loaded on first upload, so a problem with the image library can't take the whole API down.
  const { default: sharp } = await import('sharp');
  let pipeline;
  try {
    pipeline = sharp(file.buffer, { failOn: 'error' }).rotate();
    const meta = await pipeline.metadata();
    if (!meta.width || !meta.height) throw new Error('not an image');
  } catch {
    throw Object.assign(new Error('That file could not be read as an image.'), { status: 400 });
  }
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.webp`;
  const { data, info } = await pipeline
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const url = await store(name, data);
  return { url, width: info.width, height: info.height, bytes: info.size };
}

/**
 * Saves an image and returns the URL to store: a Vercel Blob URL when BLOB_READ_WRITE_TOKEN is set
 * (always on Vercel), otherwise "/uploads/<name>" on this machine's disk.
 */
export async function store(name, data) {
  if (!config.blobToken && config.onVercel) {
    // Vercel's disk is read-only: uploads need a Blob store connected to the project.
    throw Object.assign(new Error('Photo uploads are not set up yet: connect a Vercel Blob store (BLOB_READ_WRITE_TOKEN) and redeploy.'), { status: 503 });
  }
  if (config.blobToken) {
    const { put } = await import('@vercel/blob');
    const blob = await put(`uploads/${name}`, data, {
      access: 'public',
      contentType: 'image/webp',
      token: config.blobToken,
      addRandomSuffix: false,
      cacheControlMaxAge: 365 * 24 * 60 * 60,
    });
    return blob.url;
  }
  await fs.promises.writeFile(path.join(config.uploadsDir, name), data);
  return `/uploads/${name}`;
}
