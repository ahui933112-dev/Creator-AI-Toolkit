import { DEFAULT_SETTINGS, SETTING_KEYS } from '../utils/constants.js';
import { createTtlCache } from '../utils/cache.js';
import { must } from '../utils/db.js';

// system_settings key/value store with a 60s in-process cache (changes made on another instance appear within a minute).
export function createSettingsService(db, { ttlMs = 60_000 } = {}) {
  const cache = createTtlCache(ttlMs);

  async function load() {
    const hit = cache.get('all');
    if (hit) return hit;
    const rows = must(await db.from('system_settings').select('key,value'));
    const all = {};
    for (const key of SETTING_KEYS) all[key] = { ...DEFAULT_SETTINGS[key] };
    for (const row of rows ?? []) {
      if (SETTING_KEYS.includes(row.key) && row.value && typeof row.value === 'object') {
        all[row.key] = { ...DEFAULT_SETTINGS[row.key], ...row.value };
      }
    }
    return cache.set('all', all);
  }

  return {
    async getAll() { return load(); },
    async get(key) { return (await load())[key]; },
    async set(key, value, adminId) {
      must(await db.from('system_settings').upsert({ key, value, updated_by: adminId ?? null, updated_at: new Date().toISOString() }));
      cache.clear();
      return (await load())[key];
    },
    invalidate() { cache.clear(); },
  };
}
