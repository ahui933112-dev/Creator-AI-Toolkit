// History API router. Exact-path matching, query via URLSearchParams.
let routes = [];
let notFound = null;
let hooks = { beforeEach: async () => null, mount: () => {} };
let token = 0;

export function configureRouter({ routes: list, notFound: nf, beforeEach, mount }) {
  routes = list;
  notFound = nf;
  hooks = { beforeEach, mount };
}

export function navigate(to, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  return render();
}

export function replaceQuery(params) {
  const u = new URL(location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v === '' || v == null) u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  history.replaceState(null, '', u.pathname + u.search);
}

export async function render() {
  const my = ++token;
  const url = new URL(location.href);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const route = routes.find((r) => r.path === path) || notFound;
  const ctx = {
    path,
    query: Object.fromEntries(url.searchParams),
    fullPath: path + url.search,
    isActive: () => my === token,
  };
  const result = await hooks.beforeEach(route, ctx);
  if (my !== token) return;
  if (typeof result === 'string') return navigate(result, { replace: true });
  hooks.mount(route, ctx, result);
  window.scrollTo(0, 0);
}

function onClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  if (!a || a.target === '_blank' || a.hasAttribute('download') || a.dataset.external) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin) return;
  e.preventDefault();
  navigate(u.pathname + u.search);
}

export function startRouter() {
  document.addEventListener('click', onClick);
  window.addEventListener('popstate', render);
  return render();
}
