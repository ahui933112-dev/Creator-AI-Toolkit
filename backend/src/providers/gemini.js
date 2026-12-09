import { BaseProvider, ProviderError, postJson } from './base.js';
import { createLogger } from '../utils/logger.js';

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
  async complete({ system, messages, temperature = 0.9, maxTokens = 4096, json = true }) {
    const { baseUrl, apiKey, model, timeoutMs, maxRetries, jsonMode, retryBaseMs } = this.cfg;
    const modelId = String(model).replace(/^models\//, '');
    const url = `${baseUrl}/models/${encodeURIComponent(modelId)}:generateContent`;
    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content ?? '') }],
    }));
    const base = { contents, systemInstruction: { parts: [{ text: system }] } };
    const useJson = json && jsonMode;

    // Gemini 3.x / 2.5 models "think" before answering, which can take longer than the request timeout for long
    // structured output. Titles/hooks do not need deep reasoning, so ask for the lowest thinking effort.
    const thinking = thinkingConfigFor(modelId);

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
