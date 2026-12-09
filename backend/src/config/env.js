import { z } from 'zod';

const bool = (def) =>
  z.preprocess((v) => {
    if (v === undefined || v === '') return def;
    if (typeof v === 'boolean') return v;
    return ['true', '1', 'yes', 'on'].includes(String(v).toLowerCase());
  }, z.boolean());

const int = (def, min, max) =>
  z.preprocess((v) => (v === undefined || v === '' ? def : Number(v)), z.number().int().min(min).max(max));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(3000, 1, 65535),
  CORS_ORIGINS: z.string().default('').transform((s) => s.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)),
  SERVE_FRONTEND: bool(false),
  TRUST_PROXY: int(1, 0, 10),

  SUPABASE_URL: z.string().url('SUPABASE_URL must be a valid URL'),
  SUPABASE_ANON_KEY: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10, 'SUPABASE_SERVICE_ROLE_KEY is required'),

  AI_PROVIDER: z.enum(['openai', 'openai_compatible', 'anthropic', 'gemini']).default('openai'),
  AI_API_KEY: z.string().default(''),
  AI_BASE_URL: z.string().default(''),
  AI_MODEL: z.string().default(''),
  AI_FALLBACK_MODELS: z.string().default(''),
  AI_TIMEOUT_MS: int(60000, 1000, 300000),
  AI_MAX_RETRIES: int(2, 0, 5),
  AI_JSON_MODE: bool(true),

  RATE_LIMIT_WINDOW_MS: int(60000, 1000, 3600000),
  RATE_LIMIT_MAX: int(120, 1, 100000),
  AI_RATE_LIMIT_MAX: int(12, 1, 100000),
});

const DEFAULT_BASE = {
  openai: 'https://api.openai.com/v1',
  openai_compatible: '',
  anthropic: 'https://api.anthropic.com',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
};
const DEFAULT_MODEL = { openai: 'gpt-4o-mini', openai_compatible: '', anthropic: 'claude-3-5-haiku-latest', gemini: 'gemini-2.5-flash' };

export function loadEnv(source = process.env) {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}\nSee .env.example`);
  }
  const env = parsed.data;
  env.AI_BASE_URL = (env.AI_BASE_URL || DEFAULT_BASE[env.AI_PROVIDER]).replace(/\/+$/, '');
  env.AI_MODEL = env.AI_MODEL || DEFAULT_MODEL[env.AI_PROVIDER];
  env.AI_CONFIGURED = Boolean(env.AI_API_KEY && env.AI_BASE_URL && env.AI_MODEL);
  env.IS_PROD = env.NODE_ENV === 'production';
  return Object.freeze(env);
}
