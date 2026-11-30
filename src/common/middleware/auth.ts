import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { ApiError } from '../errors/ApiError';
import { User, type Role } from '../../modules/auth/user.model';

export interface AuthUser { id: string; email: string; name: string; role: Role }

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

/** Role hierarchy: owner > editor > viewer. */
const rank: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };

/** Verifies the Bearer token and loads the (still active) user. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw ApiError.unauthorized();

  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
  } catch {
    throw ApiError.unauthorized('Session expired, please sign in again');
  }

  const user = await User.findById(payload.sub).lean();
  if (!user || !user.active) throw ApiError.unauthorized('Account is disabled');
  // Tokens issued before a password change are rejected.
  if (user.passwordChangedAt && payload.iat && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
    throw ApiError.unauthorized('Session expired, please sign in again');
  }
  req.user = { id: String(user._id), email: user.email, name: user.name, role: user.role };
  next();
};

/** Allows the request when the user's role is at least `min`. Use after `authenticate`. */
export const requireRole = (min: Role): RequestHandler => (req, _res, next) => {
  if (!req.user) throw ApiError.unauthorized();
  if (rank[req.user.role] < rank[min]) throw ApiError.forbidden();
  next();
};
