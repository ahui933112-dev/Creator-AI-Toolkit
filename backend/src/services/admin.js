import { must, fetchAll } from '../utils/db.js';
import { E } from '../utils/errors.js';
import { pageRange, pageMeta } from '../utils/pagination.js';
import { escapeLike } from '../utils/sanitize.js';

const day = (iso) => String(iso).slice(0, 10);
const inChunks = async (ids, size, fn) => {
  const out = [];
  for (let i = 0; i < ids.length; i += size) out.push(...((await fn(ids.slice(i, i + size))) ?? []));
  return out;
};

export function createAdminService({ db, env, provider, settings }) {
  const head = async (table, apply = (q) => q) => {
    const res = await apply(db.from(table).select('id', { count: 'exact', head: true }));
    must(res);
    return res.count ?? 0;
  };

  return {
    async stats() {
      const since = new Date(Date.now() - 7 * 86400_000).toISOString();
      const [usersTotal, usersNew, projectsTotal, genTotal, genOk, genFail, wallets, subs] = await Promise.all([
        head('profiles'),
        head('profiles', (q) => q.gte('created_at', since)),
        head('projects'),
        head('usage_logs'),
        head('usage_logs', (q) => q.eq('status', 'success')),
        head('usage_logs', (q) => q.eq('status', 'failed')),
        fetchAll((from, to) => db.from('credit_wallets').select('lifetime_granted,lifetime_spent').range(from, to)),
        fetchAll((from, to) => db.from('subscriptions').select('plan_id').eq('status', 'active').range(from, to)),
      ]);
      const byPlan = { free: 0, creator: 0, pro: 0 };
      for (const s of subs) byPlan[s.plan_id] = (byPlan[s.plan_id] ?? 0) + 1;
      return {
        users_total: usersTotal, users_new_7d: usersNew, projects_total: projectsTotal,
        generations_total: genTotal, generations_success: genOk, generations_failed: genFail,
        credits_spent_total: wallets.reduce((a, w) => a + Number(w.lifetime_spent), 0),
        credits_granted_total: wallets.reduce((a, w) => a + Number(w.lifetime_granted), 0),
        subscriptions_by_plan: byPlan,
      };
    },

    async listUsers({ page, limit, q }) {
      const { from, to } = pageRange({ page, limit });
      let query = db.from('profiles').select('id,email,display_name,role,is_suspended,created_at', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to);
      if (q) {
        const p = `%${escapeLike(q)}%`;
        query = query.or(`email.ilike.${p},display_name.ilike.${p}`);
      }
      const res = await query;
      must(res);
      const rows = res.data ?? [];
      const ids = rows.map((r) => r.id);
      const [wallets, subs] = ids.length
        ? await Promise.all([
          db.from('credit_wallets').select('user_id,balance').in('user_id', ids).then(must),
          db.from('subscriptions').select('user_id,plan_id').eq('status', 'active').in('user_id', ids).then(must),
        ])
        : [[], []];
      const bal = new Map(wallets.map((w) => [w.user_id, w.balance]));
      const plan = new Map(subs.map((s) => [s.user_id, s.plan_id]));
      return {
        rows: rows.map((r) => ({ ...r, plan_id: plan.get(r.id) ?? 'free', balance: bal.get(r.id) ?? 0 })),
        meta: pageMeta({ page, limit }, res.count),
      };
    },

    async getUser(id) {
      const row = must(await db.from('profiles').select('id,email,display_name,role,is_suspended,created_at').eq('id', id).maybeSingle());
      if (!row) throw E.notFound('User');
      return row;
    },

    async updateUser(adminId, id, patch) {
      if (id === adminId && (patch.role !== undefined || patch.is_suspended !== undefined)) {
        throw E.forbidden('You cannot change your own role or suspension status');
      }
      const row = must(await db.from('profiles').update(patch).eq('id', id).select('id,email,display_name,role,is_suspended,created_at').maybeSingle());
      if (!row) throw E.notFound('User');
      return row;
    },

    async assignPlan(adminId, userId, { plan_id, period_days, grant_credits }) {
      await this.getUser(userId);
      return must(await db.rpc('admin_assign_plan', {
        p_user: userId, p_plan: plan_id, p_period_days: period_days, p_grant: grant_credits, p_admin: adminId,
      }));
    },

    async listSubscriptions({ page, limit, plan_id, status }) {
      const { from, to } = pageRange({ page, limit });
      let q = db.from('subscriptions').select('id,user_id,plan_id,status,provider,current_period_start,current_period_end,created_at', { count: 'exact' })
        .order('created_at', { ascending: false }).range(from, to);
      if (plan_id) q = q.eq('plan_id', plan_id);
      if (status) q = q.eq('status', status);
      const res = await q;
      must(res);
      const rows = res.data ?? [];
      const ids = [...new Set(rows.map((r) => r.user_id))];
      const profiles = ids.length ? must(await db.from('profiles').select('id,email,display_name').in('id', ids)) : [];
      const map = new Map(profiles.map((p) => [p.id, p]));
      return { rows: rows.map((r) => ({ ...r, email: map.get(r.user_id)?.email ?? null, display_name: map.get(r.user_id)?.display_name ?? null })), meta: pageMeta({ page, limit }, res.count) };
    },

    async updatePlan(id, patch) {
      const row = must(await db.from('plans').update(patch).eq('id', id).select('*').maybeSingle());
      if (!row) throw E.notFound('Plan');
      return row;
    },

    async usage(days) {
      const since = new Date(Date.now() - days * 86400_000).toISOString();
      const rows = await fetchAll((from, to) => db.from('usage_logs')
        .select('user_id,generation_type,status,credits_cost,credits_refunded,created_at').gte('created_at', since).range(from, to));
      const byDay = new Map();
      for (let i = days - 1; i >= 0; i -= 1) byDay.set(day(new Date(Date.now() - i * 86400_000).toISOString()), { date: '', generations: 0, failed: 0, credits_spent: 0 });
      const byType = new Map();
      const byUser = new Map();
      for (const r of rows) {
        const net = r.status === 'success' ? r.credits_cost - r.credits_refunded : 0;
        const d = byDay.get(day(r.created_at));
        if (d) { d.generations += 1; if (r.status === 'failed') d.failed += 1; d.credits_spent += net; }
        const t = byType.get(r.generation_type) ?? { type: r.generation_type, count: 0, credits: 0 };
        t.count += 1; t.credits += net; byType.set(r.generation_type, t);
        const u = byUser.get(r.user_id) ?? { user_id: r.user_id, count: 0, credits: 0 };
        u.count += 1; u.credits += net; byUser.set(r.user_id, u);
      }
      const top = [...byUser.values()].sort((a, b) => b.count - a.count).slice(0, 10);
      const profiles = top.length ? must(await db.from('profiles').select('id,email').in('id', top.map((t) => t.user_id))) : [];
      const emails = new Map(profiles.map((p) => [p.id, p.email]));
      return {
        by_day: [...byDay.entries()].map(([date, v]) => ({ ...v, date })),
        by_type: [...byType.values()],
        top_users: top.map((t) => ({ ...t, email: emails.get(t.user_id) ?? null })),
      };
    },

    async generations({ page, limit, type, status, user_id }) {
      const { from, to } = pageRange({ page, limit });
      let q = db.from('usage_logs').select('id,user_id,generation_type,status,credits_cost,credits_refunded,item_count,input_json,provider,model,latency_ms,error_code,error_message,created_at', { count: 'exact' })
        .order('created_at', { ascending: false }).range(from, to);
      if (type) q = q.eq('generation_type', type);
      if (status) q = q.eq('status', status);
      if (user_id) q = q.eq('user_id', user_id);
      const res = await q;
      must(res);
      const rows = res.data ?? [];
      const ids = [...new Set(rows.map((r) => r.user_id))];
      const profiles = await inChunks(ids, 100, (chunk) => db.from('profiles').select('id,email').in('id', chunk).then(must));
      const emails = new Map(profiles.map((p) => [p.id, p.email]));
      return { rows: rows.map((r) => ({ ...r, email: emails.get(r.user_id) ?? null })), meta: pageMeta({ page, limit }, res.count) };
    },

    async generation(id) {
      const row = must(await db.from('usage_logs').select('*').eq('id', id).maybeSingle());
      if (!row) throw E.notFound('Generation');
      const p = must(await db.from('profiles').select('email').eq('id', row.user_id).maybeSingle());
      return { ...row, email: p?.email ?? null };
    },

    async aiConfig() {
      const params = await settings.get('ai_params');
      return {
        provider: env.AI_PROVIDER, model: env.AI_MODEL, base_url: env.AI_BASE_URL, api_key_configured: Boolean(env.AI_API_KEY),
        json_mode: env.AI_JSON_MODE, timeout_ms: env.AI_TIMEOUT_MS, max_retries: env.AI_MAX_RETRIES,
        temperature: params.temperature, max_output_tokens: params.max_output_tokens,
      };
    },

    async testAi() {
      if (!provider.configured) throw E.aiUnavailable('AI provider is not configured');
      const t0 = Date.now();
      const r = await provider.complete({
        system: 'Reply with the JSON object {"ok":true} and nothing else.', messages: [{ role: 'user', content: 'ping' }], temperature: 0, maxTokens: 30, json: true,
      });
      return { ok: true, latency_ms: Date.now() - t0, model: r.model ?? provider.model };
    },
  };
}

// Generic CRUD used for genres, subgenres and story presets.
export function createCrudService({ db, table, columns = '*', orderBy = [['sort_order', true]], onChange = () => {} }) {
  return {
    async list(filters = {}, { page = 1, limit = 100 } = {}) {
      const { from, to } = pageRange({ page, limit });
      let q = db.from(table).select(columns, { count: 'exact' });
      for (const [col, val] of Object.entries(filters)) {
        if (val === undefined || val === '') continue;
        if (col === '__q') q = q.ilike(val.column, `%${escapeLike(val.value)}%`);
        else q = q.eq(col, val);
      }
      for (const [col, asc] of orderBy) q = q.order(col, { ascending: asc });
      const res = await q.range(from, to);
      must(res);
      return { rows: res.data ?? [], meta: pageMeta({ page, limit }, res.count) };
    },
    async create(body) {
      const row = must(await db.from(table).insert(body).select(columns).single());
      onChange();
      return row;
    },
    async update(id, patch) {
      const row = must(await db.from(table).update(patch).eq('id', id).select(columns).maybeSingle());
      if (!row) throw E.notFound('Record');
      onChange();
      return row;
    },
    async remove(id) {
      const row = must(await db.from(table).delete().eq('id', id).select('id').maybeSingle());
      if (!row) throw E.notFound('Record');
      onChange();
      return { id };
    },
  };
}
