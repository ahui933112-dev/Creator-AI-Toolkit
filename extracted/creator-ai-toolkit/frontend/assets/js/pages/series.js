import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { defaultLanguage, defaultTone, labelOf, metaList, setBalance, takePrefill } from '../meta.js';
import { allowed, maxEpisodes } from '../plan.js';
import { copyText, downloadFile, itemToText, safeFilename } from '../format.js';
import { emptyState, errorState, pageHead, skeletonCards, toastOk, withBusy } from '../ui.js';
import { clean, estimator, field, selectBox, textArea, textInput } from '../components/forms.js';
import { genrePicker } from '../components/genrePicker.js';
import { actBtn, saveButtons } from '../components/cards.js';
import { seriesView } from '../components/views.js';
import { aiErrorState, reportError } from '../components/errors.js';
import { linkProject, savedProject, updateSaved } from '../components/save.js';

export async function mount(root, ctx) {
  if (!allowed('series')) {
    put(root, pageHead('Series Generator', 'Plan long-running AI animation series with continuity.'),
      h('div', { class: 'card card-pad' }, emptyState({
        icon: 'lock', title: 'Series Generator is on the Creator plan',
        text: 'Upgrade to plan multi-episode series with character profiles, episode hooks, cliffhangers and a long-term mystery.',
        action: h('a', { class: 'btn btn-primary', href: '/pricing' }, 'View plans'),
      })));
    return;
  }

  const pre = takePrefill('series') || {};
  let current = null;
  let genreIds = [];

  const result = h('section', { class: 'results', 'aria-live': 'polite' });
  const top = h('div', { class: 'stack-lg' });
  put(root, pageHead('Series Generator', 'Design a long-running AI animation series: premise, characters, episodes, hooks and a mystery that is not resolved too early.'), top, result);

  // ---------- open a saved series (generate next episodes) ----------
  if (ctx.query.project) {
    put(result, skeletonCards(1));
    try {
      const { data: p } = await api.get(`/projects/${encodeURIComponent(ctx.query.project)}`);
      if (p.project_type !== 'series') throw new Error('This library item is not a series.');
      current = { ...p.content_json };
      linkProject(current, p);
      genreIds = p.genre_id ? [p.genre_id] : [];
      put(top, h('div', { class: 'notice' }, icon('info', 18), h('span', null, `Continuing “${p.title}”. New episodes are added to this saved series. `), h('a', { href: '/series' }, 'Start a new series instead')));
      drawSeries();
    } catch (e) { put(result, errorState(e, { onRetry: () => mount(root, ctx) })); }
    return;
  }

  // ---------- new series form ----------
  const picker = genrePicker({ max: Math.min(3, maxGenres()), value: pre.genre_ids || [] });
  const name = textInput({ value: pre.series_name || '', placeholder: 'Series name', maxlength: 150 });
  const character = textInput({ value: pre.main_character || '', placeholder: 'Main character (optional)' });
  const hint = textArea({ value: pre.premise_hint || '', placeholder: 'Premise idea (optional)', maxlength: 1500 });
  const epMax = Math.max(1, maxEpisodes());
  const episodes = textInput({ type: 'number', min: 1, max: epMax, value: String(Math.min(5, epMax)), onInput: () => est.refresh() });
  const duration = selectBox(metaList('series_durations'), { value: metaList('series_durations').some((d) => d.value === '60s') ? '60s' : undefined });
  const language = selectBox(metaList('languages'), { value: pre.language || defaultLanguage() });
  const tone = selectBox(metaList('tones'), { value: defaultTone(), placeholder: 'Any tone' });
  const modes = metaList('story_modes');
  const mode = selectBox(modes, { value: 'long_running' });
  const modeHint = h('p', { class: 'hint' }, modes.find((m) => m.value === 'long_running')?.description || '');
  mode.addEventListener('change', () => { modeHint.textContent = modes.find((m) => m.value === mode.value)?.description || ''; });
  const preset = selectBox(state.presets.map((p) => ({ value: p.id, label: p.name })), { placeholder: 'No preset', disabled: !allowed('presets') });
  const extra = textArea({ placeholder: 'Extra instructions (optional)', disabled: !allowed('advanced') });
  const epCount = () => Math.min(epMax, Math.max(1, parseInt(episodes.value, 10) || 1));
  const est = estimator(() => ({ type: 'series', episodes: epCount() }));
  const submit = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, icon('layers', 18), 'Generate series');

  const form = h('form', { class: 'card card-pad stack-lg', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    if (!name.value.trim()) { name.focus(); reportError(new Error('Enter a series name.')); return; }
    withBusy(submit, async () => {
      put(result, skeletonCards(2));
      try {
        const { data, meta } = await api.ai('/ai/series', clean({
          series_name: name.value, genre_ids: picker.getIds(), main_character: character.value, premise_hint: hint.value,
          episode_count: epCount(), episode_duration: duration.value, language: language.value, tone: tone.value,
          story_mode: mode.value, preset_id: preset.value, additional_instructions: extra.value,
        }));
        setBalance(meta?.balance);
        current = data.item;
        genreIds = picker.getIds();
        drawSeries();
        est.refresh();
        toastOk(`Series generated · ${meta?.cost ?? 0} credits`);
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) { put(result, aiErrorState(err, { onRetry: () => form.requestSubmit() })); est.refresh(); }
    });
  } },
  field('Series name', name, { required: true }),
  field('Genres', picker.el, { hint: `Up to ${Math.min(3, maxGenres())}.` }),
  h('div', { class: 'grid-2' }, field('Main character', character), field(`Number of episodes (1–${epMax})`, episodes)),
  field('Premise idea', hint),
  h('div', { class: 'grid-3' }, field('Episode duration', duration), field('Language', language), field('Story tone', tone)),
  h('div', { class: 'grid-2' }, field('Story mode', mode), field('Story preset', preset, { lock: allowed('presets') ? null : 'Creator' })),
  modeHint,
  field('Additional instructions', extra, { lock: allowed('advanced') ? null : 'Pro' }),
  h('div', { class: 'form-foot' }, est, submit));
  put(top, form);
  put(result, emptyState({ icon: 'layers', title: 'Your series plan will appear here', text: 'Name your series and generate. You decide when it ends — add more episodes later.' }));

  // ---------- result + continue ----------
  function drawSeries() {
    const canContinue = current.story_mode !== 'final_episode';
    const actions = [
      actBtn('Copy', 'copy', async () => { await copyText(itemToText('series', current)); toastOk('Series copied'); }),
      actBtn('Export TXT', 'download', () => downloadFile(`${safeFilename(current.series_name)}.txt`, itemToText('series', current))),
      ...saveButtons('series', current, () => genreIds[0]),
    ];
    put(result, seriesView(current, { actions, extra: canContinue ? continuePanel() : finalNote() }));
  }

  const finalNote = () => h('div', { class: 'notice' }, icon('check', 18), h('span', null, 'This series is marked as finished (final episode).'));

  function continuePanel() {
    const maxNext = Math.max(1, Math.min(epMax, 10));
    const n = textInput({ type: 'number', min: 1, max: maxNext, value: String(Math.min(3, maxNext)), onInput: () => cEst.refresh() });
    const getN = () => Math.min(maxNext, Math.max(1, parseInt(n.value, 10) || 1));
    const finalBox = h('input', { class: 'check', type: 'checkbox', id: 'make-final' });
    const cEst = estimator(() => ({ type: 'series', episodes: getN() }));
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, icon('plus', 16), 'Generate next episodes');
    const err = h('div');
    btn.addEventListener('click', () => withBusy(btn, async () => {
      put(err);
      try {
        await continueSeries(getN(), finalBox.checked);
      } catch (e) { put(err, aiErrorState(e)); }
    }));
    return h('div', { class: 'continue-panel' },
      h('h3', null, 'Continue the series'),
      h('p', { class: 'muted' }, 'Each new episode continues from the previous ones. The main mystery stays open until you choose to finish.'),
      h('div', { class: 'row wrap' }, field('How many episodes?', n),
        h('label', { class: 'row', for: 'make-final' }, finalBox, h('span', null, 'Make this the final episode(s) — resolve the story'))),
      h('div', { class: 'form-foot' }, cEst, btn), err);
  }

  async function continueSeries(count, final) {
    const eps = current.episodes || [];
    const last = eps.reduce((m, e) => Math.max(m, Number(e.episode_number) || 0), 0);
    const body = clean({
      series_name: current.series_name, genre_ids: genreIds, episode_count: count,
      episode_duration: current.episode_duration, language: current.language || defaultLanguage(), tone: tone?.value,
      story_mode: final ? 'final_episode' : (current.story_mode && current.story_mode !== 'standalone' ? current.story_mode : 'long_running'),
      continue_from: clean({
        series_premise: current.series_premise,
        character_profiles: current.character_profiles,
        long_term_mystery: current.long_term_mystery,
        unresolved_question: current.unresolved_question,
        episodes: eps.slice(-10).map((e) => clean({ episode_number: e.episode_number, title: e.title, story_concept: e.story_concept, cliffhanger: e.cliffhanger })),
        start_episode: last + 1,
        development_notes: (current.character_development || []).map((c) => `${c.name}: ${c.development}`).join('\n').slice(0, 1500),
      }),
    });
    const { data, meta } = await api.ai('/ai/series', body);
    setBalance(meta?.balance);
    const it = data.item;
    current.episodes = [...eps, ...(it.episodes || [])];
    if (it.character_profiles?.length) {
      const map = new Map((current.character_profiles || []).map((c) => [c.name, c]));
      it.character_profiles.forEach((c) => map.set(c.name, { ...map.get(c.name), ...c }));
      current.character_profiles = [...map.values()];
    }
    if (it.long_term_mystery) current.long_term_mystery = it.long_term_mystery;
    if (it.unresolved_question) current.unresolved_question = it.unresolved_question;
    if (it.character_development?.length) current.character_development = it.character_development;
    if (final) current.story_mode = 'final_episode';
    if (savedProject(current)) {
      try { await updateSaved(current); toastOk('Saved series updated'); } catch (e) { reportError(e); }
    }
    drawSeries();
    toastOk(`Added ${(it.episodes || []).length} episode(s) · ${meta?.cost ?? 0} credits`);
  }

  // `tone` only exists in the new-series form; keep a safe reference for continue requests.
  void labelOf;
}

function maxGenres() { return Number(state.me?.plan?.limits?.max_genres_per_request) || 1; }
