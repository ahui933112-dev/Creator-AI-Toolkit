import { send } from '../utils/http.js';
import { buildMeta } from '../utils/constants.js';
import { publicPlan } from '../services/entitlements.js';

export function publicController({ services, env }) {
  return {
    health: (req, res) => send(res, { status: 'ok', time: new Date().toISOString() }),
    meta: (req, res) => send(res, buildMeta()),
    async plans(req, res) {
      send(res, (await services.catalog.activePlans()).map(publicPlan));
    },
    async genres(req, res) {
      const genres = await services.catalog.genres();
      let basicOnly = false;
      if (req.user) {
        const { limits } = await services.entitlements.getPlanContext(req.user.id);
        basicOnly = limits.basic_genres_only;
      }
      send(res, genres.map((g) => ({ ...g, locked: basicOnly && !g.is_basic })));
    },
    async storyPresets(req, res) {
      send(res, await services.catalog.publicPresets());
    },
  };
}
