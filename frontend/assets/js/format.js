// Formatting, clipboard, download and plain-text export helpers.
export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}
export function fmtDay(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d);
}
export const fmtNum = (n) => (n == null ? '—' : new Intl.NumberFormat().format(n));

export function fmtPrice(cents, currency = 'USD') {
  if (!cents) return 'Free';
  const value = cents / 100;
  try {
    return new Intl.NumberFormat(undefined, {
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
      return join([L('Title', it.title), L('Genre', it.genre), L('Short concept', it.short_concept),
        L('Main conflict', it.main_conflict), L('Hook', it.hook), L('Suggested ending', it.suggested_ending),
        L('Series potential', it.series_potential)]);
    case 'hook':
      return join([L('Hook', it.hook_text), L('Type', it.hook_type), L('For title', it.title), L('Opening scene', it.opening_scene),
        L('Character action', it.character_action), L('Camera shot', it.suggested_camera_shot),
        L('Sound effect', it.sound_effect_suggestion), L('Viewer curiosity', it.viewer_curiosity),
        L('Connection to story', it.connection_to_story)]);
    case 'story_idea':
      return join([L('Story title', it.story_title), L('Premise', it.story_premise), L('Main character', it.main_character),
        'Supporting characters:',
        ...(it.supporting_characters || []).map((c) => `  - ${c.name}${c.role ? ` (${c.role})` : ''}${c.description ? `: ${c.description}` : ''}`),
        L('Setting', it.setting), L('Main conflict', it.main_conflict), L('Important secret', it.important_secret),
        L('Twist', it.twist), L('Cliffhanger', it.cliffhanger || 'None (self-contained)'),
        L('Possible continuation', it.possible_continuation)]);
    case 'series':
      return join([L('Series', it.series_name), L('Premise', it.series_premise), L('Mode', it.story_mode),
        'Characters:',
        ...(it.character_profiles || []).map((c) => `  - ${c.name}${c.role ? ` (${c.role})` : ''}: ${c.description || ''}${c.goal ? ` | Goal: ${c.goal}` : ''}${c.flaw ? ` | Flaw: ${c.flaw}` : ''}`),
        '', 'Episodes:',
        ...(it.episodes || []).map((e) => join([`Episode ${e.episode_number}: ${e.title}`, L('  Hook', e.hook),
          L('  Concept', e.story_concept), L('  Cliffhanger', e.cliffhanger || 'None')])),
        '', L('Long-term mystery', it.long_term_mystery), L('Unresolved question', it.unresolved_question),
        'Character development:',
        ...(it.character_development || []).map((c) => `  - ${c.name}: ${c.development}`)]);
    default:
      return JSON.stringify(it, null, 2);
  }
}

export function titlesToText(items) {
  return items.map((it, i) => `#${i + 1}\n${itemToText('title', it)}`).join('\n\n----------\n\n');
}

export function projectToText(p) {
  return `[${String(p.project_type).toUpperCase()}] ${p.title}\n${itemToText(p.project_type, p.content_json)}\n(Saved: ${fmtDate(p.created_at)})`;
}

export const projectsToText = (list) => list.map(projectToText).join('\n\n==========\n\n');
