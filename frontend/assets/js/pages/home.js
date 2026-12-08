import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { state, subscribe } from '../store.js';
import { badge, emptyState, errorState, pageHead, skeletonCards, skeletonStats } from '../ui.js';
import { fmtDate, fmtNum } from '../format.js';
import { openProjectModal, TYPE_ICON, TYPE_LABEL } from '../components/projectModal.js';
import { t } from '../i18n/index.js';

const quick = () => [
  { href: '/titles', icon: 'type', label: t('Generate titles'), text: t('Batch of titles with hooks, concepts and endings.') },
  { href: '/hooks', icon: 'zap', label: t('Generate hooks'), text: t('Opening-seconds hooks for a title you picked.') },
  { href: '/story', icon: 'book', label: t('Story idea'), text: t('Turn a title into a short story concept.') },
  { href: '/series', icon: 'layers', label: t('Series plan'), text: t('Episodes, characters and a long-term mystery.') },
];

export async function mount(root) {
  const body = h('div', { class: 'stack-lg' });
  put(root, pageHead(state.me?.display_name ? t('Welcome, {name}', { name: state.me.display_name }) : t('Welcome'), t('Your studio for story titles, hooks and series ideas.')), body);

  const load = async () => {
    put(body, skeletonStats(6), skeletonCards(2));
    try {
      const { data } = await api.get('/dashboard');
      draw(data);
    } catch (e) { put(body, errorState(e, { onRetry: load })); }
  };

  function stat(label, value, ic, hint) {
    return h('div', { class: 'card stat' },
      h('div', { class: 'stat-top' }, h('span', { class: 'muted' }, label), icon(ic, 18)),
      h('div', { class: 'stat-value' }, fmtNum(value)),
      hint ? h('div', { class: 'muted small' }, hint) : null);
  }

  function draw(d) {
    const s = d.stats || {};
    const recent = d.recent_projects || [];
    put(body,
      h('div', { class: 'notice' }, icon('info', 18), h('span', null, t('This studio generates ideas, titles, hooks and story concepts only. You create the videos yourself with external AI video tools.'))),
      h('div', { class: 'stat-grid' },
        stat(t('Credit balance'), d.credit_balance, 'zap', t('{plan} plan', { plan: t(d.plan?.name || 'Free') })),
        stat(t('Generated titles'), s.total_titles, 'type'),
        stat(t('Generated hooks'), s.total_hooks, 'zap'),
        stat(t('Saved ideas'), s.saved_projects, 'folder'),
        stat(t('Favorite ideas'), s.favorites, 'heart'),
        stat(t('Generations run'), s.generations, 'sparkle', t('{stories} story ideas · {series} series', { stories: fmtNum(s.total_story_ideas), series: fmtNum(s.total_series) }))),
      h('section', null, h('h2', { class: 'section-title' }, t('Quick generate')),
        h('div', { class: 'grid-4' }, quick().map((q) => h('a', { class: 'card card-pad quick', href: q.href },
          h('span', { class: 'quick-icon' }, icon(q.icon, 22)), h('strong', null, q.label), h('span', { class: 'muted small' }, q.text))))),
      h('section', null,
        h('div', { class: 'row between' }, h('h2', { class: 'section-title' }, t('Recent projects')), h('a', { href: '/library', class: 'small' }, t('View library'))),
        recent.length
          ? h('div', { class: 'card list-card' }, recent.map((p) => h('button', { class: 'list-row', type: 'button', onClick: () => openProjectModal(p) },
            h('span', { class: 'row-icon' }, icon(TYPE_ICON[p.project_type] || 'folder', 18)),
            h('span', { class: 'row-main' }, h('strong', null, p.title), h('span', { class: 'muted small' }, `${t(TYPE_LABEL[p.project_type] || p.project_type)}${p.genre_name ? ` · ${p.genre_name}` : ''} · ${fmtDate(p.created_at)}`)),
            p.is_favorite ? badge(t('Favorite'), 'pink') : null)))
          : emptyState({ icon: 'folder', title: t('No saved projects yet'), text: t('Generate something and save it to your library.'), action: h('a', { class: 'btn btn-primary', href: '/titles' }, t('Generate titles')) })));
  }

  const unsub = subscribe(() => {});
  await load();
  return unsub;
}
