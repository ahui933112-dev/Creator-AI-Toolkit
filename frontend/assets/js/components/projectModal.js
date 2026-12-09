import { h, icon } from '../dom.js';
import { openModal, toastOk, badge } from '../ui.js';
import { copyText, downloadFile, fmtDate, projectToText, safeFilename } from '../format.js';
import { navigate } from '../router.js';
import { labelOf } from '../meta.js';
import { renderContent } from './views.js';
import { t } from '../i18n/index.js';

export const TYPE_LABEL = { title: 'Title', hook: 'Hook', story_idea: 'Story idea', series: 'Series' };
export const TYPE_ICON = { title: 'type', hook: 'zap', story_idea: 'book', series: 'layers' };

export function exportProject(p, format) {
  const base = safeFilename(p.title);
  if (format === 'json') downloadFile(`${base}.json`, JSON.stringify(p, null, 2), 'application/json');
  else downloadFile(`${base}.txt`, projectToText(p));
}

export function openProjectModal(p) {
  const actions = [
    h('button', { class: 'btn btn-sm', type: 'button', onClick: async () => { await copyText(projectToText(p)); toastOk(t('Copied')); } }, icon('copy', 15), t('Copy')),
    h('button', { class: 'btn btn-sm', type: 'button', onClick: () => exportProject(p, 'txt') }, icon('download', 15), t('Export TXT')),
    h('button', { class: 'btn btn-sm', type: 'button', onClick: () => exportProject(p, 'json') }, icon('download', 15), t('Export JSON')),
    p.project_type === 'series'
      ? h('button', { class: 'btn btn-sm btn-primary', type: 'button', onClick: () => { m.close(); navigate(`/series?project=${p.id}`); } }, icon('layers', 15), t('Generate next episodes'))
      : null,
  ];
  const meta = h('div', { class: 'row meta-row' },
    badge(TYPE_LABEL[p.project_type] ? t(TYPE_LABEL[p.project_type]) : p.project_type, 'blue'),
    p.genre_name ? badge(t(p.genre_name), 'gray') : null,
    p.is_favorite ? badge(t('Favorite'), 'pink') : null,
    h('span', { class: 'muted small' }, t('Saved {date}', { date: fmtDate(p.created_at) })));
  const m = openModal({
    title: p.title, size: 'lg',
    content: h('div', { class: 'stack' }, meta, renderContent(p.project_type, p.content_json)),
    footer: actions,
  });
  return m;
}

export { labelOf };
