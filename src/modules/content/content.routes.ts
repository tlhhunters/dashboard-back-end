import { Router } from 'express';
import { authenticate, requireRole } from '../../common/middleware/auth';
import * as c from './content.controller';

export const contentRoutes = Router();
contentRoutes.use(authenticate);

// Read: any signed-in member
contentRoutes.get('/', c.state);
contentRoutes.get('/releases', c.releases);
contentRoutes.get('/sections/:key', c.getSection);

// Write: editors and owners
contentRoutes.put('/sections/:key', requireRole('editor'), c.saveDraft);
contentRoutes.post('/import', requireRole('editor'), c.importDrafts);
contentRoutes.post('/publish', requireRole('editor'), c.publish);
contentRoutes.post('/discard', requireRole('editor'), c.discard);
contentRoutes.post('/releases/:id/restore', requireRole('editor'), c.restore);
