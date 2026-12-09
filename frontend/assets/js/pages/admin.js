import { h, mount as put } from '../dom.js';
import { api, fetchAll } from '../api.js';
import { badge, dataTable, debounce, errorState, pageHead, pager, skeletonRows, skeletonStats, tabs, toastOk } from '../ui.js';
import { fmtDate, fmtDay, fmtNum, fmtPrice } from '../format.js';
import { replaceQuery } from '../router.js';
import { buildForm, crudSection, formModal, yesNo } from '../components/adminKit.js';
import { auditTab, aiProviderTab, generationsTab, settingsTab, usageTab } from '../components/adminSystem.js';
import { textInput } from '../components/forms.js';
import { refreshMe } from '../meta.js';
import { t } from '../i18n/index.js';

const TABS = [
  { value: 'overview', label: 'Overview' }, { value: 'users', label: 'Users' }, { value: 'genres', label: 'Genres' },
  { value: 'subgenres', label: 'Subgenres' }, { value: 'presets', label: 'Story presets' }, { value: 'plans', label: 'Plans & pricing' },
  { value: 'subscriptions', label: 'Subscriptions' }, { value: 'ai', label: 'AI provider' }, { value: 'usage', label: 'Usage analytics' },
  { value: 'generations', label: 'Generations' }, { value: 'settings', label: 'System settings' }, { value: 'audit', label: 'Audit logs' },
];

// ---------- overview ----------
function overviewTab() {
  const root = h('div', { class: 'stack-lg' }, skeletonStats(8));
  const load = async () => {
    try {
      const { data: s } = await api.get('/admin/stats');
      const stat = (label, v, hint) => h('div', { class: 'card stat' }, h('span', { class: 'muted' }, t(label)), h('div', { class: 'stat-value' }, fmtNum(v)), hint ? h('div', { class: 'muted small' }, hint) : null);
      const plans = s.subscriptions_by_plan || {};
      put(root, h('div', { class: 'stat-grid' },
        stat('Users', s.users_total, t('{n} new in 7 days', { n: fmtNum(s.users_new_7d) })), stat('Projects saved', s.projects_total),
        stat('Generations', s.generations_total, t('{ok} ok · {failed} failed', { ok: fmtNum(s.generations_success), failed: fmtNum(s.generations_failed) })),
        stat('Credits spent (lifetime)', s.credits_spent_total), stat('Credits granted (lifetime)', s.credits_granted_total),
        ...Object.entries(plans).map(([k, v]) => stat(t('Active {plan} subscriptions', { plan: t(k) }), v))));
    } catch (e) { put(root, errorState(e, { onRetry: load })); }
  };
  load();
  return root;
}

// ---------- users ----------
function usersTab() {
  const root = h('div', { class: 'stack' });
  const listEl = h('div');
  let page = 1; let q = '';
  const search = textInput({ type: 'search', placeholder: t('Search email or name…'), maxlength: 100 });
  search.addEventListener('input', debounce(() => { q = search.value.trim(); page = 1; load(); }, 300));

  const editUser = (u) => formModal({ title: t('Edit {name}', { name: u.email }), values: u, submitText: 'Save', fields: [
    { key: 'display_name', label: 'Display name', type: 'text', max: 80 },
    { key: 'role', label: 'Role', type: 'select', options: ['user', 'admin'], hint: 'You cannot change your own role.' },
    { key: 'is_suspended', label: 'Suspended', type: 'checkbox', hint: 'Blocks all API access' }],
  onSubmit: async (v) => { await api.patch(`/admin/users/${u.id}`, v); toastOk(t('User updated')); load(); } });

  const adjust = (u) => formModal({ title: t('Adjust credits · {email}', { email: u.email }), submitText: 'Apply', values: { amount: '', reason: '' }, fields: [
    { key: 'amount', label: 'Amount (negative to deduct)', type: 'number', required: true, hint: t('Current balance: {n}', { n: u.balance }) },
    { key: 'reason', label: 'Reason (kept in the audit log)', type: 'text', required: true }],
  onSubmit: async (v) => { const { data } = await api.post(`/admin/users/${u.id}/credits`, v); toastOk(t('New balance: {n}', { n: data.balance })); load(); } });

  const assign = async (u) => {
    const { data: plans } = await api.get('/admin/plans');
    formModal({ title: t('Assign plan · {email}', { email: u.email }), submitText: 'Assign', values: { plan_id: u.plan_id || 'free', period_days: 30, grant_credits: true }, fields: [
      { key: 'plan_id', label: 'Plan', type: 'select', options: plans.map((p) => ({ value: p.id, label: t('{name} ({n} credits)', { name: t(p.name), n: p.monthly_credits }) })) },
      { key: 'period_days', label: 'Period (days)', type: 'number', min: 1, max: 3650 },
      { key: 'grant_credits', label: 'Top up credits to the plan allowance', type: 'checkbox' }],
    onSubmit: async (v) => { await api.put(`/admin/users/${u.id}/subscription`, v); toastOk(t('Plan assigned')); load(); refreshMe(); } });
  };

  async function load() {
    put(listEl, skeletonRows(6));
    try {
      const { data, meta } = await api.get('/admin/users', { page, limit: 20, q });
      put(listEl, dataTable({ empty: t('No users found'), rows: data, columns: [
        { label: 'User', render: (u) => h('div', null, h('strong', null, u.display_name || '—'), h('div', { class: 'muted small' }, u.email)) },
        { label: 'Role', render: (u) => badge(u.role, u.role === 'admin' ? 'blue' : 'gray') },
        { label: 'Plan', render: (u) => t(u.plan_id || '') }, { label: 'Credits', class: 'num', render: (u) => fmtNum(u.balance) },
        { label: 'Status', render: (u) => (u.is_suspended ? badge('Suspended', 'red') : badge('Active', 'green')) },
        { label: 'Joined', render: (u) => fmtDay(u.created_at) },
        { label: '', render: (u) => h('div', { class: 'row wrap' },
          h('button', { class: 'btn btn-sm', type: 'button', onClick: () => editUser(u) }, t('Edit')),
          h('button', { class: 'btn btn-sm', type: 'button', onClick: () => adjust(u) }, t('Credits')),
          h('button', { class: 'btn btn-sm', type: 'button', onClick: () => assign(u) }, t('Plan'))) }] }),
      pager({ page: meta.page, limit: meta.limit, total: meta.total, onPage: (p) => { page = p; load(); } }));
    } catch (e) { put(listEl, errorState(e, { onRetry: load })); }
  }
  put(root, h('div', { class: 'toolbar' }, search), listEl);
  load();
  return root;
}

// ---------- catalog ----------
const genresTab = () => crudSection({
  path: 'genres', title: 'Genre', searchable: true, describe: (r) => r.name, newDefaults: { is_active: true, is_basic: false, sort_order: 0 },
  columns: [{ label: 'Name', key: 'name' }, { label: 'Category', key: 'category' }, { label: 'Active', render: (r) => yesNo(r.is_active) },
    { label: 'Free plan', render: (r) => yesNo(r.is_basic) }, { label: 'Order', class: 'num', key: 'sort_order' }],
  fields: [{ key: 'name', label: 'Name', type: 'text', max: 80, required: true }, { key: 'category', label: 'Category', type: 'text', max: 60, required: true },
    { key: 'description', label: 'Description', type: 'textarea', rows: 2, max: 500 }, { key: 'sort_order', label: 'Sort order', type: 'number' },
    { key: 'is_active', label: 'Active', type: 'checkbox' }, { key: 'is_basic', label: 'Basic genre (available on Free plan)', type: 'checkbox' }],
});

const genreNames = new Map();
const subgenresTab = () => crudSection({
  prepare: async () => { if (!genreNames.size) (await fetchAll('/admin/genres')).forEach((g) => genreNames.set(g.id, g.name)); },
  path: 'subgenres', title: 'Subgenre', describe: (r) => r.name, newDefaults: { is_active: true, sort_order: 0 },
  columns: [{ label: 'Name', key: 'name' }, { label: 'Genre', render: (r) => genreNames.get(r.genre_id) || r.genre_id?.slice(0, 8) }, { label: 'Active', render: (r) => yesNo(r.is_active) }, { label: 'Order', class: 'num', key: 'sort_order' }],
  fields: async () => {
    const genres = await fetchAll('/admin/genres');
    return [{ key: 'genre_id', label: 'Genre', type: 'select', options: genres.map((g) => ({ value: g.id, label: `${g.name} (${g.category})` })), placeholder: 'Choose a genre' },
      { key: 'name', label: 'Name', type: 'text', max: 80, required: true }, { key: 'description', label: 'Description', type: 'textarea', rows: 2, max: 500 },
      { key: 'sort_order', label: 'Sort order', type: 'number' }, { key: 'is_active', label: 'Active', type: 'checkbox' }];
  },
});

const presetsTab = () => crudSection({
  path: 'story-presets', title: 'Story preset', describe: (r) => r.name, newDefaults: { is_active: true, sort_order: 0 },
  columns: [{ label: 'Name', key: 'name' }, { label: 'Key', render: (r) => h('code', null, r.key) }, { label: 'Active', render: (r) => yesNo(r.is_active) }, { label: 'Order', class: 'num', key: 'sort_order' }],
  fields: [{ key: 'key', label: 'Key (lowercase_with_underscores)', type: 'text', max: 48, required: true }, { key: 'name', label: 'Name', type: 'text', max: 80, required: true },
    { key: 'description', label: 'Description (shown to users)', type: 'textarea', rows: 2, max: 500 },
    { key: 'instructions', label: 'AI instructions (hidden from users)', type: 'textarea', rows: 7, max: 3000, hint: 'Added to the generation prompt when this preset is selected.' },
    { key: 'sort_order', label: 'Sort order', type: 'number' }, { key: 'is_active', label: 'Active', type: 'checkbox' }],
});

// ---------- plans ----------
const LIMIT_FIELDS = [
  ['max_titles_per_request', 'Max titles per request', 'number'], ['max_hooks_per_request', 'Max hooks per request', 'number'],
  ['max_genres_per_request', 'Max genres per request', 'number'], ['max_series_episodes', 'Max series episodes', 'number'],
  ['max_saved_projects', 'Max saved projects', 'number'], ['series_enabled', 'Series Generator enabled', 'checkbox'],
  ['bulk_enabled', 'Bulk / custom counts enabled', 'checkbox'], ['presets_enabled', 'Story presets enabled', 'checkbox'],
  ['advanced_controls', 'Advanced controls (custom instructions, story modes)', 'checkbox'], ['basic_genres_only', 'Basic genres only', 'checkbox'],
];

function plansTab() {
  const root = h('div', { class: 'stack' });
  const edit = (p) => {
    const values = { ...p, ...Object.fromEntries(LIMIT_FIELDS.map(([k]) => [`limits.${k}`, p.limits?.[k]])) };
    formModal({ title: t('Edit {name} plan', { name: t(p.name) }), size: 'lg', values, submitText: 'Save plan', fields: [
      { key: 'name', label: 'Name', type: 'text', max: 60, required: true }, { key: 'description', label: 'Description', type: 'textarea', rows: 2, max: 500 },
      { key: 'price_cents', label: 'Price in cents (900 = 9.00)', type: 'number', min: 0 }, { key: 'currency', label: 'Currency (3 letters)', type: 'text', max: 3 },
      { key: 'monthly_credits', label: 'Monthly credits', type: 'number', min: 0 }, { key: 'features', label: 'Features (one per line)', type: 'lines', rows: 5 },
      { key: 'sort_order', label: 'Sort order', type: 'number' }, { key: 'is_active', label: 'Visible on Pricing', type: 'checkbox' },
      ...LIMIT_FIELDS.map(([k, label, type]) => ({ key: `limits.${k}`, label: `${t('Limit')} · ${t(label)}`, type }))],
    onSubmit: async (v) => {
      const limits = {}; const body = {};
      for (const [k, val] of Object.entries(v)) { if (k.startsWith('limits.')) limits[k.slice(7)] = val; else body[k] = val; }
      await api.patch(`/admin/plans/${p.id}`, { ...body, limits });
      toastOk(t('Plan saved')); load();
    } });
  };
  async function load() {
    put(root, skeletonRows(3));
    try {
      const { data } = await api.get('/admin/plans');
      put(root, h('p', { class: 'muted' }, t('Prices and limits are configurable here. Payment is admin-managed: assign plans to users from the Users tab.')),
        dataTable({ rows: data, columns: [
          { label: 'Plan', render: (p) => h('strong', null, t(p.name)) }, { label: 'Price', render: (p) => fmtPrice(p.price_cents, p.currency) },
          { label: 'Credits / month', class: 'num', key: 'monthly_credits' }, { label: 'Visible', render: (p) => yesNo(p.is_active) },
          { label: '', render: (p) => h('button', { class: 'btn btn-sm', type: 'button', onClick: () => edit(p) }, t('Edit')) }] }));
    } catch (e) { put(root, errorState(e, { onRetry: load })); }
  }
  load();
  return root;
}

// ---------- subscriptions ----------
function subscriptionsTab() {
  const root = h('div', { class: 'stack' });
  const f = { page: 1, plan_id: '', status: '' };
  const listEl = h('div');
  const sel = (opts, key, ph) => h('select', { class: 'select', 'aria-label': ph, onChange: (e) => { f[key] = e.target.value; f.page = 1; load(); } }, h('option', { value: '' }, t(ph)), opts.map((o) => h('option', { value: o }, t(o))));
  async function load() {
    put(listEl, skeletonRows(5));
    try {
      const { data, meta } = await api.get('/admin/subscriptions', { page: f.page, limit: 25, plan_id: f.plan_id, status: f.status });
      put(listEl, dataTable({ empty: t('No subscriptions'), rows: data, columns: [
        { label: 'User', render: (r) => r.email || r.user_id.slice(0, 8) }, { label: 'Plan', render: (r) => t(r.plan_id) },
        { label: 'Status', render: (r) => badge(r.status, r.status === 'active' ? 'green' : 'gray') },
        { label: 'Mode', render: (r) => (r.provider === 'admin_managed' ? t('Admin-managed') : r.provider) },
        { label: 'Period end', render: (r) => fmtDate(r.current_period_end) }] }),
      pager({ page: meta.page, limit: meta.limit, total: meta.total, onPage: (p) => { f.page = p; load(); } }));
    } catch (e) { put(listEl, errorState(e, { onRetry: load })); }
  }
  put(root, h('div', { class: 'toolbar' }, sel(['free', 'creator', 'pro'], 'plan_id', 'All plans'), sel(['active', 'canceled', 'expired'], 'status', 'Any status')), listEl);
  load();
  return root;
}

const BUILDERS = {
  overview: overviewTab, users: usersTab, genres: genresTab, subgenres: subgenresTab, presets: presetsTab, plans: plansTab,
  subscriptions: subscriptionsTab, ai: aiProviderTab, usage: usageTab, generations: generationsTab, settings: settingsTab, audit: auditTab,
};

export async function mount(root, ctx) {
  const body = h('div');
  let current = TABS.some((t) => t.value === ctx.query.tab) ? ctx.query.tab : 'overview';
  const show = (v) => { current = v; replaceQuery({ tab: v === 'overview' ? '' : v }); put(body, BUILDERS[v]()); };
  put(root, pageHead('Admin Dashboard', 'Manage users, catalog, plans, AI and system settings.'),
    h('div', { class: 'tabs-scroll' }, tabs(TABS, current, show)), body);
  show(current);
}

export { buildForm };
