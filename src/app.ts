import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env, isProd } from './config/env';
import { errorHandler, notFound } from './common/middleware/error';
import { apiLimiter } from './common/middleware/rateLimit';
import { logger } from './common/utils/logger';
import { MEDIA_DIR } from './modules/media/upload';
import { routes } from './routes';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // images are loaded by the site/dashboard origins
  app.use(cors({
    origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGINS.includes(origin)),
    credentials: true,
  }));
  app.use(compression());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' }, quietReqLogger: true }));
  // Content sections (e.g. all site texts) can be large; 5 MB is plenty.
  app.use(express.json({ limit: '5mb' }));

  // Uploaded images (public). CVs live in a separate folder that is never served.
  app.use('/uploads/media', express.static(MEDIA_DIR, { maxAge: isProd ? '30d' : 0, index: false, dotfiles: 'deny' }));

  app.use('/api', apiLimiter, routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
