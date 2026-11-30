import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../common/middleware/auth';
import { EmailLog, emailStatus, sendEmail, verifyTransport } from './mailer';
import { layout, p } from './templates';
import { getPublishedSections } from '../content/content.service';
import { env } from '../../config/env';

/** Dashboard: /api/email */
export const emailRoutes = Router();
emailRoutes.use(authenticate);

emailRoutes.get('/status', (_req: Request, res: Response) => {
  res.json(emailStatus());
});

emailRoutes.get('/log', async (req: Request, res: Response) => {
  // ?ref= narrows to one booking/message (e.g. the replies sent to it).
  const ref = z.string().max(60).optional().parse(req.query.ref);
  const kind = z.string().max(60).optional().parse(req.query.kind);
  res.json({ items: await EmailLog.find({ ...(ref ? { ref } : {}), ...(kind ? { kind } : {}) }).sort({ createdAt: -1 }).limit(50) });
});

/** Checks the mail server login and sends a test email. */
emailRoutes.post('/test', requireRole('owner'), async (req: Request, res: Response) => {
  const { to } = z.object({ to: z.string().trim().email() }).parse(req.body);
  const check = await verifyTransport();
  if (!check.ok) return void res.status(400).json({ error: { code: 'EMAIL_FAILED', message: check.error } });
  const contact = ((await getPublishedSections(['contactInfo'])).contactInfo ?? {}) as { email?: string; phone?: string };
  const status = await sendEmail({
    to, kind: 'test', subject: 'H HUNTERS — test email',
    html: layout({ lang: 'en', title: 'Email is working', footer: { email: contact.email ?? '', phone: contact.phone ?? '', site: env.PUBLIC_SITE_URL },
      body: p('This test was sent from the H HUNTERS dashboard. Booking and form emails will look like this.') }),
    text: 'Email is working. This test was sent from the H HUNTERS dashboard.',
  });
  res.json({ status, ...emailStatus() });
});
