import { z } from 'zod';
import { paginationSchema } from '../../common/utils/http';
import { MESSAGE_KINDS, MESSAGE_STATUSES } from './message.model';

const PHONE = /^[0-9\s+-]{6,18}$/;
const email = z.string().trim().email().max(200);
const name = z.string().trim().min(2).max(120);
const message = z.string().trim().min(20).max(5000);

/** One schema per website form (mirrors hunters/src/features/forms/schemas.ts). */
export const formSchemas = {
  contact: z.object({ fullName: name, email, company: z.string().trim().max(160).optional(), subject: z.string().trim().min(2).max(200), message }),
  partner: z.object({ fullName: name, company: z.string().trim().min(1).max(160), email, website: z.string().trim().max(300).optional(), partnerType: z.string().min(1).max(60), message }),
  job: z.object({ fullName: name, email, phone: z.string().trim().regex(PHONE), position: z.string().trim().min(1).max(200), message: z.string().trim().max(5000).optional() }),
  newsletter: z.object({ email }),
} as const;

/** The website posts to these names (see contentApi.submitForm). */
export const FORM_ALIASES: Record<string, keyof typeof formSchemas> = {
  contact: 'contact',
  'partner-applications': 'partner',
  partner: 'partner',
  'job-applications': 'job',
  job: 'job',
  newsletter: 'newsletter',
};

export const listMessagesSchema = paginationSchema.extend({
  kind: z.enum(MESSAGE_KINDS).optional(),
  status: z.enum(MESSAGE_STATUSES).optional(),
  archived: z.enum(['true', 'false']).optional(),
  q: z.string().trim().max(100).optional(),
});

export const updateMessageSchema = z.object({
  status: z.enum(MESSAGE_STATUSES).optional(),
  notes: z.string().max(4000).optional(),
});
