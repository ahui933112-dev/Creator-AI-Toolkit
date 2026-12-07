import { AppError } from '../utils/errors.js';

const STATUS = { AI_UNAVAILABLE: 503, AI_TIMEOUT: 504, AI_BAD_RESPONSE: 502 };

export class ProviderError extends AppError {
  constructor(code, message, { retryable = false, upstreamStatus } = {}) {
    super(STATUS[code] ?? 503, code, message);
    this.name = 'ProviderError';
    this.retryable = retryable;
    this.upstreamStatus = upstreamStatus;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * POST JSON with timeout + retry (network errors, 408, 429, 5xx). Returns parsed JSON body.
 * `fetch` is resolved at call time so tests can stub globalThis.fetch. Secrets are never put into errors.
 */
export async function postJson({ url, headers, body, timeoutMs, maxRetries, retryBaseMs = 500 }) {
  let attempt = 0;
  for (;;) {
    try {
      return await postOnce({ url, headers, body, timeoutMs });
    } catch (err) {
      const retryable = err instanceof ProviderError && err.retryable;
      if (!retryable || attempt >= maxRetries) {
        if (err instanceof ProviderError && err.retryable) {
          // retries exhausted
          throw new ProviderError('AI_UNAVAILABLE', 'The AI provider is temporarily unavailable. Please try again.', {
            upstreamStatus: err.upstreamStatus,
          });
        }
        throw err;
      }
      const delay = Math.min(retryBaseMs * 2 ** attempt, 4000) * (0.75 + Math.random() * 0.5);
      attempt += 1;
      await sleep(delay);
    }
  }
}

async function postOnce({ url, headers, body, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await globalThis.fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      throw new ProviderError('AI_TIMEOUT', 'The AI provider took too long to respond. Please try again.');
    }
    throw new ProviderError('AI_UNAVAILABLE', 'Could not reach the AI provider.', { retryable: true });
  }
  try {
    const status = res.status;
    if (status >= 200 && status < 300) {
      let json;
      try {
        json = await res.json();
      } catch {
        throw new ProviderError('AI_BAD_RESPONSE', 'The AI provider returned an unreadable response.');
      }
      return json;
    }
    // drain body (ignored: may contain echoed request data)
    await res.text().catch(() => '');
    if (status === 408 || status === 429 || status >= 500) {
      throw new ProviderError('AI_UNAVAILABLE', 'The AI provider is busy or unavailable.', { retryable: true, upstreamStatus: status });
    }
    if (status === 401 || status === 403) {
      throw new ProviderError('AI_UNAVAILABLE', 'The AI provider rejected the server credentials.', { upstreamStatus: status });
    }
    throw new ProviderError('AI_BAD_RESPONSE', 'The AI provider rejected the request.', { upstreamStatus: status });
  } catch (err) {
    if (err?.name === 'AbortError') throw new ProviderError('AI_TIMEOUT', 'The AI provider took too long to respond. Please try again.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Provider interface: complete({system, messages, temperature, maxTokens}) -> {text, usage, model, truncated} */
export class BaseProvider {
  constructor(cfg) {
    this.cfg = cfg;
    this.configured = true;
  }

  get name() { return this.cfg.provider; }

  get model() { return this.cfg.model; }

  // eslint-disable-next-line no-unused-vars
  async complete(_options) {
    throw new Error('Not implemented');
  }
}

export class UnconfiguredProvider extends BaseProvider {
  constructor(cfg) {
    super(cfg);
    this.configured = false;
  }

  async complete() {
    throw new ProviderError('AI_UNAVAILABLE', 'AI provider is not configured');
  }
}
