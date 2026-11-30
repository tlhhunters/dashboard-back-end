import fs from 'node:fs/promises';
import path from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer';
import { Schema, model } from 'mongoose';
import { env } from '../../config/env';
import { logger } from '../../common/utils/logger';

/** Every email the system sends (or tries to), for the dashboard's email log. */
const emailLogSchema = new Schema(
  {
    to: { type: String, required: true },
    subject: { type: String, required: true },
    kind: { type: String, required: true }, // e.g. booking.team, booking.client.confirmed
    status: { type: String, enum: ['sent', 'saved', 'failed', 'skipped'], required: true },
    provider: { type: String, required: true },
    ref: String, // booking reference / message id
    error: String,
    file: String, // .eml preview name (file provider)
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { transform: (_d, r: Record<string, unknown>) => { r.id = String(r._id); delete r._id; delete r.__v; return r; } },
  },
);
emailLogSchema.index({ createdAt: -1 });
export const EmailLog = model('EmailLog', emailLogSchema);

export const OUTBOX_DIR = path.resolve(env.EMAIL_OUTBOX_DIR);

let transport: Transporter | null | undefined;
function getTransport(): Transporter | null {
  if (transport !== undefined) return transport;
  if (env.EMAIL_PROVIDER === 'smtp') {
    transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
  } else if (env.EMAIL_PROVIDER === 'file') {
    // Builds the real message (HTML, attachments) without sending it; we save it as a .eml preview.
    transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
  } else transport = null;
  return transport;
}

/** True when emails really leave the server. */
export const emailDelivers = () => env.EMAIL_PROVIDER === 'smtp';

export const emailStatus = () => ({
  provider: env.EMAIL_PROVIDER,
  delivers: emailDelivers(),
  from: env.EMAIL_FROM || null,
  host: env.EMAIL_PROVIDER === 'smtp' ? env.SMTP_HOST : null,
});

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
  kind: string;
  ref?: string;
  replyTo?: string;
  attachments?: Mail.Attachment[];
}

/** Sends one email and records the outcome. Never throws: emails must not break the request that caused them. */
export async function sendEmail(e: Email): Promise<'sent' | 'saved' | 'failed' | 'skipped'> {
  const t = getTransport();
  const base = { to: e.to, subject: e.subject, kind: e.kind, ref: e.ref, provider: env.EMAIL_PROVIDER };
  if (!t || !e.to) {
    await EmailLog.create({ ...base, to: e.to || '—', status: 'skipped' }).catch(() => undefined);
    return 'skipped';
  }
  try {
    const info = await t.sendMail({
      from: env.EMAIL_FROM || 'H HUNTERS <no-reply@localhost>',
      to: e.to,
      replyTo: e.replyTo,
      subject: e.subject,
      html: e.html,
      text: e.text,
      attachments: e.attachments,
    });
    if (env.EMAIL_PROVIDER === 'file') {
      await fs.mkdir(OUTBOX_DIR, { recursive: true });
      const file = `${new Date().toISOString().replace(/[:.]/g, '-')}-${e.kind}.eml`;
      await fs.writeFile(path.join(OUTBOX_DIR, file), (info as unknown as { message: Buffer }).message);
      await EmailLog.create({ ...base, status: 'saved', file });
      return 'saved';
    }
    await EmailLog.create({ ...base, status: 'sent' });
    return 'sent';
  } catch (err) {
    logger.error({ err, kind: e.kind }, 'Email failed');
    await EmailLog.create({ ...base, status: 'failed', error: (err as Error).message }).catch(() => undefined);
    return 'failed';
  }
}

/** Checks the SMTP login (used by the dashboard's "test" button). */
export async function verifyTransport() {
  const t = getTransport();
  if (!t) return { ok: false, error: 'Email is turned off (EMAIL_PROVIDER=none)' };
  if (env.EMAIL_PROVIDER !== 'smtp') return { ok: true };
  try {
    await t.verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
