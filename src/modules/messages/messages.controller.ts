import type { Request, Response } from 'express';
import { z } from 'zod';
import { objectId, toCsv } from '../../common/utils/http';
import { MESSAGE_KINDS } from './message.model';
import { listMessagesSchema, updateMessageSchema } from './messages.schema';
import * as service from './messages.service';
import { replySchema } from '../email/reply.schema';
import { sendReply } from '../email/notifications';

/* Public (website forms) */

export async function submit(req: Request, res: Response) {
  res.status(201).json(await service.submit(String(req.params.form), req.body ?? {}, req.file));
}

/* Admin (dashboard) */

export async function list(req: Request, res: Response) {
  res.json(await service.list(listMessagesSchema.parse(req.query)));
}

export async function get(req: Request, res: Response) {
  res.json({ message: await service.get(objectId.parse(req.params.id)) });
}

export async function update(req: Request, res: Response) {
  res.json({ message: await service.update(objectId.parse(req.params.id), updateMessageSchema.parse(req.body)) });
}

export async function remove(req: Request, res: Response) {
  await service.remove(objectId.parse(req.params.id));
  res.status(204).end();
}

export async function downloadCv(req: Request, res: Response) {
  const file = await service.cvFile(objectId.parse(req.params.id));
  res.download(file.path, file.name);
}

export async function exportCsv(req: Request, res: Response) {
  const kind = z.enum(MESSAGE_KINDS).optional().parse(req.query.kind);
  const rows = await service.exportRows(kind);
  const cols = ['kind', 'status', 'fullName', 'email', 'company', 'phone', 'subject', 'position', 'partnerType', 'website', 'message', 'createdAt'];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${kind ?? 'messages'}.csv"`);
  res.send(toCsv(rows as unknown as Record<string, unknown>[], cols));
}

/** Reply to the sender by email from the dashboard; marks the message as replied when it really went out. */
export async function reply(req: Request, res: Response) {
  const id = objectId.parse(req.params.id);
  const m = await service.get(id);
  const r = replySchema.parse(req.body);
  const status = await sendReply({ to: m.email, ...r, ref: id, by: req.user!.name });
  if (status === 'sent') await service.update(id, { status: 'replied' });
  if (status === 'failed') return void res.status(502).json({ error: { code: 'EMAIL_FAILED', message: 'The email could not be sent — check Settings › Emails › log' } });
  res.json({ status });
}
