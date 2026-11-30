import { Router } from 'express';
import { authenticate } from '../../common/middleware/auth';
import { loginLimiter } from '../../common/middleware/rateLimit';
import * as c from './auth.controller';

export const authRoutes = Router();

authRoutes.post('/login', loginLimiter, c.login);
authRoutes.get('/me', authenticate, c.me);
authRoutes.patch('/password', authenticate, c.changePassword);
