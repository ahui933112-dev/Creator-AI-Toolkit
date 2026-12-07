import { E } from '../utils/errors.js';
import { must } from '../utils/db.js';

export const DEFAULT_LIMITS = {
  max_titles_per_request: 10, max_hooks_per_request: 5, max_genres_per_request: 2, max_series_episodes: 0,
  max_saved_projects: 20, series_enabled: false, bulk_enabled: false, presets_enabled: false,
  advanced_controls: false, basic_genres_only: true,
};

export const mergeLimits = (limits) => ({ ...DEFAULT_LIMITS, ...(limits ?? {}) });

export function publicPlan(plan) {
  return {
    id: plan.id, name: plan.name, description: plan.description, price_cents: plan.price_cents, currency: plan.currency,
    billing_period: 'month', monthly_credits: plan.monthly_credits, features: plan.features ?? [],
    limits: mergeLimits(plan.limits), sort_order: plan.sort_order,
  };
}

/**
 * Pure checks. `genres` = resolved genre rows ({is_basic}) used by the request.
 * Throws PLAN_FEATURE_LOCKED / PLAN_LIMIT.
 */
export function assertEntitled(type, input, limits, { genres = [] } = {}) {
  const lock = (feature, plan) => { throw E.planLocked(feature, plan); };
  const L = mergeLimits(limits);

  if (L.basic_genres_only && genres.some((g) => g && g.is_basic === false)) lock('all_genres', 'creator');
  if (input.preset_id && !L.presets_enabled) lock('story_presets', 'creator');
  if (input.additional_instructions && !L.advanced_controls) lock('additional_instructions', 'pro');
  if (type !== 'series' && input.story_mode && input.story_mode !== 'standalone' && !L.advanced_controls) lock('story_mode', 'pro');

  switch (type) {
    case 'titles':
      if (input.count > 20 && !L.bulk_enabled) lock('bulk_generation', 'pro');
      if (input.count > L.max_titles_per_request) throw E.planLimit('max_titles_per_request', L.max_titles_per_request);
      if ((input.genre_ids?.length ?? 0) > L.max_genres_per_request) throw E.planLimit('max_genres_per_request', L.max_genres_per_request);
      if (input.exclude_titles?.length && !L.advanced_controls) lock('exclude_titles', 'pro');
      break;
    case 'hooks':
      if (input.count > L.max_hooks_per_request) throw E.planLimit('max_hooks_per_request', L.max_hooks_per_request);
      break;
    case 'series':
      if (!L.series_enabled) lock('series_generator', 'creator');
      if (input.episode_count > L.max_series_episodes) throw E.planLimit('max_series_episodes', L.max_series_episodes);
      if ((input.genre_ids?.length ?? 0) > L.max_genres_per_request) throw E.planLimit('max_genres_per_request', L.max_genres_per_request);
      break;
    default:
  }
}

export function createEntitlementService({ db, catalog }) {
  return {
    // Runs lazy subscription renewal, then returns plan + merged limits.
    async getPlanContext(userId) {
      const subscription = must(await db.rpc('renew_subscription_if_due', { p_user: userId }));
      const plan = await catalog.getPlan(subscription.plan_id);
      return { subscription, plan, limits: mergeLimits(plan.limits) };
    },
    assertEntitled,
  };
}
