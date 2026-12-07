import { send } from '../utils/http.js';
import { E } from '../utils/errors.js';
import { settingSchemas } from '../validators/admin.js';
import { SETTING_KEYS } from '../utils/constants.js';

export function adminController({ services }) {
  const { admin, audit, crud, credits, settings, catalog } = services;
  const crudHandlers = (key, entity, filtersFrom = () => ({})) => ({
    async list(req, res) {
      const q = req.valid.query;
      const { rows, meta } = await crud[key].list(filtersFrom(q), { page: q.page, limit: q.limit });
      send(res, rows, meta);
    },
    async create(req, res) {
      const row = await crud[key].create(req.valid.body);
      await audit.log(req, `${entity}.create`, entity, row.id, { name: row.name ?? row.key });
      send(res, row, undefined, 201);
    },
    async update(req, res) {
      const row = await crud[key].update(req.valid.params.id, req.valid.body);
      await audit.log(req, `${entity}.update`, entity, row.id, { fields: Object.keys(req.valid.body) });
      send(res, row);
    },
    async remove(req, res) {
      const out = await crud[key].remove(req.valid.params.id);
      await audit.log(req, `${entity}.delete`, entity, out.id);
      send(res, out);
    },
  });

  return {
    stats: async (req, res) => send(res, await admin.stats()),

    genres: crudHandlers('genres', 'genre', (q) => ({ category: q.category, __q: q.q ? { column: 'name', value: q.q } : undefined })),
    subgenres: crudHandlers('subgenres', 'subgenre', (q) => ({ genre_id: q.genre_id })),
    presets: crudHandlers('presets', 'story_preset'),

    async users(req, res) {
      const { rows, meta } = await admin.listUsers(req.valid.query);
      send(res, rows, meta);
    },
    async updateUser(req, res) {
      const row = await admin.updateUser(req.user.id, req.valid.params.id, req.valid.body);
      await audit.log(req, 'user.update', 'user', row.id, { fields: req.valid.body });
      send(res, row);
    },
    async adjustCredits(req, res) {
      const { amount, reason } = req.valid.body;
      await admin.getUser(req.valid.params.id);
      const r = await credits.adjust({ userId: req.valid.params.id, amount, reason, adminId: req.user.id });
      await audit.log(req, 'credits.adjust', 'user', req.valid.params.id, { amount, reason });
      send(res, { balance: r.balance });
    },
    async userCredits(req, res) {
      const { rows, meta } = await credits.history(req.valid.params.id, req.valid.query);
      send(res, rows, meta);
    },
    async assignPlan(req, res) {
      const sub = await admin.assignPlan(req.user.id, req.valid.params.id, req.valid.body);
      await audit.log(req, 'subscription.assign', 'user', req.valid.params.id, req.valid.body);
      send(res, sub);
    },
    async subscriptions(req, res) {
      const { rows, meta } = await admin.listSubscriptions(req.valid.query);
      send(res, rows, meta);
    },

    async plans(req, res) {
      services.catalog.invalidate();
      send(res, await catalog.plans());
    },
    async updatePlan(req, res) {
      const row = await admin.updatePlan(req.valid.params.id, req.valid.body);
      catalog.invalidate();
      await audit.log(req, 'plan.update', 'plan', row.id, { fields: req.valid.body });
      send(res, row);
    },

    settings: async (req, res) => send(res, await settings.getAll()),
    async updateSetting(req, res) {
      const { key, value } = req.valid.body;
      if (!SETTING_KEYS.includes(key)) throw E.validation('Unknown setting key');
      const parsed = settingSchemas[key].safeParse(value);
      if (!parsed.success) throw E.validation('Invalid setting value', parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
      const saved = await settings.set(key, parsed.data, req.user.id);
      await audit.log(req, 'settings.update', 'setting', key, { value: parsed.data });
      send(res, { key, value: saved });
    },

    aiConfig: async (req, res) => send(res, await admin.aiConfig()),
    async testAi(req, res) {
      const result = await admin.testAi();
      await audit.log(req, 'ai.test', 'ai_config', 'provider', { ok: true });
      send(res, result);
    },

    async usage(req, res) { send(res, await admin.usage(req.valid.query.days)); },
    async generations(req, res) {
      const { rows, meta } = await admin.generations(req.valid.query);
      send(res, rows, meta);
    },
    async generation(req, res) { send(res, await admin.generation(req.valid.params.id)); },
    async auditLogs(req, res) {
      const { rows, meta } = await audit.list(req.valid.query);
      send(res, rows, meta);
    },
  };
}
