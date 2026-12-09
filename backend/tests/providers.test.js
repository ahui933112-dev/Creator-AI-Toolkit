import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createProvider } from '../src/providers/index.js';
import { OpenAiCompatibleProvider } from '../src/providers/openaiCompatible.js';
import { AnthropicProvider } from '../src/providers/anthropic.js';
import { GeminiProvider } from '../src/providers/gemini.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const res = (status, body) => ({ status, json: async () => body, text: async () => JSON.stringify(body) });
const cfg = (extra = {}) => ({ provider: 'openai', baseUrl: 'https://api.test/v1', apiKey: 'sk-secret', model: 'm', timeoutMs: 500, maxRetries: 2, jsonMode: true, retryBaseMs: 1, ...extra });
const ok = { choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 4 }, model: 'm' };
const call = (p) => p.complete({ system: 's', messages: [{ role: 'user', content: 'u' }] });

test('openai-compatible: success sends bearer key + json mode', async () => {
  let seen;
  globalThis.fetch = async (url, init) => { seen = { url, init }; return res(200, ok); };
  const out = await call(new OpenAiCompatibleProvider(cfg()));
  assert.equal(out.text, '{"ok":true}');
  assert.equal(out.usage.completion_tokens, 4);
  assert.equal(seen.url, 'https://api.test/v1/chat/completions');
  assert.equal(seen.init.headers.authorization, 'Bearer sk-secret');
  assert.equal(JSON.parse(seen.init.body).response_format.type, 'json_object');
});

test('openai-compatible: retries 503 then succeeds', async () => {
  let n = 0;
  globalThis.fetch = async () => { n += 1; return n < 3 ? res(503, {}) : res(200, ok); };
  const out = await call(new OpenAiCompatibleProvider(cfg()));
  assert.equal(out.text, '{"ok":true}');
  assert.equal(n, 3);
});

test('openai-compatible: persistent 5xx -> AI_UNAVAILABLE without leaking the key', async () => {
  globalThis.fetch = async () => res(500, { error: 'boom sk-secret' });
  await assert.rejects(call(new OpenAiCompatibleProvider(cfg({ maxRetries: 1 }))), (e) => {
    assert.equal(e.code, 'AI_UNAVAILABLE');
    assert.doesNotMatch(e.message, /sk-secret/);
    return true;
  });
});

test('openai-compatible: timeout -> AI_TIMEOUT', async () => {
  globalThis.fetch = (url, init) => new Promise((_, reject) => { init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
  await assert.rejects(call(new OpenAiCompatibleProvider(cfg({ timeoutMs: 30 }))), (e) => e.code === 'AI_TIMEOUT');
});

test('openai-compatible: empty content -> AI_BAD_RESPONSE; 401 -> AI_UNAVAILABLE no retry', async () => {
  globalThis.fetch = async () => res(200, { choices: [{ message: { content: '' } }] });
  await assert.rejects(call(new OpenAiCompatibleProvider(cfg())), (e) => e.code === 'AI_BAD_RESPONSE');
  let n = 0;
  globalThis.fetch = async () => { n += 1; return res(401, {}); };
  await assert.rejects(call(new OpenAiCompatibleProvider(cfg())), (e) => e.code === 'AI_UNAVAILABLE');
  assert.equal(n, 1);
});

test('openai-compatible: 400 on response_format falls back without it', async () => {
  const bodies = [];
  globalThis.fetch = async (u, init) => { const b = JSON.parse(init.body); bodies.push(b); return b.response_format ? res(400, {}) : res(200, ok); };
  const out = await call(new OpenAiCompatibleProvider(cfg()));
  assert.equal(out.text, '{"ok":true}');
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1].response_format, undefined);
});

test('anthropic adapter uses x-api-key and the messages API', async () => {
  let seen;
  globalThis.fetch = async (url, init) => { seen = { url, init }; return res(200, { content: [{ type: 'text', text: '{"a":1}' }], usage: { input_tokens: 1, output_tokens: 2 }, model: 'c', stop_reason: 'end_turn' }); };
  const out = await call(new AnthropicProvider(cfg({ provider: 'anthropic', baseUrl: 'https://api.anthropic.com' })));
  assert.equal(out.text, '{"a":1}');
  assert.equal(seen.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(seen.init.headers['x-api-key'], 'sk-secret');
  assert.ok(seen.init.headers['anthropic-version']);
});

test('factory returns an unconfigured provider that never fakes output', async () => {
  const p = createProvider({ AI_PROVIDER: 'openai', AI_CONFIGURED: false, AI_API_KEY: '', AI_BASE_URL: '', AI_MODEL: '' });
  assert.equal(p.configured, false);
  await assert.rejects(call(p), (e) => e.code === 'AI_UNAVAILABLE');
});

test('gemini adapter uses the native API, key in header (not URL), and parses candidates', async () => {
  let seen;
  globalThis.fetch = async (url, init) => { seen = { url, init, body: JSON.parse(init.body) }; return res(200, { candidates: [{ content: { parts: [{ text: '{"g":1}' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4 }, modelVersion: 'gemini-2.5-flash' }); };
  const out = await call(new GeminiProvider(cfg({ provider: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash' })));
  assert.equal(out.text, '{"g":1}');
  assert.equal(seen.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
  assert.ok(!seen.url.includes('sk-secret'));
  assert.equal(seen.init.headers['x-goog-api-key'], 'sk-secret');
  assert.equal(seen.body.generationConfig.responseMimeType, 'application/json');
  assert.equal(out.usage.completion_tokens, 4);
});

test('gemini adapter retries without optional params on HTTP 400', async () => {
  const bodies = [];
  globalThis.fetch = async (url, init) => { bodies.push(JSON.parse(init.body)); return bodies.length === 1 ? res(400, {}) : res(200, { candidates: [{ content: { parts: [{ text: 'ok' }] } }] }); };
  const out = await call(new GeminiProvider(cfg({ provider: 'gemini', baseUrl: 'https://x/v1beta', model: 'm' })));
  assert.equal(out.text, 'ok');
  assert.equal(bodies[1].generationConfig.responseMimeType, undefined);
});

test('gemini adapter asks for minimal thinking on 3.x, budget 0 on 2.5 flash, and falls back on 400', async () => {
  const bodies = [];
  globalThis.fetch = async (url, init) => {
    const b = JSON.parse(init.body); bodies.push(b);
    if (b.generationConfig.thinkingConfig && b.generationConfig.thinkingConfig.thinkingLevel === 'high') return res(400, {});
    return res(200, { candidates: [{ content: { parts: [{ text: '{"g":1}' }] }, finishReason: 'STOP' }] });
  };
  const g = (model) => new GeminiProvider(cfg({ provider: 'gemini', baseUrl: 'https://x/v1beta', model }));
  await call(g('gemini-3.8-flash'));
  assert.deepEqual(bodies.at(-1).generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });
  await call(g('gemini-2.5-flash'));
  assert.deepEqual(bodies.at(-1).generationConfig.thinkingConfig, { thinkingBudget: 0 });
  await call(g('gemini-2.5-pro'));
  assert.equal(bodies.at(-1).generationConfig.thinkingConfig, undefined);
  // unsupported thinking param -> 400 -> retried without it
  let n = 0; globalThis.fetch = async (url, init) => { n += 1; const b = JSON.parse(init.body); return b.generationConfig.thinkingConfig ? res(400, {}) : res(200, { candidates: [{ content: { parts: [{ text: '{}' }] }, finishReason: 'STOP' }] }); };
  const out = await call(g('gemini-3.8-flash'));
  assert.equal(out.text, '{}'); assert.equal(n, 2);
});

test('gemini adapter falls back to the next model on 429 and keeps credentials errors fatal', async () => {
  const seen = [];
  globalThis.fetch = async (url) => { seen.push(url); return /primary/.test(url) ? res(429, {}) : res(200, { candidates: [{ content: { parts: [{ text: '{"g":1}' }] }, finishReason: 'STOP' }] }); };
  const p = new GeminiProvider(cfg({ provider: 'gemini', baseUrl: 'https://x/v1beta', model: 'primary', fallbackModels: ['backup'], maxRetries: 0 }));
  const out = await call(p);
  assert.equal(out.text, '{"g":1}');
  assert.ok(seen.some((u) => /models\/backup:/.test(u)));
  seen.length = 0;
  globalThis.fetch = async (url) => { seen.push(url); return res(403, {}); };
  await assert.rejects(call(p), (e) => e.code === 'AI_UNAVAILABLE');
  assert.equal(seen.length, 1);
});
