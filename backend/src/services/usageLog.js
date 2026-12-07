import { must } from '../utils/db.js';
import { E } from '../utils/errors.js';
import { pageRange, pageMeta } from '../utils/pagination.js';

const LIST_COLUMNS = 'id,generation_type,status,credits_cost,credits_refunded,item_count,input_json,provider,model,latency_ms,error_code,error_message,created_at';

export function createUsageLogService({ db }) {
  return {
    /** Insert a pending row. Returns {log} or {existing} when the same X-Request-Id was already used. */
    async start({ userId, requestId, type, input, cost }) {
      const res = await db.from('usage_logs').insert({
        user_id: userId, request_id: requestId ?? null, generation_type: type, status: 'pending', credits_cost: cost, input_json: input,
      }).select('*').single();
      if (res.error) {
        if (res.error.code === '23505' && requestId) {
          const existing = must(await db.from('usage_logs').select('*').eq('user_id', userId).eq('request_id', requestId).maybeSingle());
          if (existing?.status === 'success') return { existing };
          if (existing?.status === 'pending') throw E.duplicateRequest();
          throw E.duplicateRequest('This request id was already used and failed. Retry with a new X-Request-Id.');
        }
        must(res);
      }
      return { log: res.data };
    },
    async finish(id, patch) {
      must(await db.from('usage_logs').update({ ...patch, completed_at: new Date().toISOString() }).eq('id', id));
    },
    async list(userId, { page, limit, type, status }) {
      const { from, to } = pageRange({ page, limit });
      let q = db.from('usage_logs').select(LIST_COLUMNS, { count: 'exact' }).eq('user_id', userId)
        .order('created_at', { ascending: false }).range(from, to);
      if (type) q = q.eq('generation_type', type);
      if (status) q = q.eq('status', status);
      const res = await q;
      must(res);
      return { rows: res.data ?? [], meta: pageMeta({ page, limit }, res.count) };
    },
    async get(userId, id) {
      const row = must(await db.from('usage_logs').select(`${LIST_COLUMNS},output_json`).eq('user_id', userId).eq('id', id).maybeSingle());
      if (!row) throw E.notFound('Generation');
      return row;
    },
  };
}
