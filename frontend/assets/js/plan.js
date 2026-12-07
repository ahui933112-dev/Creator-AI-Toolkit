import { limits } from './store.js';

// Which plan unlocks which feature (display only; the backend enforces it).
export const FEATURE_PLAN = { presets: 'Creator', series: 'Creator', advanced: 'Pro', bulk: 'Pro' };

export function allowed(feature) {
  const l = limits();
  switch (feature) {
    case 'presets': return !!l.presets_enabled;
    case 'series': return !!l.series_enabled;
    case 'advanced': return !!l.advanced_controls;
    case 'bulk': return !!l.bulk_enabled;
    default: return true;
  }
}

export const maxTitles = () => Number(limits().max_titles_per_request) || 10;
export const maxHooks = () => Number(limits().max_hooks_per_request) || 5;
export const maxGenres = () => Number(limits().max_genres_per_request) || 1;
export const maxEpisodes = () => Number(limits().max_series_episodes) || 0;
