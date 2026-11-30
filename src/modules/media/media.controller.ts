import fs from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ApiError } from '../../common/errors/ApiError';
import { objectId } from '../../common/utils/http';
import { getState } from '../content/content.service';
import { Media } from './media.model';
import { MEDIA_DIR } from './upload';

export async function list(_req: Request, res: Response) {
  res.json({ items: await Media.find().sort({ createdAt: -1 }) });
}

export async function upload(req: Request, res: Response) {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) throw ApiError.badRequest('No file uploaded (field name: "files")');
  const items = await Media.insertMany(files.map((f) => ({
    url: `/uploads/media/${f.filename}`,
    storedAs: f.filename,
    originalName: f.originalname,
    mimeType: f.mimetype,
    size: f.size,
    uploadedBy: req.user!.name,
  })));
  res.status(201).json({ items });
}

export async function update(req: Request, res: Response) {
  const { alt } = z.object({ alt: z.string().max(300) }).parse(req.body);
  const m = await Media.findByIdAndUpdate(objectId.parse(req.params.id), { $set: { alt } }, { new: true });
  if (!m) throw ApiError.notFound('File not found');
  res.json({ item: m });
}

/** Refuses to delete an image that a draft or the live site still uses (pass ?force=true to override). */
export async function remove(req: Request, res: Response) {
  const m = await Media.findById(objectId.parse(req.params.id));
  if (!m) throw ApiError.notFound('File not found');
  if (req.query.force !== 'true') {
    const { draft, published } = await getState();
    if (JSON.stringify([draft, published]).includes(`"${m.url}"`)) throw ApiError.conflict('This image is still used on the site');
  }
  await fs.rm(path.join(MEDIA_DIR, path.basename(m.storedAs)), { force: true });
  await m.deleteOne();
  res.status(204).end();
}
