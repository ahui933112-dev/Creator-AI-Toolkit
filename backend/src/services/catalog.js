import { createTtlCache } from '../utils/cache.js';
import { must } from '../utils/db.js';
import { E } from '../utils/errors.js';

// Genres, subgenres, presets and plans: small, rarely-changing tables cached for 60s.
export function createCatalogService(db, { ttlMs = 60_000 } = {}) {
  const cache = createTtlCache(ttlMs);

  async function genres() {
    const hit = cache.get('genres');
    if (hit) return hit;
    const rows = must(
      await db.from('genres').select('id,name,category,description,is_active,is_basic,sort_order,subgenres(id,name,is_active,sort_order)')
        .eq('is_active', true).order('sort_order', { ascending: true }),
    );
    const list = (rows ?? []).map((g) => ({
      id: g.id, name: g.name, category: g.category, description: g.description, sort_order: g.sort_order, is_basic: g.is_basic,
      subgenres: (g.subgenres ?? []).filter((s) => s.is_active).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        .map((s) => ({ id: s.id, name: s.name })),
    }));
    return cache.set('genres', list);
  }

  async function presets() {
    const hit = cache.get('presets');
    if (hit) return hit;
    const rows = must(await db.from('story_presets').select('id,key,name,description,instructions,sort_order').eq('is_active', true).order('sort_order'));
    return cache.set('presets', rows ?? []);
  }

  async function plans() {
    const hit = cache.get('plans');
    if (hit) return hit;
    const rows = must(await db.from('plans').select('*').order('sort_order'));
    return cache.set('plans', rows ?? []);
  }

  return {
    genres,
    presets,
    plans,
    async publicPresets() { return (await presets()).map(({ instructions, ...rest }) => rest); },
    async activePlans() { return (await plans()).filter((p) => p.is_active); },
    async getPlan(id) {
      const plan = (await plans()).find((p) => p.id === id);
      if (!plan) throw E.notFound('Plan');
      return plan;
    },
    // Resolve genre ids into rows; unknown/inactive ids are a validation error.
    async resolveGenres(ids = []) {
      if (!ids.length) return [];
      const all = await genres();
      return ids.map((id) => {
        const g = all.find((x) => x.id === id);
        if (!g) throw E.validation('Unknown or inactive genre', [{ path: 'genre_ids', message: id }]);
        return g;
      });
    },
    async resolveSubgenres(ids = []) {
      if (!ids.length) return [];
      const all = await genres();
      const flat = all.flatMap((g) => g.subgenres.map((s) => ({ ...s, genre: g.name })));
      return ids.map((id) => {
        const s = flat.find((x) => x.id === id);
        if (!s) throw E.validation('Unknown or inactive subgenre', [{ path: 'subgenre_ids', message: id }]);
        return s;
      });
    },
    async resolvePreset(id) {
      if (!id) return null;
      const p = (await presets()).find((x) => x.id === id);
      if (!p) throw E.validation('Unknown or inactive story preset', [{ path: 'preset_id', message: id }]);
      return p;
    },
    invalidate() { cache.clear(); },
  };
}
