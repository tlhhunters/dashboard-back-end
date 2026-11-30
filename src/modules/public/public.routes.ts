import { Router, type Request, type Response } from 'express';
import { ApiError } from '../../common/errors/ApiError';
import { formLimiter } from '../../common/middleware/rateLimit';
import * as bookings from '../bookings/bookings.controller';
import * as messages from '../messages/messages.controller';
import { getPublished } from '../content/content.service';
import { isSectionKey } from '../content/content.keys';
import { cvUpload } from '../media/upload';

/**
 * What the public website calls — no authentication.
 * Only PUBLISHED content is exposed; drafts never leave the dashboard.
 */
export const publicRoutes = Router();

publicRoutes.get('/content', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache'); // revalidate every time (ETag → 304), so a publish shows up immediately
  res.json(await getPublished());
});

publicRoutes.get('/content/:key', async (req: Request, res: Response) => {
  const key = String(req.params.key);
  const content = await getPublished();
  if (!isSectionKey(key) || !(key in content)) throw ApiError.notFound(`Unknown section "${key}"`);
  res.setHeader('Cache-Control', 'no-cache'); // revalidate every time (ETag → 304), so a publish shows up immediately
  res.json(content[key]);
});

publicRoutes.get('/slots/:date', bookings.slots);
publicRoutes.post('/bookings', formLimiter, bookings.create);

// JSON for most forms; multipart (field "cv") for job applications.
publicRoutes.post('/forms/:form', formLimiter, cvUpload.single('cv'), messages.submit);
