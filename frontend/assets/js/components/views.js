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

export function seriesView(it, { actions, extra } = {}) {
  const eps = it.episodes || [];
  return h('article', { class: 'card card-pad series-view' },
    h('div', { class: 'item-head' },
      h('h2', { class: 'item-title' }, it.series_name || t('Series')),
      h('div', { class: 'row' },
        it.story_mode ? badge(labelOf('story_modes', it.story_mode), 'blue') : null,
        it.template_id ? badge(t(labelOf('series_templates', it.template_id)), 'blue') : null,
        badge(eps.length === 1 ? t('1 episode') : t('{n} episodes', { n: eps.length }), 'gray'),
        it.episode_duration ? badge(it.episode_duration, 'gray') : null)),
    fieldBlock(t('Series Premise'), it.series_premise, { cls: 'is-hook' }),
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
        fieldBlock(t('Cliffhanger'), e.cliffhanger || t('None'))))))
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
