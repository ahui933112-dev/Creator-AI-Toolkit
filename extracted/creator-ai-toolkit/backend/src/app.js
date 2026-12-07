import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { globalLimiter } from './middleware/rateLimit.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRouter } from './routes/index.js';
import { createServices } from './services/index.js';
import { createProvider } from './providers/index.js';
import { createServiceClient } from './config/supabase.js';
import { createLogger } from './utils/logger.js';
import { AppError } from './utils/errors.js';

const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend');

const origin = (url) => { try { return new URL(url).origin; } catch { return ''; } };

export function buildCsp(env) {
  const supa = origin(env.SUPABASE_URL);
  const supaWs = supa.replace(/^http/, 'ws');
  return {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
    styleSrc: ["'self'"],
    imgSrc: ["'self'", 'data:'],
    fontSrc: ["'self'"],
    connectSrc: ["'self'", supa, supaWs].filter(Boolean),
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  };
}

/**
 * Express app factory. Dependencies can be injected for tests: createApp({ env, db, provider, logger }).
 */
export function createApp({ env, db = createServiceClient(env), provider = createProvider(env), logger = createLogger({ silent: env.NODE_ENV === 'test' }) }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet({
    contentSecurityPolicy: { useDefaults: false, directives: buildCsp(env) },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'no-referrer' },
  }));

  // CORS allowlist. Same-origin requests (dev server serving the frontend) are always allowed.
  app.use(cors((req, cb) => {
    const reqOrigin = req.headers.origin;
    const sameOrigin = reqOrigin && (() => { try { return new URL(reqOrigin).host === req.headers.host; } catch { return false; } })();
    if (!reqOrigin || sameOrigin || env.CORS_ORIGINS.includes(reqOrigin)) {
      return cb(null, {
        origin: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'], exposedHeaders: ['RateLimit', 'RateLimit-Policy'], maxAge: 600,
      });
    }
    return cb(Object.assign(new AppError(403, 'FORBIDDEN', 'Origin not allowed'), { code: 'FORBIDDEN' }));
  }));

  app.use(compression());
  app.use(express.json({ limit: '200kb' }));

  const services = createServices({ env, db, provider, logger });
  const ctx = { env, db, provider, logger, services };

  app.use('/api', globalLimiter(env), createRouter(ctx));
  app.use('/api', notFoundHandler);

  if (env.SERVE_FRONTEND) {
    // Dev / single-host mode: serve the SPA and its runtime config.
    app.get('/env.js', (req, res) => {
      const cfg = { API_BASE_URL: '', SUPABASE_URL: env.SUPABASE_URL, SUPABASE_ANON_KEY: env.SUPABASE_ANON_KEY };
      res.set('Cache-Control', 'no-store').type('application/javascript')
        .send(`window.__ENV__ = ${JSON.stringify(cfg).replace(/</g, '\\u003c')};\n`);
    });
    app.use(express.static(FRONTEND_DIR, { index: 'index.html', maxAge: env.IS_PROD ? '1h' : 0, dotfiles: 'ignore' }));
    app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'index.html')));
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return { app, ctx };
}
