import { BaseProvider, ProviderError, postJson } from './base.js';
import { createLogger } from '../utils/logger.js';

const NO_THINKING = new Set(); // models that answered HTTP 400 to a thinkingConfig
const log = createLogger({ silent: process.env.NODE_ENV === 'test' });

// Lowest thinking effort per model family (undefined = leave the model default).
export function thinkingConfigFor(modelId) {
  const m = String(modelId).toLowerCase();
  if (/gemini-2\.5-pro/.test(m)) return undefined; // cannot disable thinking
  if (/gemini-2\.5/.test(m)) return { thinkingBudget: 0 };
  if (/gemini-(3|4)/.test(m)) return { thinkingLevel: 'minimal' };
  return undefined;
}

// Native Google Gemini API (generativelanguage.googleapis.com). Works with the new "AQ." keys from Google AI Studio
// as well as the older "AIza" keys, because the key is sent in the x-goog-api-key header (never in the URL).
export class GeminiProvider extends BaseProvider {
  // Tries the primary model, then each AI_FALLBACK_MODELS entry when a model is out of quota (429), overloaded (5xx)
  // or too slow. Free-tier quotas are per model, so a fallback chain multiplies the daily allowance.
  async complete(args) {
    const chain = [this.cfg.model, ...(this.cfg.fallbackModels || [])].map((m) => String(m).trim().replace(/^models\//, '')).filter(Boolean);
    let lastErr;
    for (const modelId of chain) {
      try {
        return await this.completeWith(modelId, args);
      } catch (err) {
        lastErr = err;
        const switchable = err instanceof ProviderError && (err.code === 'AI_UNAVAILABLE' || err.code === 'AI_TIMEOUT') && !(err.upstreamStatus === 401 || err.upstreamStatus === 403);
        if (!switchable) throw err;
        log.warn('ai_model_fallback', { from: modelId, code: err.code, upstream_status: err.upstreamStatus });
      }
    }
    throw lastErr;
  }

  async completeWith(modelId, { system, messages, temperature = 0.9, maxTokens = 4096, json = true }) {
    const { baseUrl, apiKey, timeoutMs, maxRetries, jsonMode, retryBaseMs } = this.cfg;
    const url = `${baseUrl}/models/${encodeURIComponent(modelId)}:generateContent`;
    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content ?? '') }],
    }));
    const base = { contents, systemInstruction: { parts: [{ text: system }] } };
    const useJson = json && jsonMode;

    // Gemini 3.x / 2.5 models "think" before answering, which can take longer than the request timeout for long
    // structured output. Titles/hooks do not need deep reasoning, so ask for the lowest thinking effort.
    const thinking = NO_THINKING.has(modelId) ? undefined : thinkingConfigFor(modelId);

    // Some models reject optional parameters with HTTP 400; degrade gracefully.
    const variants = [];
    const jsonPart = useJson ? { responseMimeType: 'application/json' } : {};
    if (thinking) variants.push({ temperature, maxOutputTokens: maxTokens, ...jsonPart, thinkingConfig: thinking });
    variants.push({ temperature, maxOutputTokens: maxTokens, ...jsonPart });
    if (useJson) variants.push({ temperature, maxOutputTokens: maxTokens });
    variants.push({ maxOutputTokens: maxTokens });

    let lastErr;
    for (const generationConfig of variants) {
      const t0 = Date.now();
      try {
        const data = await postJson({
          url,
          headers: { 'x-goog-api-key': apiKey },
          body: { ...base, generationConfig },
          timeoutMs,
          maxRetries,
          retryBaseMs,
        });
        log.info('ai_call', {
          model: modelId, ms: Date.now() - t0, thinking: generationConfig.thinkingConfig ? JSON.stringify(generationConfig.thinkingConfig) : 'default',
          finish: data?.candidates?.[0]?.finishReason, out_tokens: data?.usageMetadata?.candidatesTokenCount, thought_tokens: data?.usageMetadata?.thoughtsTokenCount,
        });
        return this.parse(data, modelId);
      } catch (err) {
        lastErr = err;
        log.warn('ai_call_failed', { model: modelId, ms: Date.now() - t0, code: err?.code, upstream_status: err?.upstreamStatus, thinking: generationConfig.thinkingConfig ? JSON.stringify(generationConfig.thinkingConfig) : 'default' });
        if (!(err instanceof ProviderError) || err.upstreamStatus !== 400) throw err;
        if (generationConfig.thinkingConfig) NO_THINKING.add(modelId);
      }
    }
    throw lastErr;
  }

  parse(data, modelId) {
    const cand = data?.candidates?.[0];
    const text = Array.isArray(cand?.content?.parts)
      ? cand.content.parts.filter((p) => typeof p?.text === 'string' && !p.thought).map((p) => p.text).join('')
      : '';
    if (!text.trim()) throw new ProviderError('AI_BAD_RESPONSE', 'The AI provider returned an empty response.');
    return {
      text,
      model: data.modelVersion || modelId,
      truncated: cand.finishReason === 'MAX_TOKENS',
      usage: {
        prompt_tokens: data.usageMetadata?.promptTokenCount ?? null,
        completion_tokens: data.usageMetadata?.candidatesTokenCount ?? null,
      },
    };
  }
}
