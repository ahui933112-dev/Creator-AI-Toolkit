import { extractJson } from '../utils/json.js';
import { uuid } from '../utils/uuid.js';
import { ProviderError } from '../providers/base.js';
import { HOOK_TYPE_VALUES } from '../utils/constants.js';
import {
  buildTitlesPrompt, buildHooksPrompt, buildStoryPrompt, buildSeriesPrompt,
} from './promptBuilder.js';
import {
  titleItem, hookItem, storyItem, seriesItem, parseItems, pickArray, parseEpisodes,
} from '../validators/aiOutput.js';

export const TITLE_BATCH_SIZE = 10;
const MAX_CONCURRENCY = 3;

export const normalizeTitle = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function splitBatches(count, size = TITLE_BATCH_SIZE) {
  const out = [];
  for (let left = count; left > 0; left -= size) out.push(Math.min(size, left));
  return out;
}

async function pool(tasks, concurrency) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next; next += 1;
      try { results[i] = { ok: true, value: await tasks[i]() }; } catch (error) { results[i] = { ok: false, error }; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  return results;
}

const addUsage = (a, b) => ({
  prompt_tokens: (a.prompt_tokens ?? 0) + (b?.prompt_tokens ?? 0),
  completion_tokens: (a.completion_tokens ?? 0) + (b?.completion_tokens ?? 0),
});

/** AI orchestration: prompt -> provider -> JSON -> validated, sanitised items. Never fabricates content. */
export function createAiService({ provider, settings }) {
  async function params(estimate) {
    const p = await settings.get('ai_params');
    return { temperature: Number(p.temperature ?? 0.9), maxTokens: Math.min(32000, Math.max(Number(p.max_output_tokens ?? 4096), estimate)) };
  }

  // Calls the provider, extracts JSON; one repair attempt when the reply is not parseable.
  async function callJson({ system, user, estimateTokens }) {
    const { temperature, maxTokens } = await params(estimateTokens);
    const messages = [{ role: 'user', content: user }];
    let usage = { prompt_tokens: 0, completion_tokens: 0 };
    let model;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const res = await provider.complete({ system, messages, temperature, maxTokens, json: true });
      usage = addUsage(usage, res.usage);
      model = res.model;
      try {
        const parsed = extractJson(res.text);
        if (parsed && typeof parsed === 'object') return { parsed, usage, model };
        throw new Error('not an object');
      } catch {
        if (attempt === 1) throw new ProviderError('AI_BAD_RESPONSE', 'The AI returned a response that could not be read. Please try again.');
        messages.push(
          { role: 'assistant', content: String(res.text).slice(0, 8000) },
          { role: 'user', content: 'Your previous reply was not valid JSON. Reply again with ONLY the complete, corrected JSON object.' },
        );
      }
    }
    throw new ProviderError('AI_BAD_RESPONSE', 'The AI returned a response that could not be read. Please try again.');
  }

  const badResponse = () => new ProviderError('AI_BAD_RESPONSE', 'The AI did not return usable results. Please try again.');

  return {
    callJson,

    async generateTitles(input, { genres, subgenres, preset }) {
      const batches = splitBatches(input.count);
      const tasks = batches.map((n) => async () => {
        const { system, user } = buildTitlesPrompt(input, { genres, subgenres, preset, count: n });
        const r = await callJson({ system, user, estimateTokens: n * 450 + 400 });
        return { items: parseItems(pickArray(r.parsed, ['items', 'titles']), titleItem), usage: r.usage, model: r.model };
      });
      const results = await pool(tasks, MAX_CONCURRENCY);
      const good = results.filter((r) => r.ok);
      if (!good.length) throw results[0].error;
      const seen = new Set((input.exclude_titles ?? []).map(normalizeTitle));
      const items = [];
      let usage = { prompt_tokens: 0, completion_tokens: 0 };
      for (const r of good) {
        usage = addUsage(usage, r.value.usage);
        for (const it of r.value.items) {
          const key = normalizeTitle(it.title);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          items.push({ id: uuid(), ...it, language: input.language });
        }
      }
      if (!items.length) throw badResponse();
      return { items: items.slice(0, input.count), usage, model: good[0].value.model };
    },

    async generateHooks(input, { genre, preset }) {
      const { system, user } = buildHooksPrompt(input, { genre, preset });
      const r = await callJson({ system, user, estimateTokens: input.count * 450 + 400 });
      const raw = parseItems(pickArray(r.parsed, ['items', 'hooks']), hookItem);
      if (!raw.length) throw badResponse();
      const items = raw.slice(0, input.count).map((h, i) => {
        const t = String(h.hook_type).toLowerCase().trim().replace(/[\s-]+/g, '_').replace(/_hook$/, '');
        const fallback = input.hook_types?.[i % Math.max(1, input.hook_types.length)] ?? '';
        return { id: uuid(), ...h, hook_type: HOOK_TYPE_VALUES.includes(t) ? t : fallback, title: input.title, language: input.language };
      });
      return { items, usage: r.usage, model: r.model };
    },

    async generateStory(input, { genre, preset }) {
      const { system, user } = buildStoryPrompt(input, { genre, preset });
      const r = await callJson({ system, user, estimateTokens: 2500 });
      const parsed = storyItem.safeParse(r.parsed.item ?? r.parsed);
      if (!parsed.success) throw badResponse();
      const item = { id: uuid(), ...parsed.data, language: input.language };
      if (input.story_mode === 'standalone' || input.story_mode === 'final_episode') item.cliffhanger = null;
      return { item, usage: r.usage, model: r.model };
    },

    async generateSeries(input, { genres, preset }) {
      const { system, user } = buildSeriesPrompt(input, { genres, preset });
      const r = await callJson({ system, user, estimateTokens: 1900 + input.episode_count * 650 });
      const parsed = seriesItem.safeParse(r.parsed.item ?? r.parsed);
      if (!parsed.success) throw badResponse();
      const { episodes: rawEpisodes, ...rest } = parsed.data;
      const start = input.continue_from?.start_episode ?? 1;
      let episodes = parseEpisodes(rawEpisodes, start).slice(0, input.episode_count);
      if (!episodes.length) throw badResponse();
      // Guarantee sequential numbering, even if the model numbered differently.
      episodes = episodes.map((e, i) => ({ ...e, episode_number: start + i }));
      if (input.story_mode === 'standalone' || input.story_mode === 'final_episode') {
        episodes[episodes.length - 1].cliffhanger = null;
      }
      const item = {
        id: uuid(), series_name: input.series_name, story_mode: input.story_mode, language: input.language,
        episode_duration: input.episode_duration, ...(input.template_id ? { template_id: input.template_id } : {}),
        ...Object.fromEntries(['look_id', 'ending_type', 'subtitle_style', 'layout', 'cast_size'].filter((k) => input[k]).map((k) => [k, input[k]])),
        ...rest, episodes,
      };
      return { item, usage: r.usage, model: r.model };
    },
  };
}
