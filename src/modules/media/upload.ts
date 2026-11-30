import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../../config/env';
import { ApiError } from '../../common/errors/ApiError';

export const UPLOADS_ROOT = path.resolve(env.UPLOADS_DIR);
/** Public images (served at /uploads/media). */
export const MEDIA_DIR = path.join(UPLOADS_ROOT, 'media');
/** Private CVs — never served statically, only through an authenticated download route. */
export const CV_DIR = path.join(UPLOADS_ROOT, 'cv');
for (const d of [MEDIA_DIR, CV_DIR]) fs.mkdirSync(d, { recursive: true });

/** Random file names: the original name is never used on disk. */
const storage = (dir: string) =>
  multer.diskStorage({
    destination: dir,
    filename: (_req, file, cb) => cb(null, `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  });

// SVG is excluded on purpose: it can carry scripts.
const IMAGE_TYPES: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'image/gif': ['.gif'],
  'image/avif': ['.avif'],
};
const CV_TYPES: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
};

const accept = (types: Record<string, string[]>, label: string): multer.Options['fileFilter'] => (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (types[file.mimetype]?.includes(ext)) cb(null, true);
  else cb(ApiError.badRequest(`Only ${label} files are allowed`));
};

export const imageUpload = multer({ storage: storage(MEDIA_DIR), limits: { fileSize: 10 * 1024 * 1024, files: 20 }, fileFilter: accept(IMAGE_TYPES, 'JPG, PNG, WebP, GIF or AVIF') });
export const cvUpload = multer({ storage: storage(CV_DIR), limits: { fileSize: 5 * 1024 * 1024, files: 1 }, fileFilter: accept(CV_TYPES, 'PDF or Word') });
