import rateLimit from 'express-rate-limit';

const message = { error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' } };

/** Sign-in attempts: 10 per 15 minutes per IP. */
export const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message });

/** Public website forms (contact, booking, jobs…): 20 per hour per IP. */
export const formLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message });

/** Everything else: generous global ceiling. */
export const apiLimiter = rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false, message });
