import { z } from 'zod';
import { PROJECT_TYPE_VALUES } from '../utils/constants.js';
import { optUuid, optBool, optDate, pagination } from './common.js';

const contentJson = z.record(z.any()).refine((v) => Buffer.byteLength(JSON.stringify(v), 'utf8') <= 100 * 1024, 'content_json must be 100 KB or less');

export const projectCreate = z.object({
  project_type: z.enum(PROJECT_TYPE_VALUES),
  title: z.string().trim().min(1).max(300),
  genre_id: optUuid,
  content_json: contentJson,
  favorite: z.boolean().optional(),
});

export const projectUpdate = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  genre_id: z.preprocess((v) => (v === '' ? null : v), z.string().uuid().nullable().optional()),
  content_json: contentJson.optional(),
  is_favorite: z.boolean().optional(),
});

export const projectListQuery = pagination.extend({
  type: z.preprocess((v) => (v === '' ? undefined : v), z.enum(PROJECT_TYPE_VALUES).optional()),
  genre_id: optUuid,
  q: z.string().trim().max(200).optional(),
  favorite: optBool,
  from: optDate,
  to: optDate,
  sort: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['recent', 'oldest', 'title']).default('recent')),
});

export const historyQuery = pagination.extend({
  type: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['titles', 'hooks', 'story_idea', 'series']).optional()),
  status: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['pending', 'success', 'failed']).optional()),
});

export const creditHistoryQuery = pagination.extend({
  type: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['signup_bonus', 'monthly_grant', 'grant', 'adjustment', 'spend', 'refund']).optional()),
});

export const meUpdate = z.object({
  display_name: z.string().trim().max(80).optional(),
  preferences: z.object({
    default_language: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['th', 'lo', 'en']).optional()),
    default_tone: z.preprocess((v) => (v === '' ? undefined : v), z.string().max(30).optional()),
  }).strict().optional(),
});
