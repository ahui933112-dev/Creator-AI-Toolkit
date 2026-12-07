// Runtime config comes from /env.js (generated at deploy time). Only PUBLIC values live here:
// the Supabase URL + anon key are designed to be public. No secrets ever belong in the frontend.
const env = (typeof window !== 'undefined' && window.__ENV__) || {};

export const config = {
  apiBase: String(env.API_BASE_URL || '').replace(/\/+$/, ''),
  supabaseUrl: String(env.SUPABASE_URL || ''),
  supabaseAnonKey: String(env.SUPABASE_ANON_KEY || ''),
  supabaseCdn: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm',
};

export const isConfigured = () => Boolean(config.supabaseUrl && config.supabaseAnonKey);

export const APP_NAME = 'Hook for video ai animation';
export const APP_SUB = 'Creator AI Toolkit · Title & Hook Studio';
