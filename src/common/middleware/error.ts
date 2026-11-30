import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { ApiError } from '../errors/ApiError';
import { isProd } from '../../config/env';
import { logger } from '../utils/logger';

export const notFound: RequestHandler = (req, _res, next) => next(ApiError.notFound(`Route not found: ${req.method} ${req.path}`));

/** Single place that turns every error into a consistent JSON shape: { error: { code, message, details? } }. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let e: ApiError;
  if (err instanceof ApiError) e = err;
  else if (err instanceof ZodError) e = ApiError.badRequest('Validation failed', err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  else if (err instanceof mongoose.Error.CastError) e = ApiError.badRequest(`Invalid ${err.path}`);
  else if (err instanceof mongoose.Error.ValidationError) e = ApiError.badRequest('Validation failed', Object.values(err.errors).map((x) => ({ path: x.path, message: x.message })));
  else if ((err as { code?: number }).code === 11000) e = ApiError.conflict('Already exists');
  else if (err instanceof MulterError) e = ApiError.badRequest(err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message);
  else if ((err as { type?: string }).type === 'entity.too.large') e = new ApiError(413, 'Request body is too large', 'PAYLOAD_TOO_LARGE');
  else if ((err as { type?: string }).type === 'entity.parse.failed') e = ApiError.badRequest('Malformed JSON');
  else e = new ApiError(500, isProd ? 'Something went wrong' : String((err as Error)?.message ?? err), 'INTERNAL');

  if (e.status >= 500) logger.error({ err, path: req.path }, 'Unhandled error');
  res.status(e.status).json({ error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } });
};
