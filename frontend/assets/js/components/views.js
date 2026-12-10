import { h } from '../dom.js';
import { badge } from '../ui.js';
import { labelOf } from '../meta.js';
import { t } from '../i18n/index.js';

export function fieldBlock(label, value, { cls, strong } = {}) {
  if (value == null || value === '') return null;
  return h('div', { class: ['item-field', cls] },
    h('div', { class: 'item-label' }, label),
    h('div', { class: ['item-text', strong && 'is-strong'] }, String(value)));
}

export const titleFields = (it) => [
  fieldBlock(t('Short Concept'), it.short_concept),
  fieldBlock(t('Main Conflict'), it.main_conflict),
  fieldBlock(t('Hook'), it.hook, { cls: 'is-hook' }),
  fieldBlock(t('Suggested Ending'), it.suggested_ending),
  fieldBlock(t('Series Potential'), it.series_potential),
];

export const hookFields = (it) => [
  fieldBlock(t('Hook Text'), it.hook_text, { cls: 'is-hook', strong: true }),
  fieldBlock(t('Opening Scene'), it.opening_scene),
  fieldBlock(t('Character Action'), it.character_action),
  fieldBlock(t('Suggested Camera Shot'), it.suggested_camera_shot),
  fieldBlock(t('Sound Effect Suggestion'), it.sound_effect_suggestion),
  fieldBlock(t('Viewer Curiosity'), it.viewer_curiosity),
  fieldBlock(t('Connection to Story'), it.connection_to_story),
];

const people = (list = []) => (list.length
  ? h('ul', { class: 'plain-list' }, list.map((c) => h('li', null,
    h('strong', null, c.name || t('Unnamed')), c.role ? h('span', { class: 'muted' }, ` · ${c.role}`) : null,
    c.description ? h('div', { class: 'muted' }, c.description) : null)))
  : null);

export function storyView(it, { actions } = {}) {
  return h('article', { class: 'card card-pad story-view' },
    h('div', { class: 'item-head' }, h('h2', { class: 'item-title' }, it.story_title || it.title || t('Story idea')), it.language ? badge(it.language.toUpperCase(), 'blue') : null),
    fieldBlock(t('Story Premise'), it.story_premise, { cls: 'is-hook' }),
    fieldBlock(t('Main Character'), it.main_character),
    it.supporting_characters?.length ? h('div', { class: 'item-field' }, h('div', { class: 'item-label' }, t('Supporting Characters')), people(it.supporting_characters)) : null,
    fieldBlock(t('Setting'), it.setting),
    fieldBlock(t('Main Conflict'), it.main_conflict),
    fieldBlock(t('Important Secret'), it.important_secret),
    fieldBlock(t('Twist'), it.twist),
    fieldBlock(t('Cliffhanger'), it.cliffhanger || t('None — this story is self-contained.')),
    fieldBlock(t('Possible Continuation'), it.possible_continuation),
    actions ? h('div', { class: 'card-actions' }, actions) : null);
}

// Colours are set through the CSSOM: the page's CSP blocks inline style attributes.
export function colorDot(hex, title) {
  const el = h('i', title ? { title } : null);
  if (/^#[0-9a-f]{6}$/i.test(hex)) el.style.background = hex;
  return el;
}

function visualDirectionView(v) {
  if (!v) return null;
  const rows = [['Lighting', v.lighting], ['Camera', v.camera], ['Texture', v.texture], ['Ambient sound', v.ambience], ['Colour arc', v.color_arc]].filter(([, x]) => x);
  if (!rows.length && !(v.palette || []).length) return null;
  return h('div', { class: 'item-field visual-direction' }, h('div', { class: 'item-label' }, t('Visual Direction'), v.look ? h('span', { class: 'muted' }, ` · ${v.look}`) : null),
    (v.palette || []).length ? h('div', { class: 'palette' }, v.palette.map((c) => h('div', { class: 'palette-chip', title: c.hex },
      colorDot(c.hex), h('span', null, t(c.role || '')), h('code', null, c.hex)))) : null,
    h('dl', { class: 'kv' }, rows.flatMap(([k, x]) => [h('dt', null, t(k)), h('dd', null, x)])));
}

export function seriesView(it, { actions, extra } = {}) {
  const eps = it.episodes || [];
  return h('article', { class: 'card card-pad series-view' },
    h('div', { class: 'item-head' },
      h('h2', { class: 'item-title' }, it.series_name || t('Series')),
      h('div', { class: 'row' },
        it.story_mode ? badge(labelOf('story_modes', it.story_mode), 'blue') : null,
        it.template_id ? badge(t(labelOf('series_templates', it.template_id)), 'blue') : null,
        it.look_id ? badge(t(labelOf('series_looks', it.look_id)), 'blue') : null,
        badge(eps.length === 1 ? t('1 episode') : t('{n} episodes', { n: eps.length }), 'gray'),
        it.episode_duration ? badge(it.episode_duration, 'gray') : null)),
    fieldBlock(t('Series Premise'), it.series_premise, { cls: 'is-hook' }),
    visualDirectionView(it.visual_direction),
    it.character_profiles?.length ? h('div', { class: 'item-field' }, h('div', { class: 'item-label' }, t('Character Profiles')),
      h('div', { class: 'grid-2' }, it.character_profiles.map((c) => h('div', { class: 'mini-card' },
        h('strong', null, c.name), c.role ? h('span', { class: 'muted' }, ` · ${c.role}`) : null,
        c.description ? h('p', null, c.description) : null,
        c.goal ? h('p', { class: 'muted small' }, t('Goal: {text}', { text: c.goal })) : null,
        c.flaw ? h('p', { class: 'muted small' }, t('Flaw: {text}', { text: c.flaw })) : null)))) : null,
    eps.length ? h('div', { class: 'item-field' }, h('div', { class: 'item-label' }, t('Episodes')),
      h('div', { class: 'episodes' }, eps.map((e, i) => h('details', { class: 'episode', open: i === 0 && eps.length <= 3 },
        h('summary', null, h('span', { class: 'ep-num' }, t('Ep {n}', { n: e.episode_number })), h('span', { class: 'ep-title' }, e.title)),
        fieldBlock(t('Hook'), e.hook, { cls: 'is-hook' }),
        fieldBlock(t('Story Concept'), e.story_concept),
        fieldBlock(t('Cliffhanger'), e.cliffhanger || t('None')),
        e.visual_beat && Object.values(e.visual_beat).some(Boolean) ? h('div', { class: 'item-field' }, h('div', { class: 'item-label' }, t('Visual Beat')),
          h('dl', { class: 'kv' }, [['Lighting', e.visual_beat.lighting], ['Colour', e.visual_beat.color], ['Camera', e.visual_beat.camera], ['Sound', e.visual_beat.sound]].filter(([, x]) => x).flatMap(([k, x]) => [h('dt', null, t(k)), h('dd', null, x)]))) : null)))) 
      : null,
    fieldBlock(t('Long-Term Mystery'), it.long_term_mystery),
    fieldBlock(t('Unresolved Question'), it.unresolved_question),
    it.character_development?.length ? h('div', { class: 'item-field' }, h('div', { class: 'item-label' }, t('Character Development')),
      h('ul', { class: 'plain-list' }, it.character_development.map((c) => h('li', null, h('strong', null, c.name), h('div', { class: 'muted' }, c.development))))) : null,
    extra || null,
    actions ? h('div', { class: 'card-actions' }, actions) : null);
}

// Read-only rendering of any saved/generated content (library detail, history output).
export function renderContent(type, c = {}) {
  switch (type) {
    case 'title':
      return h('article', { class: 'card card-pad' }, h('div', { class: 'item-head' }, h('h2', { class: 'item-title' }, c.title), c.genre ? badge(t(c.genre), 'blue') : null), titleFields(c));
    case 'hook':
      return h('article', { class: 'card card-pad' }, h('div', { class: 'item-head' }, c.title ? h('h2', { class: 'item-title' }, c.title) : null, c.hook_type ? badge(labelOf('hook_types', c.hook_type), 'blue') : null), hookFields(c));
    case 'story_idea': return storyView(c);
    case 'series': return seriesView(c);
    default: return h('pre', { class: 'pre' }, JSON.stringify(c, null, 2));
  }
}

// Render a usage_logs.output_json defensively (shape: {items:[...]} or {item:{...}}).
export function renderOutput(generationType, out) {
  if (!out) return h('p', { class: 'muted' }, t('No stored output.'));
  const type = { titles: 'title', hooks: 'hook', story_idea: 'story_idea', series: 'series' }[generationType];
  const items = Array.isArray(out.items) ? out.items : out.item ? [out.item] : Array.isArray(out) ? out : null;
  if (!items || !type) return h('pre', { class: 'pre' }, JSON.stringify(out, null, 2));
  return h('div', { class: 'card-list' }, items.map((it) => renderContent(type, it)));
}
