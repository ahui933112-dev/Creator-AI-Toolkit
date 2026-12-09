import { h, icon } from '../dom.js';
import { api } from '../api.js';
import { badge, openModal, toastErr, toastOk, withBusy } from '../ui.js';
import { copyText, itemToText } from '../format.js';
import { defaultLanguage, genreIdByName, labelOf, setBalance, setPrefill } from '../meta.js';
import { navigate } from '../router.js';
import { reportError } from './errors.js';
import { saveItem, savedProject, updateSaved } from './save.js';
import { fieldBlock, hookFields, storyView } from './views.js';
import { t } from '../i18n/index.js';

export function actBtn(label, ic, onClick, { primary = false, title } = {}) {
  const b = h('button', { class: ['btn', 'btn-sm', primary && 'btn-primary'], type: 'button', title: title || label }, icon(ic, 15), h('span', null, label));
  b.addEventListener('click', () => withBusy(b, async () => {
    try { await onClick(b); } catch (e) { reportError(e); }
  }));
  return b;
}

function selectBox(item, onSelect) {
  if (!onSelect) return null;
  return h('input', {
    class: 'check', type: 'checkbox', 'aria-label': t('Select card'),
    onChange: (e) => { e.target.closest('.item-card')?.classList.toggle('is-selected', e.target.checked); onSelect(item, e.target.checked); },
  });
}

// ---- save / favorite button pair shared by every card ----
function saveButtons(type, item, getGenreId) {
  const state = () => savedProject(item);
  const save = actBtn(state() ? t('Saved') : t('Save to Library'), state() ? 'check' : 'save', async (btn) => {
    await saveItem(type, item, { genreId: getGenreId?.() });
    toastOk(t('Saved to your library'));
    btn.querySelector('span').textContent = t('Saved');
  });
  const fav = actBtn(state()?.is_favorite ? t('Favorited') : t('Add to Favorites'), 'heart', async (btn) => {
    await saveItem(type, item, { genreId: getGenreId?.(), favorite: true });
    toastOk(t('Added to favorites'));
    btn.querySelector('span').textContent = t('Favorited');
    save.querySelector('span').textContent = t('Saved');
  });
  return [save, fav];
}

// ---- Expand Story Idea (modal) ----
export async function expandStory(item, { genreId } = {}) {
  const body = {
    title: item.title, short_concept: item.short_concept, hook: item.hook, main_conflict: item.main_conflict,
    genre: item.genre, language: item.language || defaultLanguage(),
  };
  if (genreId || genreIdByName(item.genre)) body.genre_id = genreId || genreIdByName(item.genre);
  Object.keys(body).forEach((k) => { if (!body[k]) delete body[k]; });
  const { data, meta } = await api.ai('/ai/story-ideas', body);
  setBalance(meta?.balance);
  const story = data.item;
  const actions = [
    actBtn(t('Copy'), 'copy', async () => { await copyText(itemToText('story_idea', story)); toastOk(t('Story idea copied')); }),
    ...saveButtons('story_idea', story, () => genreId),
    actBtn(t('Open in Story page'), 'external', () => { setPrefill('story_result', { source: body, item: story }); m.close(); navigate('/story'); }),
  ];
  const m = openModal({ title: t('Story idea'), size: 'lg', content: storyView(story, { actions }) });
}

// ---- Title card ----
export function titleCard(item, o = {}) {
  const hookText = h('div', { class: 'item-text' }, item.hook || '');
  const hookBlock = h('div', { class: 'item-field is-hook' }, h('div', { class: 'item-label' }, t('Hook')), hookText);
  const lang = () => item.language || o.language || defaultLanguage();
  const ctx = () => ({ title: item.title, short_concept: item.short_concept, main_conflict: item.main_conflict, genre: item.genre });

  const actions = [
    actBtn(t('Copy Title'), 'copy', async () => { await copyText(item.title); toastOk(t('Title copied')); }),
    actBtn(t('Copy Hook'), 'copy', async () => { await copyText(item.hook || ''); toastOk(t('Hook copied')); }),
    actBtn(t('Generate Another Hook'), 'refresh', async () => {
      const { data, meta } = await api.ai('/ai/hooks', { ...clean(ctx()), count: 1, language: lang(), existing_hooks: item.hook ? [item.hook] : undefined });
      setBalance(meta?.balance);
      const nh = data.items?.[0];
      if (!nh?.hook_text) throw new Error(t('The AI did not return a hook.'));
      item.hook = nh.hook_text;
      hookText.textContent = item.hook;
      updateSaved(item).catch(() => {});
      toastOk(t('New hook generated'));
    }, { title: t('Generate another hook for this title (1 credit)') }),
    actBtn(t('Expand Story Idea'), 'book', () => expandStory(item, { genreId: o.genreId }), { title: t('Expand into a story concept') }),
    ...saveButtons('title', item, () => o.genreId),
    actBtn(t('Create Series'), 'layers', () => {
      setPrefill('series', {
        series_name: item.title, premise_hint: [item.short_concept, item.main_conflict].filter(Boolean).join(' — '),
        language: lang(), genre_ids: o.genreId ? [o.genreId] : [genreIdByName(item.genre)].filter(Boolean),
      });
      navigate('/series');
    }),
    actBtn(t('Generate Similar Titles'), 'sparkle', async () => { if (o.onSimilar) await o.onSimilar(item); }),
  ];

  return h('article', { class: 'card card-pad item-card' },
    h('div', { class: 'item-head' },
      selectBox(item, o.onSelect),
      h('h3', { class: 'item-title' }, item.title),
      item.genre ? badge(t(item.genre), 'blue') : null),
    fieldBlock(t('Genre'), item.genre ? t(item.genre) : item.genre),
    fieldBlock(t('Short Concept'), item.short_concept),
    fieldBlock(t('Main Conflict'), item.main_conflict),
    hookBlock,
    fieldBlock(t('Suggested Ending'), item.suggested_ending),
    fieldBlock(t('Series Potential'), item.series_potential),
    h('div', { class: 'card-actions' }, actions));
}

function clean(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) if (v != null && v !== '') out[k] = v;
  return out;
}

// ---- Hook card ----
export function hookCard(item, o = {}) {
  const actions = [
    actBtn(t('Copy Hook'), 'copy', async () => { await copyText(item.hook_text); toastOk(t('Hook copied')); }),
    actBtn(t('Copy All'), 'copy', async () => { await copyText(itemToText('hook', item)); toastOk(t('Hook details copied')); }),
    ...saveButtons('hook', item, () => o.genreId),
  ];
  return h('article', { class: 'card card-pad item-card' },
    h('div', { class: 'item-head' },
      selectBox(item, o.onSelect),
      h('h3', { class: 'item-title' }, item.hook_type ? labelOf('hook_types', item.hook_type) : t('Hook')),
      item.hook_type ? badge(item.hook_type.replace(/_/g, ' '), 'blue') : null),
    hookFields(item),
    h('div', { class: 'card-actions' }, actions));
}

export { saveButtons, toastErr };
