import rateLimit from 'express-rate-limit';
import { E } from '../utils/errors.js';

const handler = (req, res, next) => next(E.rateLimited());

export function globalLimiter(env) {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler,
  });
}

// Per-user limiter for the expensive AI endpoints. Must run AFTER requireAuth.
export function aiLimiter(env) {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.AI_RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => `user:${req.user?.id ?? 'anonymous'}`,
    handler,
  });
}
