import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { badge, dataTable, errorState, openModal, pager, skeletonRows, toastErr, toastOk, withBusy } from '../ui.js';
import { clip, fmtDate, fmtNum } from '../format.js';
import { labelOf } from '../meta.js';
import { renderOutput } from './views.js';
import { buildForm } from './adminKit.js';
import { describeError } from './errors.js';
import { t } from '../i18n/index.js';

const STATUS_TONE = { success: 'green', failed: 'red', pending: 'amber' };

// ---- AI provider (read-only; configured through environment variables) ----
export function aiProviderTab() {
  const root = h('div', { class: 'stack' });
  const load = async () => {
    put(root, skeletonRows(4));
    try {
      const { data: c } = await api.get('/admin/ai-config');
      const row = (k, v) => h('div', { class: 'kv' }, h('span', { class: 'muted' }, t(k)), h('strong', null, v == null || v === '' ? '—' : String(v)));
      const result = h('div');
      const btn = h('button', { class: 'btn btn-primary', type: 'button', onClick: () => withBusy(btn, async () => {
        put(result);
        try {
          const { data } = await api.post('/admin/ai-config/test');
          put(result, h('div', { class: 'notice is-ok' }, icon('check', 18), h('span', null, t('Connection OK — model {model}, {ms} ms', { model: data.model || c.model, ms: data.latency_ms }))));
        } catch (e) { put(result, h('div', { class: 'notice is-danger' }, icon('alert', 18), h('span', null, describeError(e).message))); }
      }) }, icon('zap', 16), t('Test connection'));
      put(root,
        h('div', { class: 'card card-pad stack' },
          h('h2', { class: 'section-title' }, t('AI provider')),
          h('p', { class: 'muted' }, t('Provider, model and API key are set through environment variables on the backend (AI_PROVIDER, AI_MODEL, AI_BASE_URL, AI_API_KEY). The key is never shown or sent to the browser. Temperature and max tokens are editable in System settings.')),
          row('Provider', c.provider), row('Model', c.model), row('Base URL', c.base_url),
          row('API key configured', c.api_key_configured ? t('Yes') : t('No — AI calls will fail until AI_API_KEY is set')),
          row('JSON mode', c.json_mode ? t('On') : t('Off')), row('Timeout (ms)', c.timeout_ms), row('Max retries', c.max_retries),
          row('Temperature', c.temperature), row('Max output tokens', c.max_output_tokens),
          h('div', null, btn), result));
    } catch (e) { put(root, errorState(e, { onRetry: load })); }
  };
  load();
  return root;
}

// ---- Usage analytics ----
function barChart(rows, key, label) {
  const max = Math.max(1, ...rows.map((r) => r[key]));
  return h('div', { class: 'chart', role: 'img', 'aria-label': label },
    rows.map((r) => h('div', { class: 'bar-col', title: `${r.date}: ${r[key]}` },
      h('div', { class: 'bar', style: { height: `${Math.max(2, (r[key] / max) * 100)}%` } }),
      h('span', { class: 'bar-label' }, r.date.slice(5)))));
}

export function usageTab() {
  const root = h('div', { class: 'stack' });
  let days = 30;
  const load = async () => {
    put(root, skeletonRows(5));
    try {
      const { data } = await api.get('/admin/usage', { days });
      const sel = h('select', { class: 'select', 'aria-label': t('Range'), onChange: (e) => { days = Number(e.target.value); load(); } },
        [7, 14, 30, 90].map((d) => h('option', { value: d, selected: d === days }, t('Last {n} days', { n: d }))));
      put(root,
        h('div', { class: 'toolbar' }, sel),
        h('div', { class: 'grid-2' },
          h('div', { class: 'card card-pad stack' }, h('h3', null, t('Generations per day')), barChart(data.by_day, 'generations', t('Generations per day'))),
          h('div', { class: 'card card-pad stack' }, h('h3', null, t('Credits spent per day')), barChart(data.by_day, 'credits_spent', t('Credits spent per day')))),
        h('div', { class: 'grid-2' },
          h('div', { class: 'card card-pad stack' }, h('h3', null, t('By type')), dataTable({ rows: data.by_type, columns: [
            { label: 'Type', render: (r) => labelOf('generation_types', r.type) }, { label: 'Requests', class: 'num', key: 'count' }, { label: 'Credits', class: 'num', key: 'credits' }] })),
          h('div', { class: 'card card-pad stack' }, h('h3', null, t('Top users')), dataTable({ rows: data.top_users, columns: [
            { label: 'User', render: (r) => r.email || r.user_id.slice(0, 8) }, { label: 'Requests', class: 'num', key: 'count' }, { label: 'Credits', class: 'num', key: 'credits' }] }))));
    } catch (e) { put(root, errorState(e, { onRetry: load })); }
  };
  load();
  return root;
}

// ---- Generation history ----
async function openGeneration(row) {
  const body = h('div', { class: 'stack' }, h('div', { class: 'skeleton skel-row' }));
  openModal({ title: `${row.email || ''} · ${labelOf('generation_types', row.generation_type)}`, size: 'lg', content: body });
  try {
    const { data } = await api.get(`/admin/generations/${row.id}`);
    put(body,
      h('div', { class: 'row wrap' }, badge(data.status, STATUS_TONE[data.status] || 'gray'), badge(t('{n} credits', { n: data.credits_cost }), 'gray'), data.credits_refunded ? badge(t('{n} refunded', { n: data.credits_refunded }), 'green') : null, data.model ? badge(data.model, 'gray') : null),
      data.error_message ? h('div', { class: 'notice is-danger' }, icon('alert', 18), h('span', null, `${data.error_code}: ${data.error_message}`)) : null,
      h('details', { class: 'episode' }, h('summary', null, t('Input')), h('pre', { class: 'pre' }, JSON.stringify(data.input_json, null, 2))),
      renderOutput(data.generation_type, data.output_json));
  } catch (e) { put(body, errorState(e)); }
}

export function generationsTab() {
  const root = h('div', { class: 'stack' });
  const f = { page: 1, type: '', status: '' };
  const listEl = h('div');
  const sel = (opts, key, ph) => h('select', { class: 'select', 'aria-label': ph, onChange: (e) => { f[key] = e.target.value; f.page = 1; load(); } }, h('option', { value: '' }, t(ph)), opts.map((o) => h('option', { value: o }, t(o))));
  const load = async () => {
    put(listEl, skeletonRows(6));
    try {
      const { data, meta } = await api.get('/admin/generations', { page: f.page, limit: 25, type: f.type, status: f.status });
      put(listEl, dataTable({ empty: t('No generations'), rows: data, columns: [
        { label: 'When', render: (r) => fmtDate(r.created_at) },
        { label: 'User', render: (r) => r.email || '—' },
        { label: 'Type', render: (r) => labelOf('generation_types', r.generation_type) },
        { label: 'Status', render: (r) => badge(r.status, STATUS_TONE[r.status] || 'gray') },
        { label: 'Credits', class: 'num', render: (r) => `${r.credits_cost}${r.credits_refunded ? ` (−${r.credits_refunded})` : ''}` },
        { label: 'Model', render: (r) => clip(r.model || '—', 24) },
        { label: '', render: (r) => h('button', { class: 'btn btn-sm', type: 'button', onClick: () => openGeneration(r) }, t('View')) }] }),
      pager({ page: meta.page, limit: meta.limit, total: meta.total, onPage: (p) => { f.page = p; load(); } }));
    } catch (e) { put(listEl, errorState(e, { onRetry: load })); }
  };
  put(root, h('div', { class: 'toolbar' }, sel(['titles', 'hooks', 'story_idea', 'series'], 'type', t('All types')), sel(['success', 'failed', 'pending'], 'status', t('Any status'))), listEl);
  load();
  return root;
}

// ---- System settings ----
const SETTING_FORMS = [
  { key: 'credit_costs', title: 'Credit costs', fields: [
    { key: 'titles_per_5', label: 'Titles — credits per 5 titles', type: 'number', min: 0 },
    { key: 'hooks_per_5', label: 'Hooks — credits per 5 hooks', type: 'number', min: 0 },
    { key: 'story_idea', label: 'Story idea — credits', type: 'number', min: 0 },
    { key: 'series_base', label: 'Series — base credits', type: 'number', min: 0 },
    { key: 'series_per_episode', label: 'Series — credits per episode', type: 'number', min: 0 }] },
  { key: 'ai_params', title: 'AI parameters', fields: [
    { key: 'temperature', label: 'Temperature (0–1.5)', type: 'number', step: '0.05', min: 0, max: 1.5 },
    { key: 'max_output_tokens', label: 'Max output tokens', type: 'number', min: 256, max: 32000 }] },
  { key: 'maintenance', title: 'Maintenance mode', fields: [
    { key: 'enabled', label: 'Enable maintenance mode', type: 'checkbox', hint: 'Non-admin users get a MAINTENANCE error' },
    { key: 'message', label: 'Message shown to users', type: 'text', max: 300 }] },
  { key: 'contact_info', title: 'Contact info (shown on Pricing)', fields: [
    { key: 'text', label: 'Text', type: 'textarea', rows: 2, max: 500 },
    { key: 'email', label: 'Email', type: 'text' }, { key: 'line_id', label: 'LINE ID', type: 'text' }, { key: 'whatsapp', label: 'WhatsApp', type: 'text' }] },
  { key: 'payment', title: 'Subscription mode notice', fields: [
    { key: 'notice', label: 'Notice shown on Pricing (mode: admin-managed)', type: 'textarea', rows: 3, max: 500 }] },
];

export function settingsTab() {
  const root = h('div', { class: 'stack' });
  const load = async () => {
    put(root, skeletonRows(5));
    try {
      const { data } = await api.get('/admin/settings');
      put(root, h('div', { class: 'grid-2' }, SETTING_FORMS.map((s) => h('section', { class: 'card card-pad stack' },
        h('h3', null, t(s.title)),
        buildForm({ fields: s.fields, values: data[s.key] || {}, submitText: 'Save',
          onSubmit: async (v) => {
            const value = s.key === 'payment' ? { mode: 'admin_managed', notice: v.notice } : v;
            await api.patch('/admin/settings', { key: s.key, value });
            toastOk(t('{name} saved', { name: t(s.title) }));
          } })))));
    } catch (e) { put(root, errorState(e, { onRetry: load })); }
  };
  load();
  return root;
}

// ---- Audit logs ----
export function auditTab() {
  const root = h('div', { class: 'stack' });
  let page = 1;
  const listEl = h('div');
  const load = async () => {
    put(listEl, skeletonRows(6));
    try {
      const { data, meta } = await api.get('/admin/audit-logs', { page, limit: 25 });
      put(listEl, dataTable({ empty: t('No audit entries yet'), rows: data, columns: [
        { label: 'When', render: (r) => fmtDate(r.created_at) },
        { label: 'Admin', render: (r) => r.admin_email || (r.admin_id ? r.admin_id.slice(0, 8) : '—') },
        { label: 'Audit action', render: (r) => badge(r.action, 'blue') },
        { label: 'Entity', render: (r) => `${r.entity_type}${r.entity_id ? ` · ${clip(r.entity_id, 12)}` : ''}` },
        { label: 'Details', render: (r) => h('code', { class: 'small' }, clip(JSON.stringify(r.details || {}), 90)) },
        { label: 'IP', key: 'ip' }] }),
      pager({ page: meta.page, limit: meta.limit, total: meta.total, onPage: (p) => { page = p; load(); } }));
    } catch (e) { put(listEl, errorState(e, { onRetry: load })); }
  };
  put(root, listEl);
  load();
  return root;
}

export { fmtNum, toastErr };
