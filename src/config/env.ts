import { z } from 'zod';

/** All configuration comes from the environment and is validated once at startup. */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DB_URI: z.string().min(1, 'DB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_COST: z.coerce.number().int().min(10).max(15).default(12),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
  TRUST_PROXY: z
    .string()
    .default('false')
    .transform((v) => (v === 'true' ? 1 : v === 'false' ? false : v)),
  UPLOADS_DIR: z.string().default('uploads'),

  // Email. smtp = really send · file = save .eml files to EMAIL_OUTBOX_DIR (preview, nothing sent) · none = off
  EMAIL_PROVIDER: z.enum(['smtp', 'file', 'none']).default('file'),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.string().default('false').transform((v) => v === 'true'),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  /** Sender shown to recipients, e.g. "H HUNTERS <info@h.hunters.ai>" (must be allowed by the SMTP account). */
  EMAIL_FROM: z.string().default(''),
  EMAIL_OUTBOX_DIR: z.string().default('emails-outbox'),
  /** Public website address, used for links inside emails. */
  PUBLIC_SITE_URL: z.string().default('http://localhost:5173'),
});

const parsed = schema
  .refine((e) => e.EMAIL_PROVIDER !== 'smtp' || (e.SMTP_HOST && e.SMTP_USER && e.SMTP_PASS && e.EMAIL_FROM), {
    message: 'EMAIL_PROVIDER=smtp needs SMTP_HOST, SMTP_USER, SMTP_PASS and EMAIL_FROM',
    path: ['EMAIL_PROVIDER'],
  })
  .safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Invalid environment:\n' + parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n'));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
