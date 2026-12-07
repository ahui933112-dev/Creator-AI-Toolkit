import { must } from '../utils/db.js';
import { E } from '../utils/errors.js';
import { pageRange, pageMeta } from '../utils/pagination.js';

const toInt = (v, def = 0) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : def);

/**
 * Cost calculation. ALWAYS done server side from system_settings.credit_costs.
 * titles = ceil(count/5)*titles_per_5 ; hooks = ceil(count/5)*hooks_per_5 ; story_idea ; series = base + episodes*per_episode. Min 1.
 */
export function calculateCost(type, { count = 1, episodes = 1 } = {}, costs) {
  const c = costs;
  let cost;
  switch (type) {
    case 'titles': cost = Math.ceil(Math.max(1, toInt(count, 1)) / 5) * toInt(c.titles_per_5); break;
    case 'hooks': cost = Math.ceil(Math.max(1, toInt(count, 1)) / 5) * toInt(c.hooks_per_5); break;
    case 'story_idea': cost = toInt(c.story_idea); break;
    case 'series': cost = toInt(c.series_base) + Math.max(1, toInt(episodes, 1)) * toInt(c.series_per_episode); break;
    default: throw new Error(`Unknown generation type ${type}`);
  }
  return Math.max(1, cost);
}

export function createCreditService({ db }) {
  async function wallet(userId) {
    const row = must(await db.from('credit_wallets').select('balance,lifetime_granted,lifetime_spent').eq('user_id', userId).maybeSingle());
    if (!row) throw E.notFound('Wallet');
    return row;
  }

  return {
    wallet,
    // Atomic + idempotent via the spend_credits RPC (row lock, unique idempotency key, CHECK balance >= 0).
    async spend({ userId, amount, usageId, reason }) {
      const { data, error } = await db.rpc('spend_credits', {
        p_user: userId, p_amount: amount, p_reason: reason, p_idem: `usage:${usageId}`, p_reference: usageId,
      });
      if (error) {
        if (String(error.message).includes('INSUFFICIENT_CREDITS')) {
          const w = await wallet(userId).catch(() => ({ balance: 0 }));
          throw E.insufficientCredits(amount, w.balance);
        }
        must({ error });
      }
      return data;
    },
    async refund({ userId, usageId, amount = null, reason }) {
      return must(await db.rpc('refund_credits', { p_user: userId, p_usage: usageId, p_amount: amount, p_reason: reason }));
    },
    async adjust({ userId, amount, reason, adminId }) {
      return must(await db.rpc('grant_credits', {
        p_user: userId, p_amount: amount, p_type: 'adjustment', p_reason: reason, p_idem: null, p_created_by: adminId, p_reference: null,
      }));
    },
    async history(userId, { page, limit, type }) {
      const { from, to } = pageRange({ page, limit });
      let q = db.from('credit_transactions').select('id,amount,type,balance_after,reason,reference_id,created_at', { count: 'exact' })
        .eq('user_id', userId).order('created_at', { ascending: false }).range(from, to);
      if (type) q = q.eq('type', type);
      const res = await q;
      must(res);
      return { rows: res.data ?? [], meta: pageMeta({ page, limit }, res.count) };
    },
  };
}
