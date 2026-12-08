import { config } from './config.js';
import { t } from './i18n/index.js';

// Thin wrapper around supabase-js (loaded lazily from the CDN so a missing config never breaks the page).
let client = null;
let session = null;
let recovery = false;
const listeners = new Set();

export async function initAuth() {
  const { createClient } = await import(config.supabaseCdn);
  client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
  });
  client.auth.onAuthStateChange((event, s) => {
    session = s;
    if (event === 'PASSWORD_RECOVERY') recovery = true;
    // never call supabase APIs synchronously inside this callback
    setTimeout(() => listeners.forEach((fn) => fn(event, s)), 0);
  });
  const { data } = await client.auth.getSession();
  session = data.session;
}

export const getSession = () => session;
export const getToken = () => session?.access_token || null;
export const isRecovery = () => recovery;
export const clearRecovery = () => { recovery = false; };

export function onAuthChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function unwrap({ data, error }) {
  if (error) throw new Error(error.message || t('Authentication error'));
  return data;
}

export async function signIn(email, password) {
  return unwrap(await client.auth.signInWithPassword({ email, password }));
}

export async function signUp(email, password, displayName) {
  return unwrap(await client.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName }, emailRedirectTo: `${location.origin}/login` },
  }));
}

export async function sendPasswordReset(email) {
  return unwrap(await client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` }));
}

export async function updatePassword(password) {
  return unwrap(await client.auth.updateUser({ password }));
}

export async function signOut() {
  try { await client.auth.signOut(); } catch { /* local session is cleared anyway */ }
  session = null;
}
