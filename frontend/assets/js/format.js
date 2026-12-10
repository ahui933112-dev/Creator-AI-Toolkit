// Formatting, clipboard, download and plain-text export helpers.
import { t, locale } from './i18n/index.js';

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}
export function fmtDay(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(d);
}
export const fmtNum = (n) => (n == null ? '—' : new Intl.NumberFormat(locale()).format(n));

export function fmtPrice(cents, currency = 'USD') {
  if (!cents) return t('Free');
  const value = cents / 100;
  if (currency === 'LAK') return `${new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(Math.round(value))} ₭`;
  try {
    return new Intl.NumberFormat(locale(), {
      style: 'currency', currency, minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function clip(str, n = 80) {
  const s = String(str ?? '');
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'sr-only';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

export function downloadFile(filename, text, mime = 'text/plain') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeFilename = (s) => String(s || 'export').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 60) || 'export';

// ---- text export ----
const L = (label, v) => (v == null || v === '' ? null : `${label}: ${v}`);
const join = (lines) => lines.filter((x) => x != null).join('\n');

export function itemToText(type, it = {}) {
  switch (type) {
    case 'title':
      return join([L(t('Title'), it.title), L(t('Genre'), it.genre), L(t('Short concept'), it.short_concept),
        L(t('Main conflict'), it.main_conflict), L(t('Hook'), it.hook), L(t('Suggested ending'), it.suggested_ending),
        L(t('Series potential'), it.series_potential)]);
    case 'hook':
      return join([L(t('Hook'), it.hook_text), L(t('Type'), it.hook_type), L(t('For title'), it.title), L(t('Opening scene'), it.opening_scene),
        L(t('Character action'), it.character_action), L(t('Camera shot'), it.suggested_camera_shot),
        L(t('Sound effect'), it.sound_effect_suggestion), L(t('Viewer curiosity'), it.viewer_curiosity),
        L(t('Connection to story'), it.connection_to_story)]);
    case 'story_idea':
      return join([L(t('Story title'), it.story_title), L(t('Premise'), it.story_premise), L(t('Main character'), it.main_character),
        `${t('Supporting characters')}:`,
        ...(it.supporting_characters || []).map((c) => `  - ${c.name}${c.role ? ` (${c.role})` : ''}${c.description ? `: ${c.description}` : ''}`),
        L(t('Setting'), it.setting), L(t('Main conflict'), it.main_conflict), L(t('Important secret'), it.important_secret),
        L(t('Twist'), it.twist), L(t('Cliffhanger'), it.cliffhanger || t('None (self-contained)')),
        L(t('Possible continuation'), it.possible_continuation)]);
    case 'series':
      return join([L(t('Series'), it.series_name), L(t('Premise'), it.series_premise), L(t('Mode'), it.story_mode),
        ...(it.visual_direction ? [`${t('Visual Direction')}${it.visual_direction.look ? ` (${it.visual_direction.look})` : ''}:`,
          ...(it.visual_direction.palette || []).map((c) => `  - ${c.hex} ${c.role || ''}`),
          L('  ' + t('Lighting'), it.visual_direction.lighting), L('  ' + t('Camera'), it.visual_direction.camera), L('  ' + t('Texture'), it.visual_direction.texture),
          L('  ' + t('Ambient sound'), it.visual_direction.ambience), L('  ' + t('Colour arc'), it.visual_direction.color_arc), ''] : []),
        `${t('Characters')}:`,
        ...(it.character_profiles || []).map((c) => `  - ${c.name}${c.role ? ` (${c.role})` : ''}: ${c.description || ''}${c.goal ? ` | ${t('Goal')}: ${c.goal}` : ''}${c.flaw ? ` | ${t('Flaw')}: ${c.flaw}` : ''}`),
        '', `${t('Episodes')}:`,
        ...(it.episodes || []).map((e) => join([`${t('Episode {n}', { n: e.episode_number })}: ${e.title}`, L('  ' + t('Hook'), e.hook),
          L('  ' + t('Concept'), e.story_concept), L('  ' + t('Cliffhanger'), e.cliffhanger || t('None')),
          ...(e.visual_beat ? [L('  ' + t('Lighting'), e.visual_beat.lighting), L('  ' + t('Colour'), e.visual_beat.color), L('  ' + t('Camera'), e.visual_beat.camera), L('  ' + t('Sound'), e.visual_beat.sound)] : [])])),
        '', L(t('Long-term mystery'), it.long_term_mystery), L(t('Unresolved question'), it.unresolved_question),
        `${t('Character development')}:`,
        ...(it.character_development || []).map((c) => `  - ${c.name}: ${c.development}`)]);
    default:
      return JSON.stringify(it, null, 2);
  }
}

export function titlesToText(items) {
  return items.map((it, i) => `#${i + 1}\n${itemToText('title', it)}`).join('\n\n----------\n\n');
}

export function projectToText(p) {
  return `[${String(p.project_type).toUpperCase()}] ${p.title}\n${itemToText(p.project_type, p.content_json)}\n(${t('Saved')}: ${fmtDate(p.created_at)})`;
}

export const projectsToText = (list) => list.map(projectToText).join('\n\n==========\n\n');
