import { AnthropicProvider } from './anthropic.js';
import { GeminiProvider } from './gemini.js';
import { OpenAiCompatibleProvider } from './openaiCompatible.js';
import { UnconfiguredProvider } from './base.js';

export { ProviderError } from './base.js';

// Provider adapter factory. Add a new adapter by implementing BaseProvider.complete() and registering it here.
const ADAPTERS = {
  openai: OpenAiCompatibleProvider,
  openai_compatible: OpenAiCompatibleProvider,
  anthropic: AnthropicProvider,
  gemini: GeminiProvider,
};

export function createProvider(env, overrides = {}) {
  const cfg = {
    provider: env.AI_PROVIDER,
    baseUrl: env.AI_BASE_URL,
    apiKey: env.AI_API_KEY,
    model: env.AI_MODEL,
    fallbackModels: String(env.AI_FALLBACK_MODELS || '').split(',').map((m) => m.trim()).filter(Boolean),
    timeoutMs: env.AI_TIMEOUT_MS,
    maxRetries: env.AI_MAX_RETRIES,
    jsonMode: env.AI_JSON_MODE,
    retryBaseMs: 500,
    ...overrides,
  };
  if (!env.AI_CONFIGURED) return new UnconfiguredProvider(cfg);
  const Adapter = ADAPTERS[cfg.provider];
  return new Adapter(cfg);
}
