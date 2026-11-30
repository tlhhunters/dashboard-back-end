import { Router } from 'express';
import mongoose from 'mongoose';
import { authRoutes } from './modules/auth/auth.routes';
import { usersRoutes } from './modules/users/users.routes';
import { contentRoutes } from './modules/content/content.routes';
import { bookingsRoutes } from './modules/bookings/bookings.routes';
import { messagesRoutes } from './modules/messages/messages.routes';
import { mediaRoutes } from './modules/media/media.routes';
import { statsRoutes } from './modules/stats/stats.routes';
import { publicRoutes } from './modules/public/public.routes';
import { emailRoutes } from './modules/email/email.routes';

export const routes = Router();

routes.get('/health', (_req, res) => {
  const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
  res.status(db === 'up' ? 200 : 503).json({ status: db === 'up' ? 'ok' : 'degraded', db, uptime: Math.round(process.uptime()) });
});

// Website (no auth)
routes.use('/public', publicRoutes);

// Dashboard (auth)
routes.use('/auth', authRoutes);
routes.use('/users', usersRoutes);
routes.use('/content', contentRoutes);
routes.use('/bookings', bookingsRoutes);
routes.use('/messages', messagesRoutes);
routes.use('/media', mediaRoutes);
routes.use('/stats', statsRoutes);
routes.use('/email', emailRoutes);
