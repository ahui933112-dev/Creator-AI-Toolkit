import { api } from '../api.js';
import { genreIdByName } from '../meta.js';
import { clip } from '../format.js';
import { t } from '../i18n/index.js';

// Remembers which generated item is already a library project, so Save / Favorite never create duplicates.
const saved = new WeakMap();

export function projectTitle(type, item) {
  switch (type) {
    case 'title': return clip(item.title || t('Untitled'), 280);
    case 'hook': return clip(item.hook_text || t('Hook'), 120);
    case 'story_idea': return clip(item.story_title || item.title || t('Story idea'), 280);
    case 'series': return clip(item.series_name || t('Series'), 280);
    default: return t('Untitled');
  }
}

export function cleanContent(item) {
  const out = {};
  for (const [k, v] of Object.entries(item)) if (!k.startsWith('_')) out[k] = v;
  return out;
}

export const savedProject = (item) => saved.get(item);
export const linkProject = (item, project) => { saved.set(item, project); };

export async function saveItem(type, item, { genreId, favorite = false } = {}) {
  const existing = saved.get(item);
  if (existing) {
    if (favorite && !existing.is_favorite) {
      const r = await api.put(`/projects/${existing.id}/favorite`);
      saved.set(item, r.data);
      return r.data;
    }
    return existing;
  }
  const body = { project_type: type, title: projectTitle(type, item), content_json: cleanContent(item) };
  const gid = genreId || genreIdByName(item.genre);
  if (gid) body.genre_id = gid;
  if (favorite) body.favorite = true;
  const r = await api.post('/projects', body);
  saved.set(item, r.data);
  return r.data;
}

// Persist later edits (e.g. hook replaced, episodes appended) when the item is already saved.
export async function updateSaved(item) {
  const p = saved.get(item);
  if (!p) return null;
  const r = await api.patch(`/projects/${p.id}`, { content_json: cleanContent(item) });
  saved.set(item, r.data);
  return r.data;
}
