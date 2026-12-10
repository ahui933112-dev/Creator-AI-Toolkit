import { seriesTemplatesMeta, SERIES_TEMPLATE_GROUPS } from './seriesTemplates.js';
import { seriesLooksMeta, productionMeta, ENDING_TYPES, SUBTITLE_STYLES, LAYOUTS, CAST_SIZES } from './seriesLooks.js';

// Single source of truth for enums shared by validators, prompts and GET /api/meta.

export const LANGUAGES = [
  { value: 'th', label: 'Thai', native: 'ภาษาไทย' },
  { value: 'lo', label: 'Lao', native: 'ພາສາລາວ' },
  { value: 'en', label: 'English', native: 'English' },
];

export const TONES = [
  'funny', 'suspenseful', 'mysterious', 'emotional', 'dark',
  'exciting', 'unexpected', 'wholesome', 'serious', 'cinematic',
].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }));

export const STORY_MODES = [
  { value: 'standalone', label: 'Standalone Story', description: 'One complete story with a satisfying ending.' },
  { value: 'multi_part', label: 'Multi-Part Story', description: 'A few connected parts with open threads between them.' },
  { value: 'long_running', label: 'Long-Running Series', description: 'Many episodes; the main mystery stays unresolved until you decide.' },
  { value: 'final_episode', label: 'Final Episode', description: 'Wrap up the mystery and character arcs.' },
];

export const STORY_LENGTHS = ['15s', '30s', '60s', '90s', '180s'].map((value) => ({ value, label: value }));
export const SERIES_DURATIONS = ['30s', '60s', '90s', '180s', '300s'].map((value) => ({ value, label: value }));

export const HOOK_TYPES = [
  { value: 'curiosity', label: 'Curiosity Hook', description: 'Makes the viewer need to know more.' },
  { value: 'mystery', label: 'Mystery Hook', description: 'Opens with an unexplained event or clue.' },
  { value: 'suspense', label: 'Suspense Hook', description: 'Builds tension immediately.' },
  { value: 'shock', label: 'Shock Hook', description: 'A surprising, jarring first moment.' },
  { value: 'emotional', label: 'Emotional Hook', description: 'Grabs the heart in the first seconds.' },
  { value: 'funny', label: 'Funny Hook', description: 'Starts with an instant laugh.' },
  { value: 'question', label: 'Question Hook', description: 'Poses a question the viewer must see answered.' },
  { value: 'unexpected_situation', label: 'Unexpected Situation', description: 'Drops the character into an odd situation.' },
  { value: 'dramatic', label: 'Dramatic Hook', description: 'High-stakes, theatrical opening.' },
  { value: 'horror', label: 'Horror Hook', description: 'Creeping dread from frame one.' },
  { value: 'cliffhanger', label: 'Cliffhanger Hook', description: 'Starts at the peak of a moment.' },
  { value: 'conflict', label: 'Conflict Hook', description: 'Opens in the middle of a clash.' },
  { value: 'secret_reveal', label: 'Secret Reveal Hook', description: 'Teases a secret about to come out.' },
  { value: 'impossible_situation', label: 'Impossible Situation Hook', description: 'Shows something that should not be possible.' },
  { value: 'twist', label: 'Twist Hook', description: 'Sets up an expectation that is about to flip.' },
];

export const PROJECT_TYPES = [
  { value: 'title', label: 'Title' },
  { value: 'hook', label: 'Hook' },
  { value: 'story_idea', label: 'Story Idea' },
  { value: 'series', label: 'Series' },
];

export const GENERATION_TYPES = [
  { value: 'titles', label: 'Titles' },
  { value: 'hooks', label: 'Hooks' },
  { value: 'story_idea', label: 'Story Idea' },
  { value: 'series', label: 'Series' },
];

export const TITLE_COUNTS = [5, 10, 20, 30];

export const LANGUAGE_VALUES = LANGUAGES.map((l) => l.value);
export const TONE_VALUES = TONES.map((t) => t.value);
export const STORY_MODE_VALUES = STORY_MODES.map((m) => m.value);
export const STORY_LENGTH_VALUES = STORY_LENGTHS.map((l) => l.value);
export const SERIES_DURATION_VALUES = SERIES_DURATIONS.map((l) => l.value);
export const HOOK_TYPE_VALUES = HOOK_TYPES.map((h) => h.value);
export const PROJECT_TYPE_VALUES = PROJECT_TYPES.map((p) => p.value);
export const GENERATION_TYPE_VALUES = GENERATION_TYPES.map((g) => g.value);

export const PLAN_LIMIT_KEYS = [
  'max_titles_per_request', 'max_hooks_per_request', 'max_genres_per_request', 'max_series_episodes',
  'max_saved_projects', 'series_enabled', 'bulk_enabled', 'presets_enabled', 'advanced_controls', 'basic_genres_only',
];

export const DEFAULT_SETTINGS = {
  credit_costs: { titles_per_5: 1, hooks_per_5: 1, story_idea: 2, series_base: 3, series_per_episode: 1 },
  ai_params: { temperature: 0.9, max_output_tokens: 4096 },
  maintenance: { enabled: false, message: '' },
  contact_info: { text: 'To upgrade your plan, contact the administrator.', email: '', line_id: '', whatsapp: '' },
  payment: {
    mode: 'admin_managed',
    notice: 'Subscriptions are currently managed manually by the administrator. No online payment is processed on this site.',
  },
};

export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

export function buildMeta() {
  return {
    languages: LANGUAGES.map(({ value, label }) => ({ value, label })),
    tones: TONES,
    story_modes: STORY_MODES,
    story_lengths: STORY_LENGTHS,
    hook_types: HOOK_TYPES,
    title_counts: TITLE_COUNTS,
    project_types: PROJECT_TYPES,
    generation_types: GENERATION_TYPES,
    series_durations: SERIES_DURATIONS,
    series_templates: seriesTemplatesMeta(),
    series_template_groups: SERIES_TEMPLATE_GROUPS,
    series_looks: seriesLooksMeta(),
    ending_types: productionMeta(ENDING_TYPES),
    subtitle_styles: productionMeta(SUBTITLE_STYLES),
    series_layouts: productionMeta(LAYOUTS),
    cast_sizes: productionMeta(CAST_SIZES),
  };
}
