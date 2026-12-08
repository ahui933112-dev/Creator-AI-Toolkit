import { api } from './api.js';
import { state, setState } from './store.js';
import { t } from './i18n/index.js';

// API-provided labels/descriptions are English; translate them once at load time.
const trLabels = (list) => (Array.isArray(list) ? list.map((o) => ({ ...o, label: o.label == null ? o.label : t(o.label), description: o.description ? t(o.description) : o.description })) : list);
const trMeta = (m) => (m ? Object.fromEntries(Object.entries(m).map(([k, v]) => [k, trLabels(v)])) : m);
const trPresets = (list) => (list || []).map((p) => ({ ...p, name: t(p.name), description: p.description ? t(p.description) : p.description }));

export async function loadBoot() {
  const [me, meta, genres, presets] = await Promise.all([
    api.get('/me'), api.get('/meta'), api.get('/genres'), api.get('/story-presets'),
  ]);
  setState({ me: me.data, meta: trMeta(meta.data), genres: genres.data || [], presets: trPresets(presets.data) });
}

export async function refreshMe() {
  try {
    const r = await api.get('/me');
    setState({ me: r.data });
  } catch { /* non fatal */ }
}

export function setBalance(n) {
  if (!state.me || typeof n !== 'number') return;
  setState({ me: { ...state.me, wallet: { ...state.me.wallet, balance: n } } });
}

export const metaList = (key) => state.meta?.[key] || [];
export const labelOf = (key, value) => metaList(key).find((o) => o.value === value)?.label ?? value ?? '';

export const defaultLanguage = () => state.me?.preferences?.default_language || 'th';
export const defaultTone = () => state.me?.preferences?.default_tone || '';

export function genreIdByName(name) {
  if (!name) return undefined;
  const n = String(name).trim().toLowerCase();
  return state.genres.find((g) => g.name.toLowerCase() === n)?.id;
}

export function genreName(id) {
  return state.genres.find((g) => g.id === id)?.name || '';
}

export function genresByCategory() {
  const map = new Map();
  for (const g of state.genres) {
    if (!map.has(g.category)) map.set(g.category, []);
    map.get(g.category).push(g);
  }
  return map;
}

// Session storage hand-off between pages (e.g. title card -> Series page).
export function setPrefill(key, value) {
  try { sessionStorage.setItem(`prefill:${key}`, JSON.stringify(value)); } catch { /* ignore */ }
}
export function takePrefill(key) {
  try {
    const raw = sessionStorage.getItem(`prefill:${key}`);
    if (!raw) return null;
    sessionStorage.removeItem(`prefill:${key}`);
    return JSON.parse(raw);
  } catch { return null; }
}
