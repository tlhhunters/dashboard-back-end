import { z } from 'zod';
import { paginationSchema } from '../../common/utils/http';
import { BOOKING_STATUSES } from './booking.model';

const PHONE = /^[0-9\s-]{6,15}$/;

/** Mirrors the website's booking form (hunters/src/features/forms/schemas.ts + BookingRequest). */
export const createBookingSchema = z.object({
  serviceSlug: z.string().min(1),
  consultantId: z.string().min(1).default('any'),
  mode: z.enum(['online', 'in-person']),
  platform: z.enum(['teams', 'zoom', 'meet']).nullable().default(null),
  duration: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  details: z.object({
    fullName: z.string().trim().min(2).max(120),
    company: z.string().trim().min(1).max(160),
    jobTitle: z.string().trim().min(1).max(120),
    email: z.string().trim().email(),
    countryCode: z.string().min(1).max(6),
    phone: z.string().trim().regex(PHONE),
    companySize: z.string().min(1).max(20),
    challenge: z.string().trim().min(20).max(4000),
    language: z.enum(['ar', 'en']),
  }),
});

export const listBookingsSchema = paginationSchema.extend({
  status: z.enum(BOOKING_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const updateBookingSchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional(),
  notes: z.string().max(4000).optional(),
});
