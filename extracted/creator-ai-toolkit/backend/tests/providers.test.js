import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createProvider } from '../src/providers/index.js';
import { OpenAiCompatibleProvider } from '../src/providers/openaiCompatible.js';
import { AnthropicProvider } from '../src/providers/anthropic.js';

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
