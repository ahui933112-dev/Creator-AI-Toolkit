import { calculateCost } from './credits.js';
import { assertEntitled } from './entitlements.js';
import { AppError, E } from '../utils/errors.js';

const SPECS = {
  titles: {
    requested: (i) => i.count,
    cost: (n, costs) => calculateCost('titles', { count: n }, costs),
    async prepare(i, catalog) {
      return { genres: await catalog.resolveGenres(i.genre_ids), subgenres: await catalog.resolveSubgenres(i.subgenre_ids), preset: await catalog.resolvePreset(i.preset_id) };
    },
    execute: (ai, i, prep) => ai.generateTitles(i, prep),
    delivered: (o) => o.items.length,
    data: (o) => ({ items: o.items }),
  },
  hooks: {
    requested: (i) => i.count,
    cost: (n, costs) => calculateCost('hooks', { count: n }, costs),
    async prepare(i, catalog) {
      const genres = i.genre_id ? await catalog.resolveGenres([i.genre_id]) : [];
      return { genres, genre: genres[0] ?? null, preset: await catalog.resolvePreset(i.preset_id) };
    },
    execute: (ai, i, prep) => ai.generateHooks(i, prep),
    delivered: (o) => o.items.length,
    data: (o) => ({ items: o.items }),
  },
  story_idea: {
    requested: () => 1,
    cost: (n, costs) => calculateCost('story_idea', {}, costs),
    async prepare(i, catalog) {
      const genres = i.genre_id ? await catalog.resolveGenres([i.genre_id]) : [];
      return { genres, genre: genres[0] ?? null, preset: await catalog.resolvePreset(i.preset_id) };
    },
    execute: (ai, i, prep) => ai.generateStory(i, prep),
    delivered: () => 1,
    data: (o) => ({ item: o.item }),
  },
  series: {
    requested: (i) => i.episode_count,
    cost: (n, costs) => calculateCost('series', { episodes: n }, costs),
    async prepare(i, catalog) {
      return { genres: await catalog.resolveGenres(i.genre_ids), preset: await catalog.resolvePreset(i.preset_id) };
    },
    execute: (ai, i, prep) => ai.generateSeries(i, prep),
    delivered: (o) => o.item.episodes.length,
    data: (o) => ({ item: o.item }),
  },
};

export const GENERATION_TYPES = Object.keys(SPECS);

/**
 * One generation request, end to end:
 * validate -> entitlements -> usage log (pending) -> spend credits (atomic, idempotent) -> AI call
 * -> success: log + partial refund if fewer items than requested; failure: full refund + failed log.
 */
export function createGenerationService({ catalog, settings, entitlements, credits, usage, ai, provider, logger }) {
  async function run({ type, userId, input, requestId }) {
    const spec = SPECS[type];
    if (!provider.configured) throw E.aiUnavailable('AI provider is not configured');

    const { limits } = await entitlements.getPlanContext(userId);
    const prep = await spec.prepare(input, catalog);
    assertEntitled(type, input, limits, { genres: prep.genres });

    const costs = await settings.get('credit_costs');
    const requested = spec.requested(input);
    const cost = spec.cost(requested, costs);

    const started = await usage.start({ userId, requestId, type, input, cost });
    if (started.existing) {
      const row = started.existing;
      const wallet = await credits.wallet(userId);
      return {
        data: row.output_json ?? {},
        meta: {
          usage_id: row.id, cost: row.credits_cost, refunded: row.credits_refunded, balance: wallet.balance,
          provider: row.provider, model: row.model, requested, delivered: row.item_count, language: input.language, replayed: true,
        },
      };
    }
    const log = started.log;

    try {
      await credits.spend({ userId, amount: cost, usageId: log.id, reason: `Generation: ${type}` });
    } catch (err) {
      await usage.finish(log.id, { status: 'failed', credits_cost: 0, error_code: err.code ?? 'INTERNAL', error_message: String(err.message).slice(0, 300) }).catch(() => {});
      throw err;
    }

    const t0 = Date.now();
    try {
      const out = await spec.execute(ai, input, prep);
      const delivered = spec.delivered(out);
      if (delivered < 1) throw new AppError(502, 'AI_BAD_RESPONSE', 'The AI did not return usable results. Please try again.');
      const finalCost = delivered >= requested ? cost : Math.min(cost, spec.cost(delivered, costs));
      const refundAmount = cost - finalCost;
      let balance;
      if (refundAmount > 0) {
        const r = await credits.refund({ userId, usageId: log.id, amount: refundAmount, reason: `Partial delivery (${delivered}/${requested})` });
        balance = r.balance;
      }
      const data = spec.data(out);
      await usage.finish(log.id, {
        status: 'success', item_count: delivered, output_json: data, provider: provider.name, model: out.model ?? provider.model,
        prompt_tokens: out.usage?.prompt_tokens ?? null, completion_tokens: out.usage?.completion_tokens ?? null,
        latency_ms: Date.now() - t0, credits_refunded: refundAmount,
      });
      if (balance === undefined) balance = (await credits.wallet(userId)).balance;
      return {
        data,
        meta: {
          usage_id: log.id, cost, refunded: refundAmount, balance, provider: provider.name, model: out.model ?? provider.model,
          requested, delivered, language: input.language,
        },
      };
    } catch (err) {
      let refunded = 0;
      try {
        refunded = (await credits.refund({ userId, usageId: log.id, reason: 'Refund: generation failed' })).refunded ?? 0;
      } catch (refundErr) {
        logger.error('refund_failed', { usageId: log.id, userId, message: refundErr.message });
      }
      const appErr = err instanceof AppError ? err : new AppError(502, 'AI_BAD_RESPONSE', 'The AI returned an unusable response. Please try again.');
      if (!(err instanceof AppError)) logger.error('generation_unexpected_error', { usageId: log.id, message: err?.message });
      await usage.finish(log.id, {
        status: 'failed', provider: provider.name, model: provider.model, latency_ms: Date.now() - t0,
        credits_refunded: refunded, error_code: appErr.code, error_message: String(appErr.message).slice(0, 300),
      }).catch((e) => logger.error('usage_log_update_failed', { usageId: log.id, message: e.message }));
      throw appErr;
    }
  }

  return { run, SPECS };
}
