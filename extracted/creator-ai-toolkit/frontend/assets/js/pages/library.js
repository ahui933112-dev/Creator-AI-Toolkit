import { h, icon, mount as put } from '../dom.js';
import { api, fetchAll } from '../api.js';
import { state } from '../store.js';
import { replaceQuery } from '../router.js';
import { badge, confirmDialog, debounce, emptyState, errorState, pageHead, pager, skeletonCards, tabs, toastOk } from '../ui.js';
import { clip, copyText, downloadFile, fmtDate, projectToText, projectsToText } from '../format.js';
import { field, selectBox, textInput } from '../components/forms.js';
import { exportProject, openProjectModal, TYPE_ICON, TYPE_LABEL } from '../components/projectModal.js';
import { reportError } from '../components/errors.js';
import { navigate } from '../router.js';
import { withBusy } from '../ui.js';

const LIMIT = 20;

function preview(p) {
  const c = p.content_json || {};
  switch (p.project_type) {
    case 'title': return c.short_concept || c.hook;
    case 'hook': return [c.title && `For: ${c.title}`, c.opening_scene].filter(Boolean).join(' — ');
    case 'story_idea': return c.story_premise;
    case 'series': return c.series_premise;
    default: return '';
  }
}

export async function renderLibrary(root, ctx, { favoritesOnly = false } = {}) {
  const f = {
    type: ctx.query.type || '', q: ctx.query.q || '', genre_id: ctx.query.genre_id || '',
    from: '', to: '', sort: ctx.query.sort || 'recent', favorite: false, page: 1,
  };
  const listEl = h('div', { class: 'stack' });
  const pagerEl = h('div');

  const search = textInput({ type: 'search', value: f.q, placeholder: 'Search titles and content…', maxlength: 100 });
  search.setAttribute('aria-label', 'Search library');
  search.addEventListener('input', debounce(() => { f.q = search.value.trim(); f.page = 1; replaceQuery({ q: f.q }); load(); }, 300));
  const genre = selectBox(state.genres.map((g) => ({ value: g.id, label: g.name })), { value: f.genre_id, placeholder: 'All genres', onChange: () => { f.genre_id = genre.value; f.page = 1; load(); } });
  const from = textInput({ type: 'date', onInput: () => { f.from = from.value; f.page = 1; load(); } });
  const to = textInput({ type: 'date', onInput: () => { f.to = to.value; f.page = 1; load(); } });
  const sort = selectBox([{ value: 'recent', label: 'Most recent' }, { value: 'oldest', label: 'Oldest first' }, { value: 'title', label: 'Title A–Z' }], { value: f.sort, onChange: () => { f.sort = sort.value; f.page = 1; load(); } });
  const favToggle = favoritesOnly ? null : h('label', { class: 'row' }, h('input', { class: 'check', type: 'checkbox', onChange: (e) => { f.favorite = e.target.checked; f.page = 1; load(); } }), h('span', null, 'Favorites only'));

  const typeTabs = tabs([
    { value: '', label: 'All' }, { value: 'title', label: 'Titles' }, { value: 'hook', label: 'Hooks' },
    { value: 'story_idea', label: 'Story ideas' }, { value: 'series', label: 'Series' },
  ], f.type, (v) => { f.type = v; f.page = 1; replaceQuery({ type: v }); load(); });

  const query = () => ({
    type: f.type, genre_id: f.genre_id, q: f.q, favorite: favoritesOnly || f.favorite ? 'true' : '',
    from: f.from, to: f.to, sort: f.sort,
  });

  async function exportAll(format) {
    try {
      const rows = await fetchAll('/projects', query());
      if (!rows.length) { toastOk('Nothing to export'); return; }
      if (format === 'json') downloadFile(`library-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(rows, null, 2), 'application/json');
      else downloadFile(`library-${new Date().toISOString().slice(0, 10)}.txt`, projectsToText(rows));
      toastOk(`Exported ${rows.length} item${rows.length === 1 ? '' : 's'}`);
    } catch (e) { reportError(e); }
  }
  const expTxt = h('button', { class: 'btn btn-sm', type: 'button' }, icon('download', 15), 'Export all TXT');
  const expJson = h('button', { class: 'btn btn-sm', type: 'button' }, icon('download', 15), 'Export all JSON');
  expTxt.addEventListener('click', () => withBusy(expTxt, () => exportAll('txt')));
  expJson.addEventListener('click', () => withBusy(expJson, () => exportAll('json')));

  // ---------- row ----------
  function row(p) {
    const titleEl = h('button', { class: 'lib-title', type: 'button', onClick: () => openProjectModal(p) }, p.title);
    const head = h('div', { class: 'item-head' }, h('span', { class: 'row-icon' }, icon(TYPE_ICON[p.project_type] || 'folder', 18)), titleEl);
    const favBtn = h('button', { class: ['icon-btn', 'fav-btn', p.is_favorite && 'is-on'], type: 'button', 'aria-pressed': String(!!p.is_favorite), 'aria-label': 'Toggle favorite' }, icon('heart', 18));
    favBtn.addEventListener('click', async () => {
      try {
        const r = p.is_favorite ? await api.del(`/projects/${p.id}/favorite`) : await api.put(`/projects/${p.id}/favorite`);
        Object.assign(p, r.data);
        favBtn.classList.toggle('is-on', !!p.is_favorite);
        favBtn.setAttribute('aria-pressed', String(!!p.is_favorite));
        if (favoritesOnly && !p.is_favorite) { card.remove(); toastOk('Removed from favorites'); if (!listEl.children.length) load(); }
      } catch (e) { reportError(e); }
    });

    const rename = () => {
      const input = textInput({ value: p.title, maxlength: 300 });
      const save = h('button', { class: 'btn btn-sm btn-primary', type: 'button' }, 'Save');
      const cancel = h('button', { class: 'btn btn-sm btn-ghost', type: 'button' }, 'Cancel');
      const edit = h('div', { class: 'row grow' }, input, save, cancel);
      head.replaceChild(edit, titleEl);
      input.focus();
      const done = () => head.replaceChild(titleEl, edit);
      cancel.addEventListener('click', done);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save.click(); if (e.key === 'Escape') done(); });
      save.addEventListener('click', () => withBusy(save, async () => {
        const t = input.value.trim();
        if (!t) return;
        try {
          const r = await api.patch(`/projects/${p.id}`, { title: t });
          Object.assign(p, r.data);
          titleEl.textContent = p.title;
          done();
          toastOk('Renamed');
        } catch (e) { reportError(e); }
      }));
    };

    const btn = (label, ic, fn, cls = '') => h('button', { class: ['btn', 'btn-sm', cls], type: 'button', onClick: fn }, icon(ic, 15), h('span', null, label));
    const card = h('article', { class: 'card card-pad lib-item' },
      h('div', { class: 'row between' }, head, favBtn),
      preview(p) ? h('p', { class: 'muted lib-preview' }, clip(preview(p), 180)) : null,
      h('div', { class: 'row meta-row' }, badge(TYPE_LABEL[p.project_type] || p.project_type, 'blue'), p.genre_name ? badge(p.genre_name, 'gray') : null, h('span', { class: 'muted small' }, fmtDate(p.created_at))),
      h('div', { class: 'card-actions' },
        btn('View', 'search', () => openProjectModal(p)),
        btn('Rename', 'edit', rename),
        btn('Duplicate', 'duplicate', async () => { try { await api.post(`/projects/${p.id}/duplicate`); toastOk('Duplicated'); load(); } catch (e) { reportError(e); } }),
        btn('Copy', 'copy', async () => { await copyText(projectToText(p)); toastOk('Copied'); }),
        btn('TXT', 'download', () => exportProject(p, 'txt')),
        btn('JSON', 'download', () => exportProject(p, 'json')),
        p.project_type === 'series' ? btn('Next episodes', 'layers', () => navigate(`/series?project=${p.id}`)) : null,
        btn('Delete', 'trash', async () => {
          if (!(await confirmDialog({ title: 'Delete this item?', message: `“${p.title}” will be permanently deleted from your library.`, confirmText: 'Delete', danger: true }))) return;
          try { await api.del(`/projects/${p.id}`); card.remove(); toastOk('Deleted'); if (!listEl.children.length) load(); } catch (e) { reportError(e); }
        }, 'btn-danger-ghost')));
    return card;
  }

  async function load() {
    put(listEl, skeletonCards(3));
    put(pagerEl);
    try {
      const { data, meta } = await api.get('/projects', { ...query(), page: f.page, limit: LIMIT });
      if (!data.length) {
        const filtered = f.q || f.type || f.genre_id || f.from || f.to || f.favorite;
        put(listEl, emptyState({
          icon: favoritesOnly ? 'heart' : 'folder',
          title: filtered ? 'Nothing matches your filters' : favoritesOnly ? 'No favorites yet' : 'Your library is empty',
          text: filtered ? 'Try clearing the search or filters.' : 'Generate titles, hooks or stories and save them here.',
          action: filtered ? null : h('a', { class: 'btn btn-primary', href: '/titles' }, 'Generate titles'),
        }));
        return;
      }
      put(listEl, data.map(row));
      if ((meta?.total || 0) > LIMIT) put(pagerEl, pager({ page: f.page, limit: LIMIT, total: meta.total, onPage: (n) => { f.page = n; load(); window.scrollTo(0, 0); } }));
    } catch (e) { put(listEl, errorState(e, { onRetry: load })); }
  }

  put(root,
    pageHead(favoritesOnly ? 'Favorites' : 'My Library', favoritesOnly ? 'Ideas you starred.' : 'Everything you saved: titles, hooks, story ideas and series.', [expTxt, expJson]),
    h('div', { class: 'card card-pad stack filters' },
      typeTabs,
      h('div', { class: 'grid-filters' }, field('Search', search), field('Genre', genre), field('From', from), field('To', to), field('Sort', sort)),
      favToggle),
    listEl, pagerEl);
  await load();
}

export const mount = (root, ctx) => renderLibrary(root, ctx, { favoritesOnly: false });
