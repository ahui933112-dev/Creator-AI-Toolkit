import { ZodError } from 'zod';
import { AppError, E } from '../utils/errors.js';
import { dbError } from '../utils/db.js';

export function notFoundHandler(req, res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
}

// Final error handler: always the {error:{code,message,details?}} envelope. Never leaks stacks or internals.
export function createErrorHandler(logger) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    let appErr;
    if (err instanceof AppError) appErr = err;
    else if (err instanceof ZodError) {
      appErr = E.validation('Invalid request', err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
    } else if (err?.type === 'entity.parse.failed') appErr = E.validation('Request body is not valid JSON');
    else if (err?.type === 'entity.too.large') appErr = E.validation('Request body is too large');
    else if (err?.code === 'ORIGIN_NOT_ALLOWED') appErr = E.forbidden('Origin not allowed');
    else if (err && typeof err === 'object' && ('code' in err || 'details' in err) && 'message' in err && !(err instanceof TypeError)) appErr = dbError(err);
    else appErr = E.internal();

    if (appErr.status >= 500) {
      logger.error('request_failed', {
        code: appErr.code, method: req.method, path: req.path, userId: req.user?.id, upstream_status: err?.upstreamStatus,
        cause: appErr.cause?.message ?? err?.message, stack: process.env.NODE_ENV === 'production' ? undefined : err?.stack,
      });
    }
    if (res.headersSent) return;
    const error = { code: appErr.code, message: appErr.status >= 500 && appErr.code === 'INTERNAL' ? 'Internal server error' : appErr.message };
    if (appErr.details !== undefined) error.details = appErr.details;
    res.status(appErr.status).json({ error });
  };
}
