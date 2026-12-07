import { BaseProvider, ProviderError, postJson } from './base.js';

export class AnthropicProvider extends BaseProvider {
  async complete({ system, messages, temperature = 0.9, maxTokens = 4096 }) {
    const { baseUrl, apiKey, model, timeoutMs, maxRetries, retryBaseMs } = this.cfg;
    const url = baseUrl.endsWith('/v1') ? `${baseUrl}/messages` : `${baseUrl}/v1/messages`;
    const data = await postJson({
      url,
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: { model, max_tokens: maxTokens, temperature: Math.min(temperature, 1), system, messages },
      timeoutMs,
      maxRetries,
      retryBaseMs,
    });
    const text = Array.isArray(data?.content)
      ? data.content.filter((b) => b?.type === 'text').map((b) => b.text).join('')
      : '';
    if (!text.trim()) throw new ProviderError('AI_BAD_RESPONSE', 'The AI provider returned an empty response.');
    return {
      text,
      model: data.model || model,
      truncated: data.stop_reason === 'max_tokens',
      usage: { prompt_tokens: data.usage?.input_tokens ?? null, completion_tokens: data.usage?.output_tokens ?? null },
    };
  }
}
