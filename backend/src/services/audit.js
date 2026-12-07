import { must } from '../utils/db.js';
import { clientIp } from '../utils/http.js';
import { pageRange, pageMeta } from '../utils/pagination.js';

export function createAuditService({ db, logger }) {
  return {
    // Audit failures must never be silent: surface them as 500 so an admin action is not performed unlogged.
    async log(req, action, entityType, entityId, details = {}) {
      const { error } = await db.from('admin_audit_logs').insert({
        admin_id: req.user.id, action, entity_type: entityType, entity_id: entityId == null ? null : String(entityId),
        details, ip: clientIp(req),
      });
      if (error) {
        logger.error('audit_write_failed', { action, message: error.message });
        must({ error });
      }
    },
    async list({ page, limit, action }) {
      const { from, to } = pageRange({ page, limit });
      let q = db.from('admin_audit_logs').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(from, to);
      if (action) q = q.eq('action', action);
      const res = await q;
      must(res);
      const rows = res.data ?? [];
      const ids = [...new Set(rows.map((r) => r.admin_id).filter(Boolean))];
      const emails = {};
      if (ids.length) {
        for (const p of must(await db.from('profiles').select('id,email').in('id', ids)) ?? []) emails[p.id] = p.email;
      }
      return { rows: rows.map((r) => ({ ...r, admin_email: emails[r.admin_id] ?? null })), meta: pageMeta({ page, limit }, res.count) };
    },
  };
}
