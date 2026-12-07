import { z } from 'zod';
import { PLAN_LIMIT_KEYS, SETTING_KEYS, GENERATION_TYPE_VALUES } from '../utils/constants.js';
import { optBool, optUuid, pagination } from './common.js';

const name = (max) => z.string().trim().min(1).max(max);
const desc = z.string().trim().max(500);
const sortOrder = z.coerce.number().int().min(-100000).max(100000);

export const genreCreate = z.object({
  name: name(80), category: name(60), description: desc.optional(),
  is_active: z.boolean().optional(), is_basic: z.boolean().optional(), sort_order: sortOrder.optional(),
});
export const genreUpdate = genreCreate.partial().refine((v) => Object.keys(v).length > 0, 'No fields to update');

export const subgenreCreate = z.object({
  genre_id: z.string().uuid(), name: name(80), description: desc.optional(),
  is_active: z.boolean().optional(), sort_order: sortOrder.optional(),
});
export const subgenreUpdate = subgenreCreate.partial().refine((v) => Object.keys(v).length > 0, 'No fields to update');

export const presetCreate = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,47}$/, 'key must be lowercase letters, digits or _'),
  name: name(80), description: desc.optional(), instructions: name(3000),
  is_active: z.boolean().optional(), sort_order: sortOrder.optional(),
});
export const presetUpdate = presetCreate.partial().refine((v) => Object.keys(v).length > 0, 'No fields to update');

export const listQuery = pagination.extend({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  genre_id: optUuid,
  plan_id: z.string().trim().max(32).optional(),
  status: z.string().trim().max(20).optional(),
  type: z.string().trim().max(30).optional(),
  user_id: optUuid,
  action: z.string().trim().max(100).optional(),
});

export const userUpdate = z.object({
  role: z.enum(['user', 'admin']).optional(),
  is_suspended: z.boolean().optional(),
  display_name: z.string().trim().max(80).optional(),
}).refine((v) => Object.keys(v).length > 0, 'No fields to update');

export const creditAdjust = z.object({
  amount: z.coerce.number().int().refine((n) => n !== 0, 'amount must not be 0').refine((n) => Math.abs(n) <= 1_000_000, 'amount too large'),
  reason: z.string().trim().min(3, 'reason is required').max(300),
});

export const assignPlan = z.object({
  plan_id: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/),
  period_days: z.coerce.number().int().min(1).max(3650).default(30),
  grant_credits: z.boolean().default(true),
});

const limitsSchema = z.object({
  max_titles_per_request: z.coerce.number().int().min(0).max(100),
  max_hooks_per_request: z.coerce.number().int().min(0).max(20),
  max_genres_per_request: z.coerce.number().int().min(0).max(5),
  max_series_episodes: z.coerce.number().int().min(0).max(30),
  max_saved_projects: z.coerce.number().int().min(0).max(1_000_000),
  series_enabled: z.boolean(), bulk_enabled: z.boolean(), presets_enabled: z.boolean(),
  advanced_controls: z.boolean(), basic_genres_only: z.boolean(),
}).strict();
export { limitsSchema };

export const planUpdate = z.object({
  name: name(60).optional(),
  description: z.string().trim().max(500).optional(),
  price_cents: z.coerce.number().int().min(0).max(100_000_000).optional(),
  currency: z.string().trim().length(3).transform((s) => s.toUpperCase()).optional(),
  monthly_credits: z.coerce.number().int().min(0).max(10_000_000).optional(),
  features: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  limits: limitsSchema.optional(),
  is_active: z.boolean().optional(),
  sort_order: sortOrder.optional(),
}).refine((v) => Object.keys(v).length > 0, 'No fields to update');

export const settingSchemas = {
  credit_costs: z.object({
    titles_per_5: z.coerce.number().int().min(0).max(1000),
    hooks_per_5: z.coerce.number().int().min(0).max(1000),
    story_idea: z.coerce.number().int().min(0).max(1000),
    series_base: z.coerce.number().int().min(0).max(1000),
    series_per_episode: z.coerce.number().int().min(0).max(1000),
  }).strict(),
  ai_params: z.object({
    temperature: z.coerce.number().min(0).max(1.5),
    max_output_tokens: z.coerce.number().int().min(256).max(32000),
  }).strict(),
  maintenance: z.object({ enabled: z.boolean(), message: z.string().trim().max(300) }).strict(),
  contact_info: z.object({
    text: z.string().trim().max(500), email: z.string().trim().max(200),
    line_id: z.string().trim().max(100), whatsapp: z.string().trim().max(100),
  }).strict(),
  payment: z.object({ mode: z.literal('admin_managed'), notice: z.string().trim().max(500) }).strict(),
};

export const settingUpdate = z.object({
  key: z.enum(SETTING_KEYS),
  value: z.any(),
});

export const usageQuery = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });
export const generationsQuery = listQuery.extend({
  type: z.preprocess((v) => (v === '' ? undefined : v), z.enum(GENERATION_TYPE_VALUES).optional()),
});
export const flag = optBool;
export { PLAN_LIMIT_KEYS };
