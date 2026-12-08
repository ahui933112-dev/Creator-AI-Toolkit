import { config } from './config.js';
import { getToken } from './auth.js';
import { t } from './i18n/index.js';

export class ApiError extends Error {
  constructor(code, message, status = 0, details = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

function buildUrl(path, query) {
  const u = new URL(`${config.apiBase}/api${path}`, location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === '') continue;
      u.searchParams.set(k, String(v));
    }
  }
  return u;
}

async function request(method, path, { query, body, headers = {}, timeoutMs = 30000 } = {}) {
  const token = getToken();
  const h = { Accept: 'application/json', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      headers: h,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw new ApiError('TIMEOUT', t('The request took too long. Please try again.'), 0);
    throw new ApiError('NETWORK_ERROR', t('Cannot reach the server. Check your connection and try again.'), 0);
  } finally {
    clearTimeout(timer);
  }

  let json = null;
  try { json = await res.json(); } catch { /* non JSON (proxy error page) */ }

  if (!res.ok) {
    const err = json?.error;
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(
      err?.code || (res.status === 401 ? 'UNAUTHENTICATED' : 'HTTP_ERROR'),
      err?.message || t('Request failed ({status})', { status: res.status }),
      res.status,
      err?.details ?? null,
    );
  }
  return { data: json?.data, meta: json?.meta };
}

export const api = {
  get: (path, query, opts) => request('GET', path, { query, ...opts }),
  post: (path, body = {}, opts) => request('POST', path, { body, ...opts }),
  patch: (path, body = {}, opts) => request('PATCH', path, { body, ...opts }),
  put: (path, body = {}, opts) => request('PUT', path, { body, ...opts }),
  del: (path, opts) => request('DELETE', path, opts),
  // AI generation: idempotency header + long timeout
  ai: (path, body) => request('POST', path, {
    body,
    headers: { 'X-Request-Id': crypto.randomUUID() },
    timeoutMs: 170000,
  }),
};

// Fetch every page of a paginated list (limit 100). Tolerates endpoints that return everything at once.
export async function fetchAll(path, query = {}, { maxPages = 50 } = {}) {
  const out = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const { data, meta } = await api.get(path, { ...query, page, limit: 100 });
    const rows = Array.isArray(data) ? data : [];
    out.push(...rows);
    const total = meta?.total;
    if (!rows.length || total == null || out.length >= total || rows.length < 100) break;
  }
  return out;
}
