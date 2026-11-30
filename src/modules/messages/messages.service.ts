import fs from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import { ApiError } from '../../common/errors/ApiError';
import { escapeRegex, paged } from '../../common/utils/http';
import { CV_DIR } from '../media/upload';
import { Message } from './message.model';
import { messageCreated, type MessageLike } from '../email/notifications';
import { FORM_ALIASES, formSchemas, type listMessagesSchema, type updateMessageSchema } from './messages.schema';

export async function submit(form: string, body: unknown, cv?: Express.Multer.File) {
  const kind = FORM_ALIASES[form];
  if (!kind) {
    if (cv) await fs.rm(cv.path, { force: true });
    throw ApiError.notFound(`Unknown form "${form}"`);
  }
  try {
    const data = formSchemas[kind].parse(body);
    if (kind === 'job' && !cv) throw ApiError.badRequest('CV file is required');

    if (kind === 'newsletter') {
      // Subscribing twice is not an error for the visitor.
      const r = await Message.updateOne({ kind, email: data.email }, { $setOnInsert: { kind, email: data.email, status: 'new' } }, { upsert: true });
      // Welcome / team notification only for a new subscriber, not on every repeat signup.
      if (!r.upsertedId) return { ok: true, notified: true };
      const { notified } = await messageCreated({ id: String(r.upsertedId), kind, email: data.email });
      return { ok: true, notified };
    }
    const doc = await Message.create({
      kind,
      ...data,
      ...(cv ? { cv: { fileName: cv.originalname, storedAs: path.basename(cv.path), size: cv.size, mimeType: cv.mimetype } } : {}),
    });
    const { notified } = await messageCreated({ ...(doc.toObject() as unknown as MessageLike), id: String(doc._id) });
    return { ok: true, notified };
  } catch (e) {
    if (cv) await fs.rm(cv.path, { force: true }); // don't keep files for rejected submissions
    throw e;
  }
}

export async function list(q: z.infer<typeof listMessagesSchema>) {
  const filter: Record<string, unknown> = {};
  if (q.kind) filter.kind = q.kind;
  if (q.status) filter.status = q.status;
  else if (q.archived === 'true') filter.status = 'archived';
  else if (q.archived === 'false') filter.status = { $ne: 'archived' };
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ fullName: rx }, { email: rx }, { company: rx }, { subject: rx }, { position: rx }];
  }
  const [items, total, byKind, unread] = await Promise.all([
    Message.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit),
    Message.countDocuments(filter),
    Message.aggregate<{ _id: string; n: number }>([{ $match: { status: { $ne: 'archived' } } }, { $group: { _id: '$kind', n: { $sum: 1 } } }]),
    Message.countDocuments({ status: 'new' }),
  ]);
  return { ...paged(items, total, q.page, q.limit), counts: Object.fromEntries(byKind.map((c) => [c._id, c.n])), unread };
}

export async function get(id: string) {
  const m = await Message.findById(id);
  if (!m) throw ApiError.notFound('Message not found');
  return m;
}

export async function update(id: string, patch: z.infer<typeof updateMessageSchema>) {
  const m = await Message.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true });
  if (!m) throw ApiError.notFound('Message not found');
  return m;
}

export async function remove(id: string) {
  const m = await Message.findByIdAndDelete(id).lean();
  if (!m) throw ApiError.notFound('Message not found');
  if (m.cv?.storedAs) await fs.rm(path.join(CV_DIR, m.cv.storedAs), { force: true });
}

/** Absolute path + original name of an applicant's CV (admins only). */
export async function cvFile(id: string) {
  const m = await Message.findById(id).lean();
  if (!m?.cv?.storedAs) throw ApiError.notFound('No CV attached');
  return { path: path.join(CV_DIR, path.basename(m.cv.storedAs)), name: m.cv.fileName ?? 'cv' };
}

export const exportRows = (kind?: string) => Message.find(kind ? { kind } : {}).sort({ createdAt: -1 }).lean();
