import { h, icon, mount } from '../dom.js';
import { APP_NAME, APP_SUB } from '../config.js';
import { balance, isAdmin, state, subscribe } from '../store.js';
import { navigate } from '../router.js';
import { signOut } from '../auth.js';
import { openModal } from '../ui.js';
import { t } from '../i18n/index.js';
import { langSwitch } from './langSwitch.js';

const NAV = [
  { path: '/', label: 'Home', icon: 'home' },
  { path: '/titles', label: 'Title Generator', short: 'Titles', icon: 'type' },
  { path: '/hooks', label: 'Hook Generator', short: 'Hooks', icon: 'zap' },
  { path: '/story', label: 'Story Idea Generator', short: 'Story', icon: 'book' },
  { path: '/series', label: 'Series Generator', short: 'Series', icon: 'layers' },
  { path: '/library', label: 'My Library', short: 'Library', icon: 'folder' },
  { path: '/favorites', label: 'Favorites', icon: 'heart' },
  { path: '/history', label: 'History', icon: 'clock' },
  { path: '/settings', label: 'Settings', icon: 'sliders' },
  { path: '/pricing', label: 'Pricing', icon: 'tag' },
  { path: '/admin', label: 'Admin Dashboard', short: 'Admin', icon: 'shield', admin: true },
];
const BOTTOM = ['/', '/titles', '/hooks', '/library'];

export function createShell() {
  let active = '/';
  const main = h('main', { class: 'content', id: 'main', tabindex: '-1' });
  const sidebarNav = h('nav', { class: 'sb-nav', 'aria-label': t('Main') });
  const bottomNav = h('nav', { class: 'bottom-nav', 'aria-label': t('Primary') });
  const creditChip = h('a', { class: 'credit-chip', href: '/pricing', title: t('Credit balance') });
  const userBtn = h('button', { class: 'user-btn', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': t('Account menu') });
  const menu = h('div', { class: 'menu', role: 'menu', hidden: true });

  const items = () => NAV.filter((n) => !n.admin || isAdmin());
  const isActive = (p) => (p === '/' ? active === '/' : active === p || active.startsWith(`${p}/`));

  function drawNav() {
    mount(sidebarNav, items().map((n) => h('a', { class: ['nav-link', isActive(n.path) && 'is-active'], href: n.path, 'aria-current': isActive(n.path) ? 'page' : null }, icon(n.icon, 18), h('span', null, t(n.label)))));
    const bn = items().filter((n) => BOTTOM.includes(n.path));
    const more = h('button', { class: ['bn-item', !BOTTOM.includes(active) && 'is-active'], type: 'button', 'aria-label': t('More'), onClick: openMore }, icon('menu', 22), h('span', null, t('More')));
    mount(bottomNav, bn.map((n) => h('a', { class: ['bn-item', isActive(n.path) && 'is-active'], href: n.path }, icon(n.icon, 22), h('span', null, t(n.short || n.label)))), more);
  }

  function openMore() {
    const rest = items().filter((n) => !BOTTOM.includes(n.path));
    const list = h('div', { class: 'more-list' },
      rest.map((n) => h('a', { class: 'more-item', href: n.path, onClick: () => m.close() }, icon(n.icon, 20), t(n.label))),
      h('button', { class: 'more-item', type: 'button', onClick: () => { m.close(); signOut(); } }, icon('logout', 20), t('Sign out')),
      h('div', { class: 'more-lang' }, langSwitch()));
    const m = openModal({ title: t('Menu'), sheet: true, size: 'sm', content: list });
  }

  function drawUser() {
    const me = state.me;
    const initial = (me?.display_name || me?.email || '?').trim().charAt(0).toUpperCase();
    mount(userBtn, h('span', { class: 'avatar' }, initial));
    mount(menu,
      h('div', { class: 'menu-lang' }, langSwitch()),
      h('div', { class: 'menu-head' }, h('strong', null, me?.display_name || t('Account')), h('span', { class: 'muted small' }, me?.email || ''),
        h('span', { class: 'badge badge-blue' }, t('{plan} plan', { plan: t(me?.plan?.name || 'Free') }))),
      h('a', { class: 'menu-item', role: 'menuitem', href: '/settings', onClick: closeMenu }, icon('sliders', 16), t('Settings')),
      h('a', { class: 'menu-item', role: 'menuitem', href: '/pricing', onClick: closeMenu }, icon('tag', 16), t('Plans & pricing')),
      h('button', { class: 'menu-item', role: 'menuitem', type: 'button', onClick: () => { closeMenu(); signOut(); } }, icon('logout', 16), t('Sign out')));
  }

  function drawCredits() {
    const b = balance();
    mount(creditChip, icon('zap', 16), h('strong', null, b == null ? '—' : String(b)), h('span', { class: 'hide-sm' }, ` ${t('credits')}`));
  }

  function closeMenu() { menu.hidden = true; userBtn.setAttribute('aria-expanded', 'false'); }
  userBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    userBtn.setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  const searchInput = h('input', { class: 'input', type: 'search', name: 'q', placeholder: t('Search your library…'), 'aria-label': t('Search your library'), autocomplete: 'off' });
  const search = h('form', {
    class: 'search', role: 'search',
    onSubmit: (e) => {
      e.preventDefault();
      const q = searchInput.value.trim();
      navigate(q ? `/library?q=${encodeURIComponent(q)}` : '/library');
    },
  }, icon('search', 16), searchInput);

  const el = h('div', { class: 'app-shell' },
    h('a', { class: 'skip-link', href: '#main' }, t('Skip to content')),
    h('aside', { class: 'sidebar' },
      h('a', { class: 'sb-brand', href: '/' }, h('img', { src: '/assets/images/logo.svg', alt: '', width: '36', height: '36' }),
        h('div', null, h('strong', null, APP_NAME), h('span', { class: 'muted small' }, APP_SUB))),
      sidebarNav,
      h('p', { class: 'sb-foot muted small' }, t('Ideas, titles and hooks only. Create the videos with your own AI video tools.'))),
    h('div', { class: 'main-col' },
      h('header', { class: 'topbar' },
        h('a', { class: 'tb-brand', href: '/', 'aria-label': t('Home') }, h('img', { src: '/assets/images/logo.svg', alt: '', width: '30', height: '30' })),
        search, creditChip,
        h('div', { class: 'hide-sm' }, langSwitch()),
        h('div', { class: 'user-wrap' }, userBtn, menu)),
      main),
    bottomNav);

  const unsub = subscribe(() => { drawCredits(); drawUser(); drawNav(); });
  drawNav(); drawUser(); drawCredits();

  return {
    el, main,
    setActive(path) { active = path; drawNav(); closeMenu(); },
    destroy() { unsub(); },
  };
}
