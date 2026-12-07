export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export const E = {
  validation: (message = 'Invalid request', details) => new AppError(400, 'VALIDATION_ERROR', message, details),
  unauthenticated: (message = 'Authentication required') => new AppError(401, 'UNAUTHENTICATED', message),
  forbidden: (message = 'You do not have access to this resource') => new AppError(403, 'FORBIDDEN', message),
  suspended: () => new AppError(403, 'SUSPENDED', 'This account has been suspended'),
  notFound: (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found`),
  conflict: (message = 'Record already exists') => new AppError(409, 'CONFLICT', message),
  duplicateRequest: (message = 'This request is already being processed') => new AppError(409, 'DUPLICATE_REQUEST', message),
  insufficientCredits: (required, balance) =>
    new AppError(402, 'INSUFFICIENT_CREDITS', 'Not enough credits for this request', { required, balance }),
  planLocked: (feature, required_plan) =>
    new AppError(403, 'PLAN_FEATURE_LOCKED', `This feature is not available on your current plan`, { feature, required_plan }),
  planLimit: (limit, max) =>
    new AppError(403, 'PLAN_LIMIT', `Your plan limit was reached (${limit}: ${max})`, { limit, max }),
  rateLimited: () => new AppError(429, 'RATE_LIMITED', 'Too many requests. Please slow down and try again shortly.'),
  maintenance: (message) => new AppError(503, 'MAINTENANCE', message || 'The service is under maintenance. Please try again later.'),
  aiUnavailable: (message = 'AI provider is not configured') => new AppError(503, 'AI_UNAVAILABLE', message),
  internal: (message = 'Internal server error') => new AppError(500, 'INTERNAL', message),
};
