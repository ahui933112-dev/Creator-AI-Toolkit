import { APP_NAME, APP_SUB, isConfigured } from './config.js';
import { h, mount, icon } from './dom.js';
import { initAuth, getSession, isRecovery, onAuthChange, signOut } from './auth.js';
import { setUnauthorizedHandler } from './api.js';
import { configureRouter, navigate, render, startRouter } from './router.js';
import { isAdmin, resetState, state } from './store.js';
import { loadBoot } from './meta.js';
import { createShell } from './components/shell.js';
import { emptyState, errorState, skeletonCards } from './ui.js';
import { describeError } from './components/errors.js';
import { t } from './i18n/index.js';
import { langSwitch } from './components/langSwitch.js';

const app = document.getElementById('app');

const page = (name) => () => import(`./pages/${name}.js`);
const routes = [
  { path: '/', title: 'Home', auth: true, load: page('home') },
  { path: '/titles', title: 'Title Generator', auth: true, load: page('titles') },
  { path: '/hooks', title: 'Hook Generator', auth: true, load: page('hooks') },
  { path: '/story', title: 'Story Idea Generator', auth: true, load: page('story') },
  { path: '/series', title: 'Series Generator', auth: true, load: page('series') },
  { path: '/library', title: 'My Library', auth: true, load: page('library') },
  { path: '/favorites', title: 'Favorites', auth: true, load: page('favorites') },
  { path: '/history', title: 'History', auth: true, load: page('history') },
  { path: '/settings', title: 'Settings', auth: true, load: page('settings') },
  { path: '/pricing', title: 'Pricing', auth: true, load: page('pricing') },
  { path: '/admin', title: 'Admin Dashboard', auth: true, admin: true, load: page('admin') },
  { path: '/login', title: 'Sign in', layout: 'auth', guest: true, load: page('auth') },
  { path: '/register', title: 'Create account', layout: 'auth', guest: true, load: page('auth') },
  { path: '/forgot-password', title: 'Reset password', layout: 'auth', guest: true, load: page('auth') },
  { path: '/reset-password', title: 'Choose a new password', layout: 'auth', load: page('auth') },
];
const notFound = { path: '*', title: 'Not found', auth: false, load: null };

let shell = null;
let cleanup = null;

function setupScreen() {
  mount(app, h('div', { class: 'auth-wrap' }, h('div', { class: 'card card-pad auth-card' },
    h('img', { src: '/assets/images/logo.svg', alt: '', width: '56', height: '56' }),
    h('h1', null, t('Setup needed')),
    h('p', { class: 'muted' }, t('This site is not connected to Supabase yet. Set SUPABASE_URL and SUPABASE_ANON_KEY (see docs/INSTALLATION.md), then reload.')),
    langSwitch())));
}

function fullError(err) {
  const d = describeError(err);
  mount(app, h('div', { class: 'auth-wrap' }, h('div', { class: 'card card-pad auth-card' },
    errorState({ message: d.message }, { title: d.title, onRetry: () => { resetState(); render(); } }),
    h('button', { class: 'btn btn-ghost', type: 'button', onClick: () => signOut() }, icon('logout', 16), t('Sign out')))));
}

const GUEST_PATHS = ['/login', '/register', '/forgot-password'];

configureRouter({
  routes,
  notFound,
  async beforeEach(route, ctx) {
    const session = getSession();
    if (route.auth && !session) return `/login?next=${encodeURIComponent(ctx.fullPath)}`;
    if (route.guest && session && !isRecovery()) return '/';
    if (session && (route.auth || route === notFound)) {
      if (!state.me) {
        try { await loadBoot(); } catch (e) {
          if (e.status === 401) return `/login`;
          return { bootError: e };
        }
      }
      if (route.admin && !isAdmin()) return { forbidden: true };
    }
    return {};
  },
  async mount(route, ctx, result) {
    if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
    document.title = `${t(route.title)} · ${APP_NAME}`;
    if (result?.bootError) { shell = null; fullError(result.bootError); return; }

    const inApp = Boolean(getSession()) && !route.layout;
    let root;
    if (inApp) {
      if (!shell) { shell = createShell(); mount(app, shell.el); }
      shell.setActive(ctx.path);
      root = shell.main;
    } else {
      if (shell) { shell.destroy(); shell = null; }
      root = app;
    }

    if (result?.forbidden) { mount(root, emptyState({ icon: 'shield', title: t('Admins only'), text: t('You do not have access to this area.') })); return; }
    if (route === notFound || !route.load) {
      mount(root, emptyState({ icon: 'search', title: t('Page not found'), text: t('The page you are looking for does not exist.'), action: h('a', { class: 'btn btn-primary', href: '/' }, t('Go home')) }));
      return;
    }

    if (inApp) mount(root, skeletonCards(2));
    try {
      const mod = await route.load();
      if (!ctx.isActive()) return;
      const out = await mod.mount(root, ctx);
      if (typeof out === 'function') {
        if (ctx.isActive()) cleanup = out; else out();
      }
      if (inApp) root.focus({ preventScroll: true });
    } catch (e) {
      if (!ctx.isActive()) return;
      console.error(e);
      mount(root, errorState(e, { title: t('Could not load this page'), onRetry: () => render() }));
    }
  },
});

async function boot() {
  if (!isConfigured()) { setupScreen(); return; }
  try {
    await initAuth();
  } catch (e) {
    console.error(e);
    mount(app, h('div', { class: 'auth-wrap' }, h('div', { class: 'card card-pad auth-card' },
      errorState({ message: t('Could not load the sign-in library. Check your connection and reload.') }, { title: t('Cannot start'), onRetry: () => location.reload() }))));
    return;
  }

  setUnauthorizedHandler(() => { signOut(); });
  onAuthChange((event) => {
    if (event === 'SIGNED_OUT') {
      resetState();
      if (shell) { shell.destroy(); shell = null; }
      navigate('/login', { replace: true });
    } else if (event === 'PASSWORD_RECOVERY') {
      navigate('/reset-password', { replace: true });
    } else if (event === 'SIGNED_IN' && GUEST_PATHS.includes(location.pathname)) {
      navigate('/', { replace: true });
    }
  });

  await startRouter();
}

boot();
