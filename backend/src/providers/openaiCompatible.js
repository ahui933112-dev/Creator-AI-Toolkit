import { BaseProvider, ProviderError, postJson } from './base.js';

// Works with OpenAI and any OpenAI-compatible API (OpenRouter, Groq, Together, DeepSeek, Gemini OpenAI endpoint, local servers).
export class OpenAiCompatibleProvider extends BaseProvider {
  async complete({ system, messages, temperature = 0.9, maxTokens = 4096, json = true }) {
    const { baseUrl, apiKey, model, timeoutMs, maxRetries, jsonMode, retryBaseMs } = this.cfg;
    const url = `${baseUrl}/chat/completions`;
    const chat = [{ role: 'system', content: system }, ...messages];
    const useJson = json && jsonMode;

    // Some providers/models reject certain parameters with HTTP 400; degrade gracefully.
    const variants = [{ max_tokens: maxTokens, temperature, ...(useJson ? { response_format: { type: 'json_object' } } : {}) }];
    if (useJson) variants.push({ max_tokens: maxTokens, temperature });
    variants.push({ max_completion_tokens: maxTokens });

    let lastErr;
    for (const extra of variants) {
      try {
        const data = await postJson({
          url,
          headers: { authorization: `Bearer ${apiKey}` },
          body: { model, messages: chat, ...extra },
          timeoutMs,
          maxRetries,
          retryBaseMs,
        });
        return this.parse(data);
      } catch (err) {
        lastErr = err;
        if (!(err instanceof ProviderError) || err.upstreamStatus !== 400) throw err;
      }
    }
    throw lastErr;
  }

  parse(data) {
    const choice = data?.choices?.[0];
    const text = choice?.message?.content;
    if (typeof text !== 'string' || !text.trim()) {
      throw new ProviderError('AI_BAD_RESPONSE', 'The AI provider returned an empty response.');
    }
    return {
      text,
      model: data.model || this.cfg.model,
      truncated: choice.finish_reason === 'length',
      usage: {
        prompt_tokens: data.usage?.prompt_tokens ?? null,
        completion_tokens: data.usage?.completion_tokens ?? null,
      },
    };
  }
}
