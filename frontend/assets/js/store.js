// Minimal observable store.
export const state = {
  me: null,        // GET /api/me
  meta: null,      // GET /api/meta
  genres: [],      // GET /api/genres
  presets: [],     // GET /api/story-presets
};

const subs = new Set();

export function setState(patch) {
  Object.assign(state, patch);
  subs.forEach((fn) => {
    try { fn(state); } catch (e) { console.error(e); }
  });
}

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function resetState() {
  setState({ me: null, meta: null, genres: [], presets: [] });
}

export const balance = () => state.me?.wallet?.balance ?? null;
export const limits = () => state.me?.plan?.limits || {};
export const isAdmin = () => state.me?.role === 'admin';
