import { Router } from 'express';
import { authenticate, requireRole } from '../../common/middleware/auth';
import * as c from './bookings.controller';

/** Dashboard: /api/bookings */
export const bookingsRoutes = Router();
bookingsRoutes.use(authenticate);

bookingsRoutes.get('/', c.list);
bookingsRoutes.get('/export.csv', c.exportCsv);
bookingsRoutes.get('/:id', c.get);
bookingsRoutes.patch('/:id', requireRole('editor'), c.update);
bookingsRoutes.post('/:id/reply', requireRole('editor'), c.reply);
bookingsRoutes.delete('/:id', requireRole('owner'), c.remove);
