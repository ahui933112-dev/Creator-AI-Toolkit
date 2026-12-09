import { h, icon, mount } from '../dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { badge, debounce, lockBadge, toast } from '../ui.js';
import { t } from '../i18n/index.js';

let uid = 0;
const nextId = () => `f${++uid}`;

// <div class="field"><label>…</label>{control}<p class="hint"></p></div>
export function field(label, control, { hint, lock, required, className } = {}) {
  const isControl = control.matches?.('input,select,textarea');
  let id = null;
  if (isControl) id = control.id || (control.id = nextId());
  const lab = h(isControl ? 'label' : 'div', { class: 'field-label', for: id },
    label,
    required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null,
    lock ? lockBadge(lock) : null);
  return h('div', { class: ['field', className] }, lab, control, hint ? h('p', { class: 'hint' }, hint) : null);
}

export const textInput = ({ value = '', placeholder, maxlength = 300, type = 'text', name, disabled, required, min, max, step, autocomplete, onInput } = {}) =>
  h('input', { class: 'input', type, value, placeholder, maxlength, name, disabled: disabled || null, required: required || null, min, max, step, autocomplete, onInput });

export const textArea = ({ value = '', placeholder, maxlength = 1000, rows = 3, disabled, onInput } = {}) =>
  h('textarea', { class: 'textarea', rows, placeholder, maxlength, value, disabled: disabled || null, onInput });

export function selectBox(options, { value = '', placeholder, disabled, onChange } = {}) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const v = value !== '' || placeholder !== undefined ? value : opts[0]?.value;
  return h('select', { class: 'select', disabled: disabled || null, value: v, onChange },
    placeholder !== undefined ? h('option', { value: '' }, placeholder) : null,
    opts.map((o) => h('option', { value: o.value, disabled: o.disabled || null }, o.label)));
}

export const genreOptions = () => state.genres.map((g) => ({ value: g.id, label: `${t(g.name)} — ${t(g.category)}${g.locked ? ` (${t('locked')})` : ''}`, disabled: !!g.locked }));

// Drop empty values so optional fields are simply not sent.
export function clean(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v) && !v.length) continue;
    out[k] = typeof v === 'string' ? v.trim() : v;
    if (out[k] === '') delete out[k];
  }
  return out;
}

export function chipGroup({ options, value = [], multi = true, max = Infinity, onChange, ariaLabel } = {}) {
  let opts = options;
  let sel = new Set(value);
  const root = h('div', { class: 'chips', role: 'group', 'aria-label': ariaLabel || null });
  const draw = () => mount(root, opts.map((o) => h('button', {
    type: 'button',
    class: ['chip', sel.has(o.value) && 'is-on', (o.locked || o.disabled) && 'is-locked'],
    'aria-pressed': String(sel.has(o.value)),
    title: o.title || null,
    onClick: () => click(o),
  }, o.locked ? icon('lock', 12) : null, o.label)));
  const click = (o) => {
    if (o.locked || o.disabled) { if (o.onBlocked) o.onBlocked(); return; }
    if (!multi) sel = new Set([o.value]);
    else if (sel.has(o.value)) sel.delete(o.value);
    else if (sel.size >= max) { toast(t('You can select up to {max}.', { max }), 'info'); return; }
    else sel.add(o.value);
    draw();
    if (onChange) onChange([...sel]);
  };
  draw();
  return Object.assign(root, {
    getValue: () => [...sel],
    setValue: (v) => { sel = new Set(v); draw(); },
    setOptions: (o) => { opts = o; draw(); },
  });
}

// Live credit estimate from the backend (the server is the only place costs are calculated).
export function estimator(getQuery) {
  const el = h('div', { class: 'est', 'aria-live': 'polite' });
  const run = async () => {
    const q = getQuery();
    if (!q) { mount(el); return; }
    try {
      const { data } = await api.get('/credits/estimate', q);
      el.classList.toggle('is-bad', !data.affordable);
      mount(el, icon('zap', 14), t('Cost:') + ' ', h('strong', null, String(data.cost)), ` ${data.cost === 1 ? t('credit') : t('credits')} · ${t('Balance:')} ${data.balance}`,
        data.affordable ? null : badge(t('Not enough credits'), 'red'));
    } catch {
      el.classList.remove('is-bad');
      mount(el, icon('zap', 14), t('The exact cost is calculated by the server.'));
    }
  };
  const refresh = debounce(run, 250);
  run();
  return Object.assign(el, { refresh });
}
