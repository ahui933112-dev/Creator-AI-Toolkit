import { must } from '../utils/db.js';
import { E } from '../utils/errors.js';
import { pageRange, pageMeta } from '../utils/pagination.js';
import { escapeLike } from '../utils/sanitize.js';

const COLS = 'id,project_type,title,genre_id,content_json,created_at,updated_at,genres(name)';

const shape = (row, favs) => ({
  id: row.id, project_type: row.project_type, title: row.title, genre_id: row.genre_id,
  genre_name: row.genres?.name ?? null, content_json: row.content_json, is_favorite: favs.has(row.id),
  created_at: row.created_at, updated_at: row.updated_at,
});

const endOfDay = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T23:59:59.999Z` : d);

export function createProjectService({ db }) {
  async function favoriteSet(userId, ids) {
    if (!ids.length) return new Set();
    const rows = must(await db.from('favorites').select('project_id').eq('user_id', userId).in('project_id', ids));
    return new Set((rows ?? []).map((r) => r.project_id));
  }

  async function countProjects(userId) {
    const res = await db.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', userId);
    must(res);
    return res.count ?? 0;
  }

  async function assertCapacity(userId, limits) {
    const max = limits.max_saved_projects;
    if ((await countProjects(userId)) >= max) throw E.planLimit('max_saved_projects', max);
  }

  async function getOne(userId, id) {
    const row = must(await db.from('projects').select(COLS).eq('id', id).eq('user_id', userId).maybeSingle());
    if (!row) throw E.notFound('Project');
    return shape(row, await favoriteSet(userId, [id]));
  }

  async function setFavorite(userId, id, on) {
    await getOne(userId, id);
    if (on) must(await db.from('favorites').upsert({ user_id: userId, project_id: id }, { onConflict: 'user_id,project_id', ignoreDuplicates: true }));
    else must(await db.from('favorites').delete().eq('user_id', userId).eq('project_id', id));
  }

  return {
    getOne,
    setFavorite,
    async list(userId, q) {
      const { from, to } = pageRange(q);
      let query = db.from('projects').select(COLS, { count: 'exact' }).eq('user_id', userId);
      if (q.favorite === true) {
        const favs = must(await db.from('favorites').select('project_id').eq('user_id', userId).order('created_at', { ascending: false }).limit(300));
        const ids = (favs ?? []).map((f) => f.project_id);
        if (!ids.length) return { rows: [], meta: pageMeta(q, 0) };
        query = query.in('id', ids);
      }
      if (q.type) query = query.eq('project_type', q.type);
      if (q.genre_id) query = query.eq('genre_id', q.genre_id);
      if (q.q) query = query.ilike('search_text', `%${escapeLike(q.q.toLowerCase())}%`);
      if (q.from) query = query.gte('created_at', q.from);
      if (q.to) query = query.lte('created_at', endOfDay(q.to));
      if (q.sort === 'oldest') query = query.order('created_at', { ascending: true });
      else if (q.sort === 'title') query = query.order('title', { ascending: true });
      else query = query.order('created_at', { ascending: false });
      const res = await query.range(from, to);
      must(res);
      const rows = res.data ?? [];
      const favs = await favoriteSet(userId, rows.map((r) => r.id));
      return { rows: rows.map((r) => shape(r, favs)), meta: pageMeta(q, res.count) };
    },
    async create(userId, body, limits) {
      await assertCapacity(userId, limits);
      const row = must(await db.from('projects').insert({
        user_id: userId, project_type: body.project_type, title: body.title, genre_id: body.genre_id ?? null, content_json: body.content_json,
      }).select(COLS).single());
      if (body.favorite) await setFavorite(userId, row.id, true);
      return shape(row, new Set(body.favorite ? [row.id] : []));
    },
    async update(userId, id, body) {
      const patch = {};
      if (body.title !== undefined) patch.title = body.title;
      if (body.genre_id !== undefined) patch.genre_id = body.genre_id;
      if (body.content_json !== undefined) patch.content_json = body.content_json;
      if (Object.keys(patch).length) {
        const row = must(await db.from('projects').update(patch).eq('id', id).eq('user_id', userId).select('id').maybeSingle());
        if (!row) throw E.notFound('Project');
      }
      if (body.is_favorite !== undefined) await setFavorite(userId, id, body.is_favorite);
      return getOne(userId, id);
    },
    async remove(userId, id) {
      const row = must(await db.from('projects').delete().eq('id', id).eq('user_id', userId).select('id').maybeSingle());
      if (!row) throw E.notFound('Project');
      return { id };
    },
    async duplicate(userId, id, limits) {
      const src = await getOne(userId, id);
      await assertCapacity(userId, limits);
      const row = must(await db.from('projects').insert({
        user_id: userId, project_type: src.project_type, title: `${src.title} (copy)`.slice(0, 300), genre_id: src.genre_id, content_json: src.content_json,
      }).select(COLS).single());
      return shape(row, new Set());
    },
  };
}
