import { z } from 'zod';
import { cleanText } from '../utils/sanitize.js';

// Lenient, sanitising validators for what the LLM returns. Anything unusable is dropped or rejected.
const toStr = (v) => {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('; ');
  return JSON.stringify(v);
};
const str = (max) => z.preprocess(toStr, z.string()).transform((v) => cleanText(v, max));
const req = (max) => str(max).pipe(z.string().min(1));
const nullableStr = (max) => z.preprocess(
  (v) => {
    if (v == null) return null;
    const s = toStr(v).trim();
    return /^(null|none|n\/a|-|—|ไม่มี|ບໍ່ມີ)?$/i.test(s) ? null : s;
  },
  z.string().nullable(),
).transform((v) => (v == null ? null : cleanText(v, max) || null));

export const titleItem = z.object({
  title: req(200), genre: str(100), short_concept: str(600), main_conflict: str(500),
  hook: str(500), suggested_ending: str(500), series_potential: str(400),
});

export const hookItem = z.object({
  hook_text: req(600), hook_type: str(60), opening_scene: str(600), character_action: str(500),
  suggested_camera_shot: str(400), sound_effect_suggestion: str(400), viewer_curiosity: str(500), connection_to_story: str(600),
});

const person = z.preprocess(
  (v) => (typeof v === 'string' ? { name: v } : v),
  z.object({ name: str(100), role: str(100), description: str(500) }),
);

export const storyItem = z.object({
  story_title: req(200), story_premise: req(1500), main_character: str(600),
  supporting_characters: z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(person).max(8)),
  setting: str(600), main_conflict: str(800), important_secret: str(800), twist: str(800),
  cliffhanger: nullableStr(600), possible_continuation: str(1000),
});

const character = z.preprocess(
  (v) => (typeof v === 'string' ? { name: v } : v),
  z.object({ name: str(100), role: str(100), description: str(600), goal: str(300), flaw: str(300) }),
);
const hex = z.preprocess((v) => { const m = /#?([0-9a-f]{6})\b/i.exec(toStr(v)); return m ? `#${m[1].toUpperCase()}` : ''; }, z.string());
const swatch = z.preprocess(
  (v) => (typeof v === 'string' ? { hex: v } : v),
  z.object({ hex, role: str(60) }).refine((c) => c.hex),
);
const visualBeat = z.preprocess((v) => (typeof v === 'string' ? { lighting: v } : v), z.object({ lighting: str(300), color: str(300), camera: str(300), sound: str(300) }));
export const visualDirection = z.preprocess((v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), z.object({
  look: str(100), lighting: str(600), camera: str(600), texture: str(400), ambience: str(400), color_arc: str(600),
  palette: z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(z.any())).transform((arr) => arr.map((x) => swatch.safeParse(x)).filter((r) => r.success).map((r) => r.data).slice(0, 8)),
}));
const episode = z.object({
  episode_number: z.coerce.number().int().min(1).max(1000).optional(),
  title: req(200), hook: str(500), story_concept: str(1000), cliffhanger: nullableStr(500),
  visual_beat: z.preprocess((v) => (v == null ? undefined : v), visualBeat.optional()),
});
const development = z.preprocess(
  (v) => (typeof v === 'string' ? { name: '', development: v } : v),
  z.object({ name: str(100), development: str(800) }),
);

export const seriesItem = z.object({
  series_premise: req(2000),
  character_profiles: z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(character).max(20)),
  episodes: z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(z.any())),
  long_term_mystery: str(1500), unresolved_question: str(800),
  visual_direction: z.preprocess((v) => (v == null ? undefined : v), visualDirection.optional()),
  character_development: z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(development).max(20)),
});

export function parseEpisodes(rawEpisodes, startEpisode = 1) {
  const out = [];
  rawEpisodes.forEach((raw, i) => {
    const r = episode.safeParse(raw);
    if (r.success) out.push({ ...r.data, episode_number: r.data.episode_number ?? startEpisode + i });
  });
  return out;
}

// Pick the array of raw items from varied shapes the model may return.
export function pickArray(parsed, keys) {
  if (Array.isArray(parsed)) return parsed;
  for (const k of keys) if (Array.isArray(parsed?.[k])) return parsed[k];
  return [];
}

export function parseItems(rawItems, schema) {
  const items = [];
  for (const raw of rawItems) {
    const r = schema.safeParse(raw);
    if (r.success) items.push(r.data);
  }
  return items;
}
