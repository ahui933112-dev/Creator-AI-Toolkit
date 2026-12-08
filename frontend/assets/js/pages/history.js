import { h, icon, mount as put } from '../dom.js';
import { t } from '../i18n/index.js';
import { api } from '../api.js';
import { badge, dataTable, emptyState, errorState, openModal, pageHead, pager, skeletonRows, tabs } from '../ui.js';
import { clip, fmtDate } from '../format.js';
import { labelOf } from '../meta.js';
import { renderOutput } from '../components/views.js';
import { reportError } from '../components/errors.js';

const LIMIT = 20;
const STATUS_TONE = { success: 'green', failed: 'red', pending: 'amber' };
const TX_TONE = { spend: 'red', refund: 'green', grant: 'blue', monthly_grant: 'blue', signup_bonus: 'blue', adjustment: 'amber' };

const statusLabel = (s) => ({ success: t('Success'), failed: t('Failed'), pending: t('Pending') }[s] || s);
const txLabel = (type) => ({
  spend: t('Spend'), refund: t('Refund'), grant: t('Grant'), monthly_grant: t('Monthly grant'),
  signup_bonus: t('Signup bonus'), adjustment: t('Adjustment'),
}[type] || type.replace('_', ' '));

function summarizeInput(i = {}) {
  const parts = [i.title, i.series_name, i.topic, i.main_character].filter(Boolean);
  const extra = i.count ? t('{n} items', { n: i.count }) : i.episode_count ? t('{n} episodes', { n: i.episode_count }) : '';
  return clip([parts[0], extra, i.language && i.language.toUpperCase()].filter(Boolean).join(' · ') || '—', 70);
}

async function openGeneration(row) {
  const body = h('div', { class: 'stack' }, h('div', { class: 'skeleton skel-row' }));
  openModal({ title: `${t(labelOf('generation_types', row.generation_type))} · ${fmtDate(row.created_at)}`, size: 'lg', content: body });
  try {
    const { data } = await api.get(`/history/${row.id}`);
    put(body,
      h('div', { class: 'row wrap' },
        badge(statusLabel(data.status), STATUS_TONE[data.status] || 'gray'),
        badge(t('{n} credits', { n: data.credits_cost }), 'gray'),
        data.credits_refunded ? badge(t('{n} refunded', { n: data.credits_refunded }), 'green') : null,
        data.model ? badge(data.model, 'gray') : null,
        data.latency_ms ? badge(`${(data.latency_ms / 1000).toFixed(1)}s`, 'gray') : null),
      data.error_message ? h('div', { class: 'notice is-danger' }, icon('alert', 18), h('span', null, `${data.error_code || 'ERROR'}: ${data.error_message}`)) : null,
      h('details', { class: 'episode' }, h('summary', null, t('Request settings')), h('pre', { class: 'pre' }, JSON.stringify(data.input_json || {}, null, 2))),
      renderOutput(data.generation_type, data.output_json));
  } catch (e) { reportError(e); put(body, errorState(e)); }
}

export async function mount(root) {
  const state = { tab: 'generations', page: 1, type: '', status: '' };
  const listEl = h('div');
  const filters = h('div', { class: 'toolbar' });

  const load = async () => {
    put(listEl, skeletonRows(6));
    try {
      if (state.tab === 'generations') {
        const { data, meta } = await api.get('/history', { page: state.page, limit: LIMIT, type: state.type, status: state.status });
        put(listEl, dataTable({
          empty: t('No generations yet'),
          columns: [
            { label: t('When'), render: (r) => fmtDate(r.created_at) },
            { label: t('Type'), render: (r) => t(labelOf('generation_types', r.generation_type)) },
            { label: t('Request'), render: (r) => summarizeInput(r.input_json) },
            { label: t('Status'), render: (r) => badge(statusLabel(r.status), STATUS_TONE[r.status] || 'gray') },
            { label: t('Credits'), render: (r) => `${r.credits_cost}${r.credits_refunded ? ` (−${r.credits_refunded})` : ''}` },
            { label: t('Items'), key: 'item_count' },
            { label: '', render: (r) => h('button', { class: 'btn btn-sm', type: 'button', onClick: () => openGeneration(r) }, t('View')) },
          ],
          rows: data,
        }), meta ? pager({ page: meta.page, limit: meta.limit, total: meta.total, onPage: (p) => { state.page = p; load(); } }) : null);
      } else {
        const { data, meta } = await api.get('/credits/history', { page: state.page, limit: LIMIT });
        put(listEl, dataTable({
          empty: t('No credit transactions yet'),
          columns: [
            { label: t('When'), render: (r) => fmtDate(r.created_at) },
            { label: t('Type'), render: (r) => badge(txLabel(r.type), TX_TONE[r.type] || 'gray') },
            { label: t('Amount'), class: 'num', render: (r) => h('strong', { class: r.amount > 0 ? 'pos' : 'neg' }, `${r.amount > 0 ? '+' : ''}${r.amount}`) },
            { label: t('Balance after'), class: 'num', key: 'balance_after' },
            { label: t('Reason'), render: (r) => clip(r.reason, 80) },
          ],
          rows: data,
        }), meta ? pager({ page: meta.page, limit: meta.limit, total: meta.total, onPage: (p) => { state.page = p; load(); } }) : null);
      }
    } catch (e) { put(listEl, errorState(e, { onRetry: load })); }
  };

  const drawFilters = () => {
    if (state.tab !== 'generations') { put(filters); return; }
    const sel = (opts, key, ph) => h('select', { class: 'select', 'aria-label': ph, onChange: (e) => { state[key] = e.target.value; state.page = 1; load(); } },
      h('option', { value: '' }, ph), opts.map((o) => h('option', { value: o.value, selected: state[key] === o.value }, o.label)));
    put(filters,
      sel([{ value: 'titles', label: t('Titles') }, { value: 'hooks', label: t('Hooks') }, { value: 'story_idea', label: t('Story idea') }, { value: 'series', label: t('Series') }], 'type', t('All types')),
      sel([{ value: 'success', label: t('Success') }, { value: 'failed', label: t('Failed') }, { value: 'pending', label: t('Pending') }], 'status', t('Any status')));
  };

  put(root,
    pageHead(t('History'), t('Everything you generated and every credit movement.')),
    tabs([{ value: 'generations', label: t('Generations') }, { value: 'transactions', label: t('Credit transactions') }], state.tab, (v) => { state.tab = v; state.page = 1; drawFilters(); load(); }),
    filters, listEl);
  drawFilters();
  await load();
}
