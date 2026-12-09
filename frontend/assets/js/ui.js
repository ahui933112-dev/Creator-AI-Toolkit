import { h, icon, mount } from './dom.js';
import { t } from './i18n/index.js';

// ---------- toasts ----------
export function toast(message, type = 'info', { timeout = 4500 } = {}) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const names = { success: 'check', error: 'alert', info: 'info' };
  const el = h('div', { class: `toast toast-${type}`, role: type === 'error' ? 'alert' : 'status' },
    icon(names[type] || 'info', 18),
    h('span', { class: 'toast-msg' }, message),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Dismiss'), onClick: () => remove() }, icon('x', 14)));
  const remove = () => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 200); };
  host.append(el);
  if (timeout) setTimeout(remove, timeout);
}
export const toastOk = (m) => toast(m, 'success');
export const toastErr = (m) => toast(m, 'error', { timeout: 7000 });

// ---------- modal / sheet ----------
let openCount = 0;

export function openModal({ title, content, footer, size = 'md', sheet = false, onClose, label } = {}) {
  const overlays = document.getElementById('overlays');
  const previous = document.activeElement;
  const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Close'), onClick: () => close() }, icon('x', 18));
  const body = h('div', { class: 'modal-body' }, content);
  const dlg = h('div', { class: `modal modal-${size}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label || title || t('Dialog'), tabindex: '-1' },
    h('div', { class: 'modal-head' }, h('h2', { class: 'modal-title' }, t(title || '')), closeBtn),
    body,
    footer ? h('div', { class: 'modal-foot' }, footer) : null);
  const overlay = h('div', { class: ['overlay', sheet && 'is-sheet'] }, dlg);
  let closed = false;

  function close(result) {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    overlay.classList.add('is-leaving');
    setTimeout(() => overlay.remove(), 160);
    openCount = Math.max(0, openCount - 1);
    if (!openCount) document.body.classList.remove('modal-open');
    if (previous && previous.focus) previous.focus();
    if (onClose) onClose(result);
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = dlg.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    const first = f[0]; const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey, true);
  overlays.append(overlay);
  openCount += 1;
  document.body.classList.add('modal-open');
  const auto = dlg.querySelector('[autofocus]');
  (auto || dlg).focus();
  return { close, el: dlg, body };
}

export function confirmDialog({ title = t('Are you sure?'), message = '', confirmText = t('Confirm'), danger = false } = {}) {
  return new Promise((resolve) => {
    let decided = false;
    const done = (v) => { decided = true; m.close(); resolve(v); };
    const ok = h('button', { class: ['btn', danger ? 'btn-danger' : 'btn-primary'], type: 'button', autofocus: true, onClick: () => done(true) }, confirmText);
    const no = h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => done(false) }, t('Cancel'));
    const m = openModal({ title, size: 'sm', content: h('p', { class: 'muted' }, message), footer: [no, ok], onClose: () => { if (!decided) resolve(false); } });
  });
}

// ---------- busy buttons ----------
export function setBusy(btn, busy) {
  if (!btn) return;
  btn.disabled = busy;
  btn.classList.toggle('is-loading', busy);
  btn.setAttribute('aria-busy', busy ? 'true' : 'false');
}

export async function withBusy(btn, fn) {
  setBusy(btn, true);
  try { return await fn(); } finally { setBusy(btn, false); }
}

// ---------- skeletons ----------
export const skeletonLines = (n = 3) => h('div', { class: 'skel-lines', 'aria-hidden': 'true' },
  Array.from({ length: n }, (_, i) => h('div', { class: ['skeleton', 'skel-line', i === n - 1 && 'is-short'] })));

export const skeletonCards = (n = 3) => h('div', { class: 'card-list', role: 'status', 'aria-label': t('Loading') },
  Array.from({ length: n }, () => h('div', { class: 'card card-pad' }, h('div', { class: 'skeleton skel-title' }), skeletonLines(4))));

export const skeletonStats = (n = 6) => h('div', { class: 'stat-grid', role: 'status', 'aria-label': t('Loading') },
  Array.from({ length: n }, () => h('div', { class: 'card stat' }, h('div', { class: 'skeleton skel-line is-short' }), h('div', { class: 'skeleton skel-big' }))));

export const skeletonRows = (n = 5) => h('div', { class: 'card card-pad', role: 'status', 'aria-label': t('Loading') },
  Array.from({ length: n }, () => h('div', { class: 'skeleton skel-row' })));

// ---------- empty / error ----------
export function emptyState({ icon: ic = 'sparkle', title, text, action } = {}) {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-icon' }, icon(ic, 26)),
    h('h3', null, title || t('Nothing here yet')),
    text ? h('p', { class: 'muted' }, text) : null,
    action || null);
}

export function errorState(err, { onRetry, title = t('Something went wrong') } = {}) {
  return h('div', { class: 'error-state', role: 'alert' },
    h('div', { class: 'empty-icon is-danger' }, icon('alert', 26)),
    h('h3', null, title),
    h('p', { class: 'muted' }, t(err?.message || (err ? String(err) : 'Unknown error'))),
    onRetry ? h('button', { class: 'btn', type: 'button', onClick: onRetry }, icon('refresh', 16), t('Try again')) : null);
}

// ---------- small bits ----------
export const badge = (text, tone = 'gray') => h('span', { class: `badge badge-${tone}` }, typeof text === 'string' ? t(text) : text);

export function lockBadge(plan) {
  return h('span', { class: 'lock-badge', title: t('Available on the {plan} plan', { plan }) }, icon('lock', 11), plan);
}

export function tabs(items, active, onChange) {
  const wrap = h('div', { class: 'tabs', role: 'tablist' });
  const render = (cur) => mount(wrap, items.map((tb) => h('button', {
    class: ['tab', tb.value === cur && 'is-active'], type: 'button', role: 'tab', 'aria-selected': String(tb.value === cur),
    onClick: () => { render(tb.value); onChange(tb.value); },
  }, t(tb.label))));
  render(active);
  return wrap;
}

export function pager({ page, limit, total, onPage }) {
  const pages = Math.max(1, Math.ceil((total || 0) / limit));
  return h('div', { class: 'pager' },
    h('button', { class: 'btn btn-sm', type: 'button', disabled: page <= 1, onClick: () => onPage(page - 1) }, t('Previous')),
    h('span', { class: 'muted' }, t('Page {page} of {pages} · {total} total', { page, pages, total: total ?? 0 })),
    h('button', { class: 'btn btn-sm', type: 'button', disabled: page >= pages, onClick: () => onPage(page + 1) }, t('Next')));
}

export function dataTable({ columns, rows, empty = t('No records.') }) {
  if (!rows.length) return emptyState({ icon: 'folder', title: empty });
  return h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
    h('thead', null, h('tr', null, columns.map((c) => h('th', { class: c.class }, t(c.label))))),
    h('tbody', null, rows.map((r) => h('tr', null, columns.map((c) => h('td', { class: c.class, 'data-label': t(c.label) }, c.render ? c.render(r) : r[c.key])))))));
}

export function pageHead(title, subtitle, actions) {
  return h('div', { class: 'page-head' },
    h('div', null, h('h1', null, t(title)), subtitle ? h('p', { class: 'muted' }, t(subtitle)) : null),
    actions ? h('div', { class: 'page-actions' }, actions) : null);
}

export function debounce(fn, ms = 300) {
  let timer;
  return (...a) => { clearTimeout(timer); timer = setTimeout(() => fn(...a), ms); };
}
