import { h, icon } from '../dom.js';
import { openModal, toastOk, badge } from '../ui.js';
import { copyText, downloadFile, fmtDate, projectToText, safeFilename } from '../format.js';
import { navigate } from '../router.js';
import { labelOf } from '../meta.js';
import { renderContent } from './views.js';

export const TYPE_LABEL = { title: 'Title', hook: 'Hook', story_idea: 'Story idea', series: 'Series' };
export const TYPE_ICON = { title: 'type', hook: 'zap', story_idea: 'book', series: 'layers' };

export function exportProject(p, format) {
  const base = safeFilename(p.title);
  if (format === 'json') downloadFile(`${base}.json`, JSON.stringify(p, null, 2), 'application/json');
  else downloadFile(`${base}.txt`, projectToText(p));
}

export function openProjectModal(p) {
  const actions = [
    h('button', { class: 'btn btn-sm', type: 'button', onClick: async () => { await copyText(projectToText(p)); toastOk('Copied'); } }, icon('copy', 15), 'Copy'),
    h('button', { class: 'btn btn-sm', type: 'button', onClick: () => exportProject(p, 'txt') }, icon('download', 15), 'Export TXT'),
    h('button', { class: 'btn btn-sm', type: 'button', onClick: () => exportProject(p, 'json') }, icon('download', 15), 'Export JSON'),
    p.project_type === 'series'
      ? h('button', { class: 'btn btn-sm btn-primary', type: 'button', onClick: () => { m.close(); navigate(`/series?project=${p.id}`); } }, icon('layers', 15), 'Generate next episodes')
      : null,
  ];
  const meta = h('div', { class: 'row meta-row' },
    badge(TYPE_LABEL[p.project_type] || p.project_type, 'blue'),
    p.genre_name ? badge(p.genre_name, 'gray') : null,
    p.is_favorite ? badge('Favorite', 'pink') : null,
    h('span', { class: 'muted small' }, `Saved ${fmtDate(p.created_at)}`));
  const m = openModal({
    title: p.title, size: 'lg',
    content: h('div', { class: 'stack' }, meta, renderContent(p.project_type, p.content_json)),
    footer: actions,
  });
  return m;
}

export { labelOf };
