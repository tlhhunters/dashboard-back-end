import type { z } from 'zod';
import { ApiError } from '../../common/errors/ApiError';
import { escapeRegex, makeReference, paged } from '../../common/utils/http';
import { getPublished } from '../content/content.service';
import { Booking } from './booking.model';
import { bookingCreated, bookingStatusChanged, type BookingLike } from '../email/notifications';
import type { createBookingSchema, listBookingsSchema, updateBookingSchema } from './bookings.schema';

interface BookingSettings {
  dayStart: string;
  dayEnd: string;
  slotMinutes: number;
  durations: number[];
  platforms: Record<'teams' | 'zoom' | 'meet', boolean>;
  inPerson: boolean;
  workingDays: number[];
}

const DEFAULTS: BookingSettings = {
  dayStart: '09:00', dayEnd: '16:30', slotMinutes: 30, durations: [30, 60],
  platforms: { teams: true, zoom: true, meet: true }, inPerson: true, workingDays: [1, 2, 3, 4, 5],
};

const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
const toTime = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
/** Today's date in the Gulf (UTC+4), where the company works. */
const gulfToday = () => new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 10);

async function settings(): Promise<BookingSettings> {
  const content = await getPublished();
  return { ...DEFAULTS, ...((content.booking as Partial<BookingSettings>) ?? {}) };
}

/** Time slots for a day, with the ones already booked (for that consultant, or anyone) marked unavailable. */
export async function getSlots(date: string, consultantId?: string) {
  const s = await settings();
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (Number.isNaN(weekday)) throw ApiError.badRequest('Invalid date');
  if (date < gulfToday() || !s.workingDays.includes(weekday)) return [];

  const busy = await busyIntervals(date, consultantId);
  const slots: { time: string; available: boolean }[] = [];
  for (let m = toMin(s.dayStart); m <= toMin(s.dayEnd); m += Math.max(5, s.slotMinutes)) {
    slots.push({ time: toTime(m), available: !busy.some(([a, b]) => m >= a && m < b) });
  }
  return slots;
}

/** [start, end) minutes already booked that day — a 60-min meeting blocks every slot it covers. */
async function busyIntervals(date: string, consultantId?: string) {
  const filter: Record<string, unknown> = { date, status: { $ne: 'cancelled' } };
  if (consultantId && consultantId !== 'any') filter.consultantId = consultantId;
  const booked = await Booking.find(filter).select('time duration').lean();
  return booked.map((b) => [toMin(b.time), toMin(b.time) + b.duration] as const);
}

export async function create(input: z.infer<typeof createBookingSchema>) {
  const s = await settings();
  if (!s.durations.includes(input.duration)) throw ApiError.badRequest('This duration is not offered');
  if (input.mode === 'in-person' && !s.inPerson) throw ApiError.badRequest('In-person meetings are not available');
  if (input.mode === 'online' && input.platform && !s.platforms[input.platform]) throw ApiError.badRequest('This platform is not available');

  const slot = (await getSlots(input.date, input.consultantId)).find((x) => x.time === input.time);
  if (!slot) throw ApiError.badRequest('This time is not available');
  const start = toMin(input.time);
  const overlaps = (await busyIntervals(input.date, input.consultantId)).some(([a, b]) => start < b && start + input.duration > a);
  if (!slot.available || overlaps) throw ApiError.conflict('This time was just booked — please pick another slot');

  const booking = await Booking.create({
    reference: makeReference(),
    serviceSlug: input.serviceSlug,
    consultantId: input.consultantId,
    mode: input.mode,
    platform: input.mode === 'online' ? input.platform : null,
    duration: input.duration,
    date: input.date,
    time: input.time,
    ...input.details,
  });
  const { notified } = await bookingCreated(booking.toObject() as unknown as BookingLike);
  // `notified`: the team is emailed by the server, so the website doesn't need its own email fallback.
  return { reference: booking.reference, notified };
}

export async function list(q: z.infer<typeof listBookingsSchema>) {
  const filter: Record<string, unknown> = {};
  if (q.status) filter.status = q.status;
  if (q.from || q.to) filter.date = { ...(q.from ? { $gte: q.from } : {}), ...(q.to ? { $lte: q.to } : {}) };
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ fullName: rx }, { company: rx }, { email: rx }, { reference: rx }];
  }
  const [items, total, counts] = await Promise.all([
    Booking.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit),
    Booking.countDocuments(filter),
    Booking.aggregate<{ _id: string; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  return { ...paged(items, total, q.page, q.limit), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) };
}

export async function get(id: string) {
  const b = await Booking.findById(id);
  if (!b) throw ApiError.notFound('Booking not found');
  return b;
}

export async function update(id: string, patch: z.infer<typeof updateBookingSchema>) {
  const before = await Booking.findById(id).select('status').lean();
  if (!before) throw ApiError.notFound('Booking not found');
  const b = await Booking.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true });
  if (!b) throw ApiError.notFound('Booking not found');
  // Confirmed / cancelled → the client gets an email (if enabled in Settings › Emails).
  const { clientEmailed } = patch.status ? await bookingStatusChanged(b.toObject() as unknown as BookingLike, before.status) : { clientEmailed: false };
  return { booking: b, clientEmailed };
}

export async function remove(id: string) {
  const r = await Booking.findByIdAndDelete(id);
  if (!r) throw ApiError.notFound('Booking not found');
}

export const exportRows = () => Booking.find().sort({ createdAt: -1 }).lean();
