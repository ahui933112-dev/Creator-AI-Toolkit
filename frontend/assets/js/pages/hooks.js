import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { defaultLanguage, defaultTone, metaList, setBalance, takePrefill } from '../meta.js';
import { allowed, maxHooks } from '../plan.js';
import { copyText, itemToText } from '../format.js';
import { debounce, emptyState, openModal, pageHead, skeletonCards, skeletonRows, toastOk, withBusy } from '../ui.js';
import { chipGroup, clean, estimator, field, genreOptions, selectBox, textArea, textInput } from '../components/forms.js';
import { hookCard } from '../components/cards.js';
import { aiErrorState, reportError } from '../components/errors.js';
import { t } from '../i18n/index.js';

export async function mount(root) {
  const pre = takePrefill('hooks') || {};
  let items = [];
  const selected = new Set();
  let cards = [];

  const title = textInput({ value: pre.title || '', placeholder: t('The title these hooks must belong to'), maxlength: 200 });
  const concept = textArea({ value: pre.short_concept || '', placeholder: t('Short concept of the story (recommended — makes hooks more relevant)'), maxlength: 1500 });
  const conflict = textInput({ value: pre.main_conflict || '', placeholder: t('Main conflict (optional)') });
  const genre = selectBox(genreOptions(), { value: pre.genre_id || '', placeholder: t('No genre') });
  const language = selectBox(metaList('languages'), { value: pre.language || defaultLanguage() });
  const tone = selectBox(metaList('tones'), { value: pre.tone || defaultTone(), placeholder: t('Any tone') });
  const preset = selectBox(state.presets.map((p) => ({ value: p.id, label: p.name })), { placeholder: t('No preset'), disabled: !allowed('presets') });
  const mode = selectBox(metaList('story_modes'), { value: 'standalone', disabled: !allowed('advanced') });
  const extra = textArea({ placeholder: t('Extra instructions (optional)'), disabled: !allowed('advanced') });

  const types = chipGroup({
    options: metaList('hook_types').map((ht) => ({ value: ht.value, label: ht.label, title: ht.description })),
    value: [], max: 15, ariaLabel: t('Hook types'),
  });
  const countOpts = [1, 3, 5, 10, 20].filter((n) => n <= maxHooks());
  const count = selectBox(countOpts.map((n) => ({ value: String(n), label: String(n) })), { value: String(countOpts.includes(5) ? 5 : countOpts[countOpts.length - 1]), onChange: () => est.refresh() });
  const est = estimator(() => ({ type: 'hooks', count: Number(count.value) || 5 }));

  const results = h('section', { class: 'results', 'aria-live': 'polite' });
  const bar = h('div', { class: 'result-bar' });
  const grid = h('div', { class: 'card-list' });
  const submit = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, icon('zap', 18), t('Generate hooks'));
  const moreBtn = h('button', { class: 'btn', type: 'button' }, icon('plus', 16), t('Generate more'));

  const body = (existing) => clean({
    title: title.value, short_concept: concept.value, main_conflict: conflict.value, genre_id: genre.value,
    hook_types: types.getValue(), count: Number(count.value) || 5, language: language.value, tone: tone.value,
    preset_id: preset.value, story_mode: mode.value !== 'standalone' ? mode.value : undefined, additional_instructions: extra.value,
    existing_hooks: existing?.length ? existing.slice(-20) : undefined,
  });

  const cardOpts = () => ({
    genreId: genre.value || undefined,
    onSelect: (item, on) => { if (on) selected.add(item); else selected.delete(item); drawBar(); },
  });

  function drawBar() {
    const all = h('input', { class: 'check', type: 'checkbox', 'aria-label': t('Select all'), checked: items.length > 0 && selected.size === items.length,
      onChange: (e) => {
        cards.forEach((c, i) => { const cb = c.querySelector('.check'); cb.checked = e.target.checked; c.classList.toggle('is-selected', e.target.checked); if (e.target.checked) selected.add(items[i]); else selected.delete(items[i]); });
        drawBar();
      } });
    const text = (list) => list.map((i) => `${i.hook_text}\n(${i.hook_type})`).join('\n\n');
    put(bar, h('label', { class: 'row' }, all, h('span', null, items.length === 1 ? t('1 hook for “{title}”', { title: title.value.trim() }) : t('{n} hooks for “{title}”', { n: items.length, title: title.value.trim() }))),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-sm', type: 'button', disabled: !selected.size, onClick: async () => { await copyText(text(items.filter((i) => selected.has(i)))); toastOk(t('Copied selected hooks')); } }, icon('copy', 15), t('Copy selected')),
        h('button', { class: 'btn btn-sm', type: 'button', onClick: async () => { await copyText(items.map((i) => itemToText('hook', i)).join('\n\n----------\n\n')); toastOk(t('Copied all hooks')); } }, icon('copy', 15), t('Copy all details'))));
  }

  function drawResults() {
    selected.clear();
    cards = items.map((it) => hookCard(it, cardOpts()));
    put(grid, cards);
    drawBar();
    put(results, bar, grid, h('div', { class: 'center' }, moreBtn));
  }

  async function generate({ append }) {
    if (!title.value.trim()) { title.focus(); reportError(new Error(t('Enter the title these hooks are for.'))); return; }
    if (!append) put(results, skeletonCards(3));
    try {
      const { data, meta } = await api.ai('/ai/hooks', body(append ? items.map((i) => i.hook_text) : undefined));
      setBalance(meta?.balance);
      const got = data.items || [];
      items = append ? [...items, ...got] : got;
      if (!items.length) { put(results, emptyState({ icon: 'zap', title: t('No hooks returned'), text: t('Try again with a more specific concept.') })); return; }
      drawResults();
      est.refresh();
      toastOk(`${got.length === 1 ? t('Generated 1 hook') : t('Generated {n} hooks', { n: got.length })} · ${t('{n} credits', { n: meta?.cost ?? 0 })}`);
    } catch (e) {
      if (append) reportError(e); else put(results, aiErrorState(e, { onRetry: () => form.requestSubmit() }));
      est.refresh();
    }
  }

  moreBtn.addEventListener('click', () => withBusy(moreBtn, () => generate({ append: true })));

  // ---- pick a title from the library ----
  function pickFromLibrary() {
    const list = h('div', { class: 'list-card' });
    const q = h('input', { class: 'input', type: 'search', placeholder: t('Search saved titles…'), 'aria-label': t('Search saved titles'), onInput: debounce(() => load(), 300) });
    async function load() {
      put(list, skeletonRows(4));
      try {
        const { data } = await api.get('/projects', { type: 'title', q: q.value.trim(), limit: 30 });
        put(list, data.length ? data.map((p) => h('button', { class: 'list-row', type: 'button', onClick: () => use(p) },
          h('span', { class: 'row-main' }, h('strong', null, p.title), h('span', { class: 'muted small' }, p.content_json?.short_concept || p.genre_name || ''))))
          : emptyState({ icon: 'folder', title: t('No saved titles'), text: t('Save titles from the Title Generator first.') }));
      } catch (e) { put(list, aiErrorState(e, { onRetry: load })); }
    }
    function use(p) {
      const c = p.content_json || {};
      title.value = c.title || p.title;
      concept.value = c.short_concept || '';
      conflict.value = c.main_conflict || '';
      if (p.genre_id) genre.value = p.genre_id;
      if (c.language) language.value = c.language;
      m.close();
      toastOk(t('Title loaded'));
    }
    const m = openModal({ title: t('Pick a saved title'), size: 'md', content: h('div', { class: 'stack' }, q, list) });
    load();
  }

  const form = h('form', { class: 'card card-pad stack-lg', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    withBusy(submit, () => generate({ append: false }));
  } },
  h('div', { class: 'row between' }, h('h2', { class: 'section-title' }, t('Which story is this for?')),
    h('button', { class: 'btn btn-sm', type: 'button', onClick: pickFromLibrary }, icon('folder', 15), t('Pick from library'))),
  field(t('Title'), title, { required: true, hint: t('Hooks are written specifically for this title and concept.') }),
  field(t('Short concept'), concept), field(t('Main conflict'), conflict),
  h('div', { class: 'grid-3' }, field(t('Genre'), genre), field(t('Language'), language), field(t('Tone'), tone)),
  field(t('Hook types'), types, { hint: t('Select none to let the AI choose the best fit, or pick any of the 15 types.') }),
  h('div', { class: 'grid-3' },
    field(t('Number of hooks'), count),
    field(t('Story preset'), preset, { lock: allowed('presets') ? null : 'Creator' }),
    field(t('Story type'), mode, { lock: allowed('advanced') ? null : 'Pro' })),
  field(t('Additional instructions'), extra, { lock: allowed('advanced') ? null : 'Pro' }),
  h('div', { class: 'form-foot' }, est, submit));

  put(root, pageHead(t('Hook Generator'), t('Hooks designed for the first seconds of your clip, tied directly to your title and story concept.')), form, results);
  put(results, emptyState({ icon: 'zap', title: t('Your hooks will appear here'), text: t('Enter a title, choose hook types and generate.') }));
}
