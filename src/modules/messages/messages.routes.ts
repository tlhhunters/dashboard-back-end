import { Router } from 'express';
import { authenticate, requireRole } from '../../common/middleware/auth';
import * as c from './messages.controller';

/** Dashboard: /api/messages */
export const messagesRoutes = Router();
messagesRoutes.use(authenticate);

messagesRoutes.get('/', c.list);
messagesRoutes.get('/export.csv', c.exportCsv);
messagesRoutes.get('/:id', c.get);
messagesRoutes.get('/:id/cv', c.downloadCv);
messagesRoutes.patch('/:id', requireRole('editor'), c.update);
messagesRoutes.post('/:id/reply', requireRole('editor'), c.reply);
messagesRoutes.delete('/:id', requireRole('owner'), c.remove);
