import 'dotenv/config';
import { loadEnv } from './config/env.js';
import { createApp } from './app.js';
import { createLogger } from './utils/logger.js';

const logger = createLogger();
let env;
try {
  env = loadEnv();
} catch (err) {
  process.stderr.write(`${err.message}\n`);
  process.exit(1);
}

const { app, ctx } = createApp({ env, logger });

if (!ctx.provider.configured) {
  logger.warn('ai_provider_not_configured', { hint: 'Set AI_API_KEY, AI_BASE_URL and AI_MODEL. AI endpoints will return AI_UNAVAILABLE until then.' });
}

const server = app.listen(env.PORT, () => {
  logger.info('server_started', { port: env.PORT, env: env.NODE_ENV, ai_provider: env.AI_PROVIDER, ai_model: env.AI_MODEL, ai_configured: env.AI_CONFIGURED, serve_frontend: env.SERVE_FRONTEND });
});

const shutdown = (signal) => {
  logger.info('shutdown', { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.error('unhandled_rejection', { message: String(reason?.message ?? reason) }));
