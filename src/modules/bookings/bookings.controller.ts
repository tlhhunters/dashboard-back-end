import type { Request, Response } from 'express';
import { z } from 'zod';
import { objectId, toCsv } from '../../common/utils/http';
import { createBookingSchema, listBookingsSchema, updateBookingSchema } from './bookings.schema';
import * as service from './bookings.service';
import { replySchema } from '../email/reply.schema';
import { sendReply } from '../email/notifications';

/* Public (website) */

export async function create(req: Request, res: Response) {
  res.status(201).json(await service.create(createBookingSchema.parse(req.body)));
}

export async function slots(req: Request, res: Response) {
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(req.params.date);
  const consultantId = z.string().max(40).optional().parse(req.query.consultantId);
  res.json(await service.getSlots(date, consultantId));
}

/* Admin (dashboard) */

export async function list(req: Request, res: Response) {
  res.json(await service.list(listBookingsSchema.parse(req.query)));
}

export async function get(req: Request, res: Response) {
  res.json({ booking: await service.get(objectId.parse(req.params.id)) });
}

export async function update(req: Request, res: Response) {
  res.json(await service.update(objectId.parse(req.params.id), updateBookingSchema.parse(req.body)));
}

export async function remove(req: Request, res: Response) {
  await service.remove(objectId.parse(req.params.id));
  res.status(204).end();
}

export async function exportCsv(_req: Request, res: Response) {
  const rows = await service.exportRows();
  const cols = ['reference', 'status', 'date', 'time', 'duration', 'mode', 'platform', 'serviceSlug', 'consultantId', 'fullName', 'company', 'jobTitle', 'email', 'countryCode', 'phone', 'companySize', 'language', 'challenge', 'notes', 'createdAt'];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="bookings.csv"');
  res.send(toCsv(rows as unknown as Record<string, unknown>[], cols));
}

/** Reply to the client by email from the dashboard. */
export async function reply(req: Request, res: Response) {
  const b = await service.get(objectId.parse(req.params.id));
  const r = replySchema.parse(req.body);
  const status = await sendReply({ to: b.email, ...r, ref: b.reference, by: req.user!.name });
  if (status === 'failed') return void res.status(502).json({ error: { code: 'EMAIL_FAILED', message: 'The email could not be sent — check Settings › Emails › log' } });
  res.json({ status });
}
