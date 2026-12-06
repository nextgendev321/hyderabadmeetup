import crypto from 'node:crypto';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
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
  let pipeline;
  try {
    pipeline = sharp(file.buffer, { failOn: 'error' }).rotate();
    const meta = await pipeline.metadata();
    if (!meta.width || !meta.height) throw new Error('not an image');
  } catch {
    throw Object.assign(new Error('That file could not be read as an image.'), { status: 400 });
  }
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.webp`;
  const info = await pipeline
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(config.uploadsDir, name));
  return { url: `/uploads/${name}`, width: info.width, height: info.height, bytes: info.size };
}
