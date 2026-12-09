import { h, icon, mount } from '../dom.js';
import { state } from '../store.js';
import { genresByCategory } from '../meta.js';
import { toast } from '../ui.js';
import { t } from '../i18n/index.js';

// Multi-select genre picker: search + category filter + chips. Locked (plan) genres show a lock.
export function genrePicker({ max = 1, value = [], onChange = () => {} } = {}) {
  const valid = new Set(state.genres.map((g) => g.id));
  let sel = value.filter((id) => valid.has(id)).slice(0, max);
  let q = '';
  let cat = 'all';
  const byCat = genresByCategory();

  const selectedBox = h('div', { class: 'chips selected-chips', 'aria-live': 'polite' });
  const search = h('input', {
    class: 'input', type: 'search', placeholder: t('Search genres…'), 'aria-label': t('Search genres'),
    onInput: (e) => { q = e.target.value.trim().toLowerCase(); drawGrid(); },
  });
  const catBar = h('div', { class: 'chips chips-scroll', role: 'tablist', 'aria-label': t('Genre categories') });
  const grid = h('div', { class: 'chips genre-grid' });
  const counter = h('span', { class: 'muted small' });

  function toggle(g) {
    if (g.locked) { toast(t('"{name}" is not included in your plan. Upgrade to unlock it.', { name: t(g.name) }), 'info'); return; }
    if (sel.includes(g.id)) sel = sel.filter((x) => x !== g.id);
    else if (sel.length >= max) { toast(max === 1 ? t('Your plan allows 1 genre per request.') : t('Your plan allows up to {max} genres per request.', { max }), 'info'); return; }
    else sel = [...sel, g.id];
    drawAll();
    onChange(sel.slice());
  }

  function drawSelected() {
    const items = sel.map((id) => state.genres.find((g) => g.id === id)).filter(Boolean);
    mount(selectedBox, items.length
      ? items.map((g) => h('button', { type: 'button', class: 'chip is-on', 'aria-label': t('Remove {name}', { name: t(g.name) }), onClick: () => toggle(g) }, t(g.name), icon('x', 12)))
      : h('span', { class: 'muted small' }, t('No genre selected — the AI will choose freely.')));
    mount(counter, t('{n}/{max} selected', { n: sel.length, max }));
  }

  function drawCats() {
    const cats = ['all', ...byCat.keys()];
    mount(catBar, cats.map((c) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(c === cat), class: ['chip', 'chip-ghost', c === cat && 'is-on'],
      onClick: () => { cat = c; drawCats(); drawGrid(); },
    }, c === 'all' ? t('All') : t(c))));
  }

  function drawGrid() {
    const list = state.genres.filter((g) => (cat === 'all' || g.category === cat)
      && (!q || [g.name, g.category, t(g.name), t(g.category)].some((x) => x.toLowerCase().includes(q))));
    mount(grid, list.length ? list.map((g) => h('button', {
      type: 'button', 'aria-pressed': String(sel.includes(g.id)), title: g.description || t(g.category),
      class: ['chip', sel.includes(g.id) && 'is-on', g.locked && 'is-locked'],
      onClick: () => toggle(g),
    }, g.locked ? icon('lock', 12) : null, t(g.name), cat === 'all' ? h('span', { class: 'chip-cat' }, t(g.category)) : null))
      : h('span', { class: 'muted small' }, t('No genres match your search.')));
  }

  function drawAll() { drawSelected(); drawCats(); drawGrid(); }
  drawAll();

  const el = h('div', { class: 'genre-picker' },
    h('div', { class: 'row between' }, selectedBox, counter),
    search, catBar, h('div', { class: 'genre-scroll' }, grid));

  return {
    el,
    getIds: () => sel.slice(),
    getGenres: () => sel.map((id) => state.genres.find((g) => g.id === id)).filter(Boolean),
    setIds: (ids) => { sel = ids.filter((id) => valid.has(id)).slice(0, max); drawAll(); onChange(sel.slice()); },
  };
}

// Sub-genre chips for the currently selected genres.
export function subgenrePicker({ max = 5 } = {}) {
  let sel = [];
  let genres = [];
  const root = h('div', { class: 'chips' });
  const wrap = h('div', { class: 'subgenres' }, root);

  function draw() {
    const subs = genres.flatMap((g) => (g.subgenres || []).map((s) => ({ ...s, genre: t(g.name) })));
    sel = sel.filter((id) => subs.some((s) => s.id === id));
    wrap.hidden = !subs.length;
    mount(root, subs.map((s) => h('button', {
      type: 'button', class: ['chip', sel.includes(s.id) && 'is-on'], 'aria-pressed': String(sel.includes(s.id)), title: s.genre,
      onClick: () => {
        if (sel.includes(s.id)) sel = sel.filter((x) => x !== s.id);
        else if (sel.length >= max) { toast(t('Up to {max} sub-genres.', { max }), 'info'); return; }
        else sel = [...sel, s.id];
        draw();
      },
    }, t(s.name))));
  }
  draw();
  return { el: wrap, update: (g) => { genres = g; draw(); }, getIds: () => sel.slice() };
}
