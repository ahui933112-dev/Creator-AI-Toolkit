import { SERIES_TEMPLATE_VALUES } from '../utils/seriesTemplates.js';
import { SERIES_LOOK_VALUES, ENDING_TYPES, SUBTITLE_STYLES, LAYOUTS, CAST_SIZES } from '../utils/seriesLooks.js';
const vals = (l) => l.map((x) => x.value);
import { z } from 'zod';
import {
  LANGUAGE_VALUES, TONE_VALUES, STORY_MODE_VALUES, STORY_LENGTH_VALUES, HOOK_TYPE_VALUES, SERIES_DURATION_VALUES,
} from '../utils/constants.js';
import { optUuid, text, optEnum } from './common.js';

const language = z.preprocess((v) => (v === '' || v == null ? 'th' : v), z.enum(LANGUAGE_VALUES));
const storyMode = z.preprocess((v) => (v === '' || v == null ? 'standalone' : v), z.enum(STORY_MODE_VALUES));
const uuidList = (max) => z.preprocess((v) => (v == null ? [] : v), z.array(z.string().uuid()).max(max));

export const titlesBody = z.object({
  genre_ids: uuidList(5),
  subgenre_ids: uuidList(10),
  topic: text(300),
  main_character: text(300),
  setting: text(300),
  target_audience: text(300),
  language,
  tone: optEnum(TONE_VALUES),
  story_length: optEnum(STORY_LENGTH_VALUES),
  count: z.preprocess((v) => (v === '' || v == null ? 10 : v), z.coerce.number().int().min(1).max(100)),
  preset_id: optUuid,
  story_mode: storyMode,
  additional_instructions: text(1000),
  similar_to: z.object({ title: text(200), short_concept: text(600), genre: text(100) }).optional(),
  exclude_titles: z.preprocess((v) => (v == null ? [] : v), z.array(z.string().trim().max(200)).max(100)),
});

export const hooksBody = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  short_concept: text(1500),
  main_conflict: text(600),
  genre_id: optUuid,
  genre: text(100),
  hook_types: z.preprocess((v) => (v == null ? [] : v), z.array(z.enum(HOOK_TYPE_VALUES)).max(15)),
  count: z.preprocess((v) => (v === '' || v == null ? 5 : v), z.coerce.number().int().min(1).max(20)),
  language,
  tone: optEnum(TONE_VALUES),
  preset_id: optUuid,
  story_mode: storyMode,
  additional_instructions: text(1000),
  existing_hooks: z.preprocess((v) => (v == null ? [] : v), z.array(z.string().trim().max(500)).max(30)),
});

export const storyBody = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  short_concept: text(1500),
  hook: text(600),
  main_conflict: text(600),
  genre_id: optUuid,
  genre: text(100),
  main_character: text(300),
  setting: text(300),
  language,
  tone: optEnum(TONE_VALUES),
  story_length: optEnum(STORY_LENGTH_VALUES),
  story_mode: storyMode,
  preset_id: optUuid,
  additional_instructions: text(1000),
});

const continueEpisode = z.object({
  episode_number: z.coerce.number().int().min(1).max(500).optional(),
  title: text(200),
  story_concept: text(800),
  cliffhanger: z.preprocess((v) => (v == null ? undefined : v), z.string().trim().max(500).optional()),
}).passthrough();

export const seriesBody = z.object({
  series_name: z.string().trim().min(1, 'Series name is required').max(150),
  genre_ids: uuidList(3),
  main_character: text(300),
  episode_count: z.preprocess((v) => (v === '' || v == null ? 5 : v), z.coerce.number().int().min(1).max(30)),
  episode_duration: z.preprocess((v) => (v === '' || v == null ? '60s' : v), z.enum(SERIES_DURATION_VALUES)),
  language,
  tone: optEnum(TONE_VALUES),
  story_mode: z.preprocess((v) => (v === '' || v == null ? 'long_running' : v), z.enum(STORY_MODE_VALUES)),
  preset_id: optUuid,
  template_id: optEnum(SERIES_TEMPLATE_VALUES),
  look_id: optEnum(SERIES_LOOK_VALUES),
  ending_type: optEnum(vals(ENDING_TYPES)),
  subtitle_style: optEnum(vals(SUBTITLE_STYLES)),
  layout: optEnum(vals(LAYOUTS)),
  cast_size: optEnum(vals(CAST_SIZES)),
  premise_hint: text(1000),
  additional_instructions: text(1000),
  continue_from: z.object({
    series_premise: text(2000),
    character_profiles: z.array(z.object({}).passthrough()).max(20).optional(),
    long_term_mystery: text(1500),
    unresolved_question: text(800),
    episodes: z.array(continueEpisode).max(40).default([]),
    start_episode: z.coerce.number().int().min(2).max(500),
    development_notes: text(1500),
    visual_notes: text(1500),
  }).optional(),
});

export const estimateQuery = z.object({
  type: z.enum(['titles', 'hooks', 'story_idea', 'series']),
  count: z.preprocess((v) => (v === '' || v == null ? 1 : v), z.coerce.number().int().min(1).max(100)),
  episodes: z.preprocess((v) => (v === '' || v == null ? 1 : v), z.coerce.number().int().min(1).max(30)),
});
