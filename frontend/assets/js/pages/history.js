import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { badge, dataTable, emptyState, errorState, openModal, pageHead, pager, skeletonRows, tabs } from '../ui.js';
import { clip, fmtDate } from '../format.js';
import { labelOf } from '../meta.js';
import { renderOutput } from '../components/views.js';
import { reportError } from '../components/errors.js';

const LIMIT = 20;
const STATUS_TONE = { success: 'green', failed: 'red', pending: 'amber' };
const TX_TONE = { spend: 'red', refund: 'green', grant: 'blue', monthly_grant: 'blue', signup_bonus: 'blue', adjustment: 'amber' };

function summarizeInput(i = {}) {
  const parts = [i.title, i.series_name, i.topic, i.main_character].filter(Boolean);
  const extra = i.count ? `${i.count} items` : i.episode_count ? `${i.episode_count} episodes` : '';
  return clip([parts[0], extra, i.language && i.language.toUpperCase()].filter(Boolean).join(' · ') || '—', 70);
}

async function openGeneration(row) {
  const body = h('div', { class: 'stack' }, h('div', { class: 'skeleton skel-row' }));
  openModal({ title: `${labelOf('generation_types', row.generation_type)} · ${fmtDate(row.created_at)}`, size: 'lg', content: body });
  try {
    const { data } = await api.get(`/history/${row.id}`);
    put(body,
      h('div', { class: 'row wrap' },
        badge(data.status, STATUS_TONE[data.status] || 'gray'),
        badge(`${data.credits_cost} credits`, 'gray'),
        data.credits_refunded ? badge(`${data.credits_refunded} refunded`, 'green') : null,
        data.model ? badge(data.model, 'gray') : null,
        data.latency_ms ? badge(`${(data.latency_ms / 1000).toFixed(1)}s`, 'gray') : null),
      data.error_message ? h('div', { class: 'notice is-danger' }, icon('alert', 18), h('span', null, `${data.error_code || 'ERROR'}: ${data.error_message}`)) : null,
      h('details', { class: 'episode' }, h('summary', null, 'Request settings'), h('pre', { class: 'pre' }, JSON.stringify(data.input_json || {}, null, 2))),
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
          empty: 'No generations yet',
          columns: [
            { label: 'When', render: (r) => fmtDate(r.created_at) },
            { label: 'Type', render: (r) => labelOf('generation_types', r.generation_type) },
            { label: 'Request', render: (r) => summarizeInput(r.input_json) },
            { label: 'Status', render: (r) => badge(r.status, STATUS_TONE[r.status] || 'gray') },
            { label: 'Credits', render: (r) => `${r.credits_cost}${r.credits_refunded ? ` (−${r.credits_refunded})` : ''}` },
            { label: 'Items', key: 'item_count' },
            { label: '', render: (r) => h('button', { class: 'btn btn-sm', type: 'button', onClick: () => openGeneration(r) }, 'View') },
          ],
          rows: data,
        }), meta ? pager({ page: meta.page, limit: meta.limit, total: meta.total, onPage: (p) => { state.page = p; load(); } }) : null);
      } else {
        const { data, meta } = await api.get('/credits/history', { page: state.page, limit: LIMIT });
        put(listEl, dataTable({
          empty: 'No credit transactions yet',
          columns: [
            { label: 'When', render: (r) => fmtDate(r.created_at) },
            { label: 'Type', render: (r) => badge(r.type.replace('_', ' '), TX_TONE[r.type] || 'gray') },
            { label: 'Amount', class: 'num', render: (r) => h('strong', { class: r.amount > 0 ? 'pos' : 'neg' }, `${r.amount > 0 ? '+' : ''}${r.amount}`) },
            { label: 'Balance after', class: 'num', key: 'balance_after' },
            { label: 'Reason', render: (r) => clip(r.reason, 80) },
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
      sel([{ value: 'titles', label: 'Titles' }, { value: 'hooks', label: 'Hooks' }, { value: 'story_idea', label: 'Story idea' }, { value: 'series', label: 'Series' }], 'type', 'All types'),
      sel([{ value: 'success', label: 'Success' }, { value: 'failed', label: 'Failed' }, { value: 'pending', label: 'Pending' }], 'status', 'Any status'));
  };

  put(root,
    pageHead('History', 'Everything you generated and every credit movement.'),
    tabs([{ value: 'generations', label: 'Generations' }, { value: 'transactions', label: 'Credit transactions' }], state.tab, (v) => { state.tab = v; state.page = 1; drawFilters(); load(); }),
    filters, listEl);
  drawFilters();
  await load();
}
