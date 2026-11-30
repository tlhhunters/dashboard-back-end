import { Router, type Request, type Response } from 'express';
import { authenticate } from '../../common/middleware/auth';
import { Booking } from '../bookings/booking.model';
import { Message } from '../messages/message.model';
import { getState } from '../content/content.service';

/** Dashboard overview numbers in one request: /api/stats/overview */
export const statsRoutes = Router();
statsRoutes.use(authenticate);

statsRoutes.get('/overview', async (_req: Request, res: Response) => {
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - 13);
  const today = new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 10);

  const perDay = (model: typeof Booking | typeof Message) =>
    (model as typeof Booking).aggregate<{ _id: string; n: number }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+04:00' } }, n: { $sum: 1 } } },
    ]);

  const [bTotal, bNew, mTotal, mUnread, upcoming, bDaily, mDaily, content] = await Promise.all([
    Booking.countDocuments(),
    Booking.countDocuments({ status: 'new' }),
    Message.countDocuments(),
    Message.countDocuments({ status: 'new' }),
    Booking.find({ date: { $gte: today }, status: { $ne: 'cancelled' } }).sort({ date: 1, time: 1 }).limit(5),
    perDay(Booking),
    perDay(Message),
    getState(),
  ]);

  const daily = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10);
    const n = (bDaily.find((x) => x._id === d)?.n ?? 0) + (mDaily.find((x) => x._id === d)?.n ?? 0);
    return { date: d, count: n };
  });

  res.json({
    bookings: { total: bTotal, new: bNew, upcoming },
    messages: { total: mTotal, unread: mUnread },
    content: { changed: content.changed, missing: content.missing },
    daily,
  });
});
