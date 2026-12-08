import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { defaultLanguage, defaultTone, metaList, setBalance } from '../meta.js';
import { allowed, maxGenres, maxTitles } from '../plan.js';
import { copyText, titlesToText } from '../format.js';
import { pageHead, skeletonCards, toast, toastOk, withBusy, emptyState } from '../ui.js';
import { chipGroup, clean, estimator, field, selectBox, textArea, textInput } from '../components/forms.js';
import { genrePicker, subgenrePicker } from '../components/genrePicker.js';
import { titleCard } from '../components/cards.js';
import { aiErrorState, reportError } from '../components/errors.js';
import { t } from '../i18n/index.js';

export async function mount(root) {
  let items = [];
  const selected = new Set();
  let cards = [];

  const subs = subgenrePicker({ max: 5 });
  const picker = genrePicker({ max: maxGenres(), onChange: () => subs.update(picker.getGenres()) });

  const topic = textInput({ placeholder: t('e.g. A phone that rings from inside the wall') });
  const character = textInput({ placeholder: t('e.g. A night-shift security guard') });
  const setting = textInput({ placeholder: t('e.g. An abandoned shopping mall') });
  const audience = textInput({ placeholder: t('e.g. Teens who love mystery clips') });
  const language = selectBox(metaList('languages'), { value: defaultLanguage() });
  const tone = selectBox(metaList('tones'), { value: defaultTone(), placeholder: t('Any tone') });
  const length = selectBox(metaList('story_lengths'), { placeholder: t('Any length') });
  const mode = selectBox(metaList('story_modes'), { value: 'standalone', disabled: !allowed('advanced') });
  const preset = selectBox(state.presets.map((p) => ({ value: p.id, label: p.name })), { placeholder: t('No preset'), disabled: !allowed('presets') });
  const extra = textArea({ placeholder: t('Anything else the AI should know (style, things to avoid…)'), disabled: !allowed('advanced') });

  const presetHint = h('p', { class: 'hint' });
  preset.addEventListener('change', () => { presetHint.textContent = state.presets.find((p) => p.id === preset.value)?.description || ''; });

  // number of titles
  const counts = (state.meta?.title_counts || [5, 10, 20, 30]).map((n) => ({
    value: String(n), label: String(n), locked: n > maxTitles(),
    onBlocked: () => toast(t('Your plan allows up to {n} titles per request.', { n: maxTitles() }), 'info'),
  }));
  counts.push({ value: 'custom', label: t('Custom'), locked: !allowed('bulk'), onBlocked: () => toast(t('Custom amounts are part of the Pro plan.'), 'info') });
  const defaultCount = String(Math.min(10, maxTitles()));
  const countChips = chipGroup({ options: counts, value: [defaultCount], multi: false, ariaLabel: t('Number of titles'), onChange: () => { syncCustom(); est.refresh(); } });
  const customInput = textInput({ type: 'number', min: 1, max: maxTitles(), value: String(Math.min(30, maxTitles())), onInput: () => est.refresh() });
  const customWrap = h('div', { class: 'custom-count', hidden: true }, field(t('Custom amount (1–{max})', { max: maxTitles() }), customInput));
  const syncCustom = () => { customWrap.hidden = countChips.getValue()[0] !== 'custom'; };
  const getCount = () => {
    const v = countChips.getValue()[0];
    if (v === 'custom') return Math.min(maxTitles(), Math.max(1, parseInt(customInput.value, 10) || 1));
    return Number(v) || 10;
  };
  const est = estimator(() => ({ type: 'titles', count: getCount() }));

  const results = h('section', { class: 'results', 'aria-live': 'polite' });
  const submit = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, icon('sparkle', 18), t('Generate titles'));

  const buildBody = () => clean({
    genre_ids: picker.getIds(), subgenre_ids: subs.getIds(),
    topic: topic.value, main_character: character.value, setting: setting.value, target_audience: audience.value,
    language: language.value, tone: tone.value, story_length: length.value, count: getCount(),
    preset_id: preset.value, story_mode: mode.value !== 'standalone' ? mode.value : undefined,
    additional_instructions: extra.value,
  });

  const cardOpts = () => ({
    genreId: picker.getIds()[0], language: language.value,
    onSimilar: similar,
    onSelect: (item, on) => { if (on) selected.add(item); else selected.delete(item); drawBar(); },
  });

  const bar = h('div', { class: 'result-bar' });
  const grid = h('div', { class: 'card-list' });

  function drawBar() {
    const all = h('input', { class: 'check', type: 'checkbox', 'aria-label': t('Select all'), checked: items.length > 0 && selected.size === items.length,
      onChange: (e) => {
        cards.forEach((c, i) => { const cb = c.querySelector('.check'); cb.checked = e.target.checked; c.classList.toggle('is-selected', e.target.checked); if (e.target.checked) selected.add(items[i]); else selected.delete(items[i]); });
        drawBar();
      } });
    put(bar, h('label', { class: 'row' }, all, h('span', null, items.length === 1 ? t('1 title') : t('{n} titles', { n: items.length }))),
      h('div', { class: 'row' },
        selected.size ? h('span', { class: 'muted small' }, t('{n} selected', { n: selected.size })) : null,
        h('button', { class: 'btn btn-sm', type: 'button', disabled: !selected.size, onClick: async () => { await copyText(titlesToText(items.filter((i) => selected.has(i)))); toastOk(selected.size === 1 ? t('Copied 1 title') : t('Copied {n} titles', { n: selected.size })); } }, icon('copy', 15), t('Copy selected')),
        h('button', { class: 'btn btn-sm', type: 'button', onClick: async () => { await copyText(titlesToText(items)); toastOk(t('Copied all titles')); } }, icon('copy', 15), t('Copy all'))));
  }

  function drawResults() {
    selected.clear();
    cards = items.map((it) => titleCard(it, cardOpts()));
    put(grid, cards);
    drawBar();
    put(results, bar, grid);
  }

  async function generate(body, { append = false } = {}) {
    if (!append) put(results, skeletonCards(3));
    try {
      const { data, meta } = await api.ai('/ai/titles', body);
      setBalance(meta?.balance);
      const got = data.items || [];
      items = append ? [...items, ...got] : got;
      if (!items.length) { put(results, emptyState({ icon: 'sparkle', title: t('No titles returned'), text: t('Try again or adjust your inputs.') })); return; }
      if (append) {
        const added = got.map((it) => titleCard(it, cardOpts()));
        cards.push(...added);
        grid.append(...added);
        drawBar();
      } else drawResults();
      est.refresh();
      const refunded = meta?.refunded ? ` ${t('({n} refunded)', { n: meta.refunded })}` : '';
      toastOk(`${got.length === 1 ? t('Generated 1 title') : t('Generated {n} titles', { n: got.length })} · ${t('{n} credits', { n: meta?.cost ?? 0 })}${refunded}`);
      if (!append) results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      if (append) reportError(e);
      else put(results, aiErrorState(e, { onRetry: () => form.requestSubmit() }));
      est.refresh();
    }
  }

  async function similar(item) {
    await generate(clean({
      similar_to: clean({ title: item.title, short_concept: item.short_concept, genre: item.genre }),
      language: item.language || language.value, tone: tone.value, count: Math.min(5, maxTitles()),
      genre_ids: picker.getIds(),
      exclude_titles: allowed('advanced') ? items.map((i) => i.title).slice(-100) : undefined,
    }), { append: true });
  }

  const form = h('form', { class: 'card card-pad stack-lg', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    withBusy(submit, () => generate(buildBody()));
  } },
  field(t('Genres'), picker.el, { hint: maxGenres() === 1 ? t('Pick up to 1 genre. Leave empty to let the AI choose.') : t('Pick up to {n} genres. Leave empty to let the AI choose.', { n: maxGenres() }) }),
  subs.el,
  h('div', { class: 'grid-2' },
    field(t('Topic'), topic), field(t('Main character'), character), field(t('Setting'), setting), field(t('Target audience'), audience)),
  h('div', { class: 'grid-3' },
    field(t('Language'), language), field(t('Tone'), tone), field(t('Story length'), length)),
  h('div', { class: 'grid-2' },
    field(t('Story preset'), preset, { lock: allowed('presets') ? null : 'Creator', hint: allowed('presets') ? null : t('Story style presets are available on Creator and Pro.') }),
    field(t('Story type'), mode, { lock: allowed('advanced') ? null : 'Pro' })),
  presetHint,
  field(t('Number of titles'), countChips, { hint: t('Your plan allows up to {n} per request.', { n: maxTitles() }) }),
  customWrap,
  field(t('Additional instructions'), extra, { lock: allowed('advanced') ? null : 'Pro' }),
  h('div', { class: 'form-foot' }, est, submit));

  put(root, pageHead(t('Title Generator'), t('Generate story titles with a concept, conflict, hook, ending and series potential. Every field is optional.')), form, results);
  put(results, emptyState({ icon: 'type', title: t('Your titles will appear here'), text: t('Choose a genre (or nothing at all) and press Generate. Results are never pre-filled with sample content.') }));
}
