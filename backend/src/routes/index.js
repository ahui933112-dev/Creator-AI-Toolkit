import { Router } from 'express';
import { asyncHandler } from '../utils/http.js';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { publicController } from '../controllers/public.js';
import { accountController } from '../controllers/account.js';
import { aiController } from '../controllers/ai.js';
import { projectsController } from '../controllers/projects.js';
import { adminController } from '../controllers/admin.js';
import { titlesBody, hooksBody, storyBody, seriesBody, estimateQuery } from '../validators/ai.js';
import { projectCreate, projectUpdate, projectListQuery, historyQuery, creditHistoryQuery, meUpdate } from '../validators/projects.js';
import * as A from '../validators/admin.js';
import { z } from 'zod';
import { idParam, pagination } from '../validators/common.js';

const z_planId = z.object({ id: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/) });

const w = (fn) => asyncHandler(fn);

export function createRouter(ctx) {
  const { env, services } = ctx;
  const { requireAuth, optionalAuth, requireAdmin } = createAuthMiddleware(ctx);
  const pub = publicController(ctx);
  const account = accountController(ctx);
  const ai = aiController(ctx);
  const projects = projectsController(ctx);
  const admin = adminController(ctx);
  const r = Router();

  // ---- public ----
  r.get('/health', pub.health);
  r.get('/meta', pub.meta);
  r.get('/plans', w(pub.plans));
  r.get('/genres', optionalAuth, w(pub.genres));

  // ---- authenticated ----
  r.get('/story-presets', requireAuth, w(pub.storyPresets));
  r.get('/me', requireAuth, w(account.me));
  r.patch('/me', requireAuth, validate({ body: meUpdate }), w(account.updateMe));
  r.get('/dashboard', requireAuth, w(account.dashboard));

  r.get('/credits', requireAuth, w(account.credits));
  r.get('/credits/estimate', requireAuth, validate({ query: estimateQuery }), w(account.estimate));
  r.get('/credits/history', requireAuth, validate({ query: creditHistoryQuery }), w(account.creditHistory));
  r.get('/subscription', requireAuth, w(account.subscription));
  r.get('/history', requireAuth, validate({ query: historyQuery }), w(account.history));
  r.get('/history/:id', requireAuth, validate({ params: idParam }), w(account.historyOne));

  // ---- AI generation (auth -> per-user limiter -> validation) ----
  const gen = [requireAuth, aiLimiter(env)];
  r.post('/ai/titles', ...gen, validate({ body: titlesBody }), w(ai.titles));
  r.post('/ai/hooks', ...gen, validate({ body: hooksBody }), w(ai.hooks));
  r.post('/ai/story-ideas', ...gen, validate({ body: storyBody }), w(ai.storyIdeas));
  r.post('/ai/series', ...gen, validate({ body: seriesBody }), w(ai.series));

  // ---- projects / library ----
  r.get('/projects', requireAuth, validate({ query: projectListQuery }), w(projects.list));
  r.post('/projects', requireAuth, validate({ body: projectCreate }), w(projects.create));
  r.get('/projects/:id', requireAuth, validate({ params: idParam }), w(projects.get));
  r.patch('/projects/:id', requireAuth, validate({ params: idParam, body: projectUpdate }), w(projects.update));
  r.delete('/projects/:id', requireAuth, validate({ params: idParam }), w(projects.remove));
  r.post('/projects/:id/duplicate', requireAuth, validate({ params: idParam }), w(projects.duplicate));
  r.put('/projects/:id/favorite', requireAuth, validate({ params: idParam }), w(projects.favorite));
  r.delete('/projects/:id/favorite', requireAuth, validate({ params: idParam }), w(projects.unfavorite));

  // ---- admin ----
  const ar = Router();
  ar.use(requireAuth, requireAdmin);
  ar.get('/stats', w(admin.stats));

  ar.get('/genres', validate({ query: A.listQuery }), w(admin.genres.list));
  ar.post('/genres', validate({ body: A.genreCreate }), w(admin.genres.create));
  ar.patch('/genres/:id', validate({ params: idParam, body: A.genreUpdate }), w(admin.genres.update));
  ar.delete('/genres/:id', validate({ params: idParam }), w(admin.genres.remove));

  ar.get('/subgenres', validate({ query: A.listQuery }), w(admin.subgenres.list));
  ar.post('/subgenres', validate({ body: A.subgenreCreate }), w(admin.subgenres.create));
  ar.patch('/subgenres/:id', validate({ params: idParam, body: A.subgenreUpdate }), w(admin.subgenres.update));
  ar.delete('/subgenres/:id', validate({ params: idParam }), w(admin.subgenres.remove));

  ar.get('/story-presets', validate({ query: A.listQuery }), w(admin.presets.list));
  ar.post('/story-presets', validate({ body: A.presetCreate }), w(admin.presets.create));
  ar.patch('/story-presets/:id', validate({ params: idParam, body: A.presetUpdate }), w(admin.presets.update));
  ar.delete('/story-presets/:id', validate({ params: idParam }), w(admin.presets.remove));

  ar.get('/users', validate({ query: A.listQuery }), w(admin.users));
  ar.patch('/users/:id', validate({ params: idParam, body: A.userUpdate }), w(admin.updateUser));
  ar.post('/users/:id/credits', validate({ params: idParam, body: A.creditAdjust }), w(admin.adjustCredits));
  ar.get('/users/:id/credits', validate({ params: idParam, query: pagination }), w(admin.userCredits));
  ar.put('/users/:id/subscription', validate({ params: idParam, body: A.assignPlan }), w(admin.assignPlan));
  ar.get('/subscriptions', validate({ query: A.listQuery }), w(admin.subscriptions));

  ar.get('/plans', w(admin.plans));
  ar.patch('/plans/:id', validate({ params: z_planId, body: A.planUpdate }), w(admin.updatePlan));

  ar.get('/settings', w(admin.settings));
  ar.patch('/settings', validate({ body: A.settingUpdate }), w(admin.updateSetting));

  ar.get('/ai-config', w(admin.aiConfig));
  ar.post('/ai-config/test', w(admin.testAi));

  ar.get('/usage', validate({ query: A.usageQuery }), w(admin.usage));
  ar.get('/generations', validate({ query: A.generationsQuery }), w(admin.generations));
  ar.get('/generations/:id', validate({ params: idParam }), w(admin.generation));
  ar.get('/audit-logs', validate({ query: A.listQuery }), w(admin.auditLogs));
  r.use('/admin', ar);

  return r;
}
