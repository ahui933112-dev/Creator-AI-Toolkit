import { AppError, E } from './errors.js';

// Convert a supabase-js / PostgREST / RPC error into a safe AppError (never leaks SQL details).
export function dbError(err) {
  if (err instanceof AppError) return err;
  const code = err?.code;
  const msg = String(err?.message ?? '');
  if (msg.includes('INSUFFICIENT_CREDITS')) return new AppError(402, 'INSUFFICIENT_CREDITS', 'Not enough credits for this request');
  if (msg.includes('PLAN_NOT_FOUND')) return E.notFound('Plan');
  if (msg.includes('WALLET_NOT_FOUND')) return E.notFound('Wallet');
  if (msg.includes('INVALID_PERIOD') || msg.includes('INVALID_AMOUNT')) return E.validation('Invalid value');
  if (code === 'PGRST116') return E.notFound();
  if (code === '23503') return E.validation('A referenced record does not exist or is still in use');
  if (code === '23505') return E.conflict('A record with the same unique value already exists');
  if (['23514', '22P02', '22001', '22007', '22003', '23502'].includes(code)) return E.validation('Invalid value');
  const e = E.internal();
  e.cause = err;
  return e;
}

// Unwrap a supabase response: returns data, throws a safe AppError otherwise.
export function must(res) {
  if (res?.error) throw dbError(res.error);
  return res?.data;
}

// supabase caps responses (default 1000 rows). Page through a query factory: (from,to) => builder
export async function fetchAll(makeQuery, { pageSize = 1000, maxRows = 50000 } = {}) {
  const rows = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const data = must(await makeQuery(from, from + pageSize - 1));
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}
