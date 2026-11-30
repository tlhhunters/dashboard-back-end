import { Router } from 'express';
import { authenticate, requireRole } from '../../common/middleware/auth';
import * as c from './media.controller';
import { imageUpload } from './upload';

/** Dashboard: /api/media — upload with multipart field "files" (up to 20 images, 10 MB each). */
export const mediaRoutes = Router();
mediaRoutes.use(authenticate);

mediaRoutes.get('/', c.list);
mediaRoutes.post('/', requireRole('editor'), imageUpload.array('files', 20), c.upload);
mediaRoutes.patch('/:id', requireRole('editor'), c.update);
mediaRoutes.delete('/:id', requireRole('editor'), c.remove);
