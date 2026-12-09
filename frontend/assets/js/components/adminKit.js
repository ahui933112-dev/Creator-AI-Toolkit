import { h, mount as put } from '../dom.js';
import { api } from '../api.js';
import { badge, confirmDialog, dataTable, debounce, emptyState, errorState, openModal, pager, skeletonRows, toastOk, withBusy } from '../ui.js';
import { field, selectBox, textArea, textInput } from './forms.js';
import { describeError } from './errors.js';
import { t } from '../i18n/index.js';

// Fields: { key, label, type: text|number|textarea|select|checkbox|lines, options, hint, required, readonly, max }
export function buildForm({ fields, values = {}, submitText = 'Save', onSubmit, onCancel }) {
  const inputs = {};
  const errBox = h('div', { class: 'form-error', role: 'alert' });
  const blocks = fields.map((f) => {
    let el;
    const v = values[f.key];
    switch (f.type) {
      case 'number': el = textInput({ type: 'number', value: v ?? '', step: f.step || '1', min: f.min, max: f.max, disabled: f.readonly }); break;
      case 'textarea': el = textArea({ value: v ?? '', rows: f.rows || 4, maxlength: f.max || 3000, disabled: f.readonly }); break;
      case 'lines': el = textArea({ value: Array.isArray(v) ? v.join('\n') : '', rows: f.rows || 4, maxlength: 4000 }); break;
      case 'select': el = selectBox(f.options || [], { value: v ?? '', placeholder: f.placeholder, disabled: f.readonly }); break;
      case 'checkbox':
        el = h('input', { class: 'check', type: 'checkbox', checked: v ? true : null, disabled: f.readonly || null });
        inputs[f.key] = { f, el };
        return h('label', { class: 'field row' }, el, h('span', null, t(f.label)), f.hint ? h('span', { class: 'muted small' }, ` — ${t(f.hint)}`) : null);
      default: el = textInput({ value: v ?? '', maxlength: f.max || 300, disabled: f.readonly, required: f.required });
    }
    inputs[f.key] = { f, el };
    return field(f.label, el, { hint: f.hint, required: f.required });
  });

  const read = () => {
    const out = {};
    for (const [key, { f, el }] of Object.entries(inputs)) {
      if (f.readonly) continue;
      if (f.type === 'checkbox') out[key] = el.checked;
      else if (f.type === 'number') out[key] = el.value === '' ? null : Number(el.value);
      else if (f.type === 'lines') out[key] = el.value.split('\n').map((s) => s.trim()).filter(Boolean);
      else out[key] = typeof el.value === 'string' ? el.value.trim() : el.value;
    }
    return out;
  };

  const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, t(submitText));
  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    put(errBox);
    await withBusy(submit, async () => {
      try { await onSubmit(read()); } catch (err) {
        const d = describeError(err);
        const details = Array.isArray(err.details) ? ` (${err.details.map((x) => `${x.path || ''} ${x.message}`.trim()).join('; ')})` : '';
        put(errBox, `${d.message}${details}`);
      }
    });
  } }, blocks, errBox, h('div', { class: 'row' }, submit, onCancel ? h('button', { class: 'btn btn-ghost', type: 'button', onClick: onCancel }, t('Cancel')) : null));
  return form;
}

export function formModal({ title, size = 'md', ...opts }) {
  let m;
  const form = buildForm({ ...opts, onCancel: () => m.close(), onSubmit: async (v) => { await opts.onSubmit(v); m.close(); } });
  m = openModal({ title, size, content: form });
  return m;
}

// Generic list + create/edit/delete section for an admin collection.
export function crudSection({ path, title, columns, fields, searchable = false, newDefaults = {}, extraQuery = () => ({}), describe, prepare }) {
  const root = h('div', { class: 'stack' });
  const listEl = h('div');
  let page = 1;
  let q = '';

  const search = searchable ? textInput({ type: 'search', placeholder: t('Search…'), maxlength: 100 }) : null;
  if (search) search.addEventListener('input', debounce(() => { q = search.value.trim(); page = 1; load(); }, 300));

  async function resolveFields(row) {
    return typeof fields === 'function' ? fields(row) : fields;
  }

  async function edit(row) {
    const fs = await resolveFields(row);
    formModal({
      title: row ? t('Edit {name}', { name: describe ? describe(row) : '' }).trim() : t('New {item}', { item: t(title) }),
      fields: fs, values: row || newDefaults, submitText: row ? 'Save changes' : 'Create',
      onSubmit: async (v) => {
        if (row) await api.patch(`/admin/${path}/${row.id}`, v);
        else await api.post(`/admin/${path}`, v);
        toastOk(t('Saved'));
        load();
      },
    });
  }

  async function remove(row) {
    if (!(await confirmDialog({ title: t('Delete?'), message: t('This permanently deletes {name}.', { name: describe ? describe(row) : t('this record') }), confirmText: t('Delete'), danger: true }))) return;
    try { await api.del(`/admin/${path}/${row.id}`); toastOk(t('Deleted')); load(); } catch (e) { put(listEl, errorState(e, { onRetry: load })); }
  }

  async function load() {
    put(listEl, skeletonRows(5));
    try {
      if (prepare) await prepare();
      const { data, meta } = await api.get(`/admin/${path}`, { page, limit: 25, q, ...extraQuery() });
      put(listEl, dataTable({
        empty: t('No {item} yet', { item: t(title) }),
        columns: [...columns, { label: '', render: (r) => h('div', { class: 'row' },
          h('button', { class: 'btn btn-sm', type: 'button', onClick: () => edit(r) }, t('Edit')),
          h('button', { class: 'btn btn-sm btn-danger-ghost', type: 'button', onClick: () => remove(r) }, t('Delete'))) }],
        rows: data,
      }), meta ? pager({ page: meta.page, limit: meta.limit, total: meta.total, onPage: (p) => { page = p; load(); } }) : null);
    } catch (e) { put(listEl, errorState(e, { onRetry: load })); }
  }

  put(root, h('div', { class: 'toolbar' }, search, h('button', { class: 'btn btn-primary', type: 'button', onClick: () => edit(null) }, t('New {item}', { item: t(title) }))), listEl);
  load();
  return root;
}

export const yesNo = (v) => badge(v ? 'Yes' : 'No', v ? 'green' : 'gray');
export { emptyState };
