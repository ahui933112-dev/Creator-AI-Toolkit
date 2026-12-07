import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createProvider } from '../src/providers/index.js';
import { createLogger } from '../src/utils/logger.js';
import { createGenerationService } from '../src/services/generation.js';
import { createAiService } from '../src/services/ai.js';
import { AppError, E } from '../src/utils/errors.js';

const env = loadEnv({
  NODE_ENV: 'test', SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service-role-key-1234567',
  CORS_ORIGINS: 'https://app.example.com', SERVE_FRONTEND: 'false',
});

let server; let base;
before(async () => {
  const { app } = createApp({ env, db: { auth: { getUser: async () => ({ data: { user: null }, error: new Error('bad token') }) } }, provider: createProvider(env), logger: createLogger({ silent: true }) });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('GET /api/health is public', async () => {
  const r = await fetch(`${base}/api/health`);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).data.status, 'ok');
  assert.ok(r.headers.get('content-security-policy'), 'helmet CSP present');
});

test('GET /api/meta is public and lists enums', async () => {
  const j = await (await fetch(`${base}/api/meta`)).json();
  assert.equal(j.data.hook_types.length, 15);
  assert.deepEqual(j.data.languages.map((l) => l.value).sort(), ['en', 'lo', 'th']);
  assert.equal(j.data.story_modes.length, 4);
});

test('protected routes require a token and use the error envelope (no stack traces)', async () => {
  for (const [method, path] of [['GET', '/api/projects'], ['POST', '/api/ai/titles'], ['GET', '/api/credits'], ['GET', '/api/admin/stats'], ['GET', '/api/me']]) {
    const r = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined });
    assert.equal(r.status, 401, `${method} ${path}`);
    const j = await r.json();
    assert.equal(j.error.code, 'UNAUTHENTICATED');
    assert.equal(JSON.stringify(j).includes('node_modules'), false);
  }
  const bad = await fetch(`${base}/api/projects`, { headers: { authorization: 'Bearer garbage' } });
  assert.equal(bad.status, 401);
});

test('unknown API route -> 404 envelope; malformed JSON -> 400', async () => {
  const r = await fetch(`${base}/api/nope`);
  assert.equal(r.status, 404);
  assert.equal((await r.json()).error.code, 'NOT_FOUND');
  const m = await fetch(`${base}/api/ai/titles`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.ok([400, 401].includes(m.status));
});

test('CORS: allowlisted origin accepted, unknown origin rejected', async () => {
  const good = await fetch(`${base}/api/health`, { headers: { origin: 'https://app.example.com' } });
  assert.equal(good.headers.get('access-control-allow-origin'), 'https://app.example.com');
  const evil = await fetch(`${base}/api/health`, { headers: { origin: 'https://evil.example.com' } });
  assert.equal(evil.status, 403);
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
});

// ---------- generation flow with in-memory fakes: credits are charged, refunded, never negative ----------
function harness({ aiText, balance = 10, provider: providerOverride } = {}) {
  const wallet = { balance };
  const logs = new Map();
  const spent = new Map();
  const provider = providerOverride ?? { configured: true, name: 'fake', model: 'fake-1', async complete() { return { text: aiText, usage: { prompt_tokens: 1, completion_tokens: 1 }, model: 'fake-1' }; } };
  const credits = {
    async spend({ amount, usageId }) {
      if (spent.has(usageId)) return {};
      if (wallet.balance < amount) throw E.insufficientCredits(amount, wallet.balance);
      wallet.balance -= amount; spent.set(usageId, amount); return {};
    },
    async refund({ usageId, amount }) {
      const s = spent.get(usageId) ?? 0; const r = Math.min(amount ?? s, s);
      if (spent.get(`refunded:${usageId}`)) return { refunded: 0, balance: wallet.balance };
      wallet.balance += r; spent.set(`refunded:${usageId}`, r); return { refunded: r, balance: wallet.balance };
    },
    async wallet() { return { ...wallet }; },
  };
  let n = 0;
  const usage = {
    async start({ type, cost }) { n += 1; const log = { id: `u${n}`, type, cost }; logs.set(log.id, log); return { log }; },
    async finish(id, patch) { Object.assign(logs.get(id), patch); },
  };
  const catalog = { async resolveGenres() { return []; }, async resolveSubgenres() { return []; }, async resolvePreset() { return null; } };
  const settings = { async get(k) { return k === 'credit_costs' ? { titles_per_5: 1, hooks_per_5: 1, story_idea: 2, series_base: 3, series_per_episode: 1 } : { temperature: 0.9, max_output_tokens: 4096 }; } };
  const entitlements = { async getPlanContext() { return { limits: { max_titles_per_request: 100, max_genres_per_request: 5, bulk_enabled: true, presets_enabled: true, advanced_controls: true, basic_genres_only: false, series_enabled: true, max_series_episodes: 30, max_hooks_per_request: 20 } }; } };
  const ai = createAiService({ provider, settings });
  const gen = createGenerationService({ catalog, settings, entitlements, credits, usage, ai, provider, logger: createLogger({ silent: true }) });
  return { gen, wallet, logs };
}
const titlesJson = (n) => JSON.stringify({ items: Array.from({ length: n }, (_, i) => ({ title: `Title ${i}`, genre: 'Ghost Story', short_concept: 'c', main_conflict: 'm', hook: 'h', suggested_ending: 'e', series_potential: 's' })) });
const input = (count) => ({ count, language: 'en', story_mode: 'standalone' });

test('generation success: credits spent, items sanitised with ids', async () => {
  const h = harness({ aiText: titlesJson(5).replace('Title 0', '<b>Title</b> 0') });
  const out = await h.gen.run({ type: 'titles', userId: 'u', input: input(5), requestId: undefined });
  assert.equal(out.data.items.length, 5);
  assert.equal(out.data.items[0].title, 'Title 0');
  assert.ok(out.data.items[0].id);
  assert.equal(out.meta.cost, 1);
  assert.equal(h.wallet.balance, 9);
  assert.equal([...h.logs.values()][0].status, 'success');
});

test('generation failure (bad AI output): full refund, failed log, error surfaced', async () => {
  const h = harness({ aiText: 'I cannot do that' });
  await assert.rejects(h.gen.run({ type: 'titles', userId: 'u', input: input(10) }), (e) => e instanceof AppError && e.code === 'AI_BAD_RESPONSE');
  assert.equal(h.wallet.balance, 10, 'credits fully refunded');
  assert.equal([...h.logs.values()][0].status, 'failed');
});

test('provider outage: AI_UNAVAILABLE and full refund', async () => {
  const provider = { configured: true, name: 'fake', model: 'm', async complete() { throw new AppError(503, 'AI_UNAVAILABLE', 'down'); } };
  const h = harness({ provider });
  await assert.rejects(h.gen.run({ type: 'titles', userId: 'u', input: input(10) }), (e) => e.code === 'AI_UNAVAILABLE');
  assert.equal(h.wallet.balance, 10);
});

test('not configured provider is rejected before any charge', async () => {
  const provider = { configured: false, name: 'x', model: '', async complete() { throw new Error('never'); } };
  const h = harness({ provider });
  await assert.rejects(h.gen.run({ type: 'titles', userId: 'u', input: input(5) }), (e) => e.code === 'AI_UNAVAILABLE');
  assert.equal(h.wallet.balance, 10);
  assert.equal(h.logs.size, 0);
});

test('partial delivery refunds the difference', async () => {
  const h = harness({ aiText: titlesJson(3) });
  const out = await h.gen.run({ type: 'titles', userId: 'u', input: input(10) });
  assert.equal(out.meta.delivered, 3);
  assert.equal(out.meta.requested, 10);
  assert.equal(out.meta.refunded, 1);
  assert.equal(h.wallet.balance, 9);
});

test('insufficient credits: no AI call, balance untouched, never negative', async () => {
  let called = 0;
  const provider = { configured: true, name: 'f', model: 'm', async complete() { called += 1; return { text: titlesJson(5), usage: {} }; } };
  const h = harness({ balance: 0, provider });
  await assert.rejects(h.gen.run({ type: 'titles', userId: 'u', input: input(5) }), (e) => e.code === 'INSUFFICIENT_CREDITS');
  assert.equal(called, 0);
  assert.equal(h.wallet.balance, 0);
});

test('story: standalone never carries a cliffhanger; series numbers continue from start_episode', async () => {
  const story = JSON.stringify({ item: { story_title: 'T', story_premise: 'P', main_character: 'm', supporting_characters: [], setting: 's', main_conflict: 'c', important_secret: 'x', twist: 't', cliffhanger: 'forced one', possible_continuation: 'p' } });
  const h = harness({ aiText: story });
  const out = await h.gen.run({ type: 'story_idea', userId: 'u', input: { title: 'T', language: 'en', story_mode: 'standalone' } });
  assert.equal(out.data.item.cliffhanger, null);

  const eps = Array.from({ length: 2 }, (_, i) => ({ episode_number: 1, title: `E${i}`, hook: 'h', story_concept: 'c', cliffhanger: null }));
  const series = JSON.stringify({ item: { series_premise: 'p', character_profiles: [], episodes: eps, long_term_mystery: 'm', unresolved_question: 'q', character_development: [] } });
  const h2 = harness({ aiText: series });
  const s = await h2.gen.run({ type: 'series', userId: 'u', input: { series_name: 'S', language: 'en', story_mode: 'long_running', episode_count: 2, episode_duration: '60s', continue_from: { start_episode: 6, episodes: [] } } });
  assert.deepEqual(s.data.item.episodes.map((e) => e.episode_number), [6, 7]);
});
