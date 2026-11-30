import { Router } from 'express';
import { authenticate, requireRole } from '../../common/middleware/auth';
import * as c from './users.controller';

/** Team & roles — owners only. */
export const usersRoutes = Router();
usersRoutes.use(authenticate, requireRole('owner'));

usersRoutes.get('/', c.list);
usersRoutes.post('/', c.create);
usersRoutes.patch('/:id', c.update);
usersRoutes.delete('/:id', c.remove);
