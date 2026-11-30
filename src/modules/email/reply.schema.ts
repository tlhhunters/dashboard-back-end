import { z } from 'zod';

export const replySchema = z.object({
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(10_000),
  lang: z.enum(['ar', 'en']).default('ar'),
});
