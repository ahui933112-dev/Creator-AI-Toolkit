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
import { seriesView, colorDot } from '../components/views.js';
import { aiErrorState, reportError } from '../components/errors.js';
import { linkProject, savedProject, updateSaved } from '../components/save.js';
import { t } from '../i18n/index.js';

export async function mount(root, ctx) {
  if (!allowed('series')) {
    put(root, pageHead(t('Series Generator'), t('Plan long-running AI animation series with continuity.')),
      h('div', { class: 'card card-pad' }, emptyState({
        icon: 'lock', title: t('Series Generator is on the Creator plan'),
        text: t('Upgrade to plan multi-episode series with character profiles, episode hooks, cliffhangers and a long-term mystery.'),
        action: h('a', { class: 'btn btn-primary', href: '/pricing' }, t('View plans')),
      })));
    return;
  }

  const pre = takePrefill('series') || {};
  let current = null;
  let genreIds = [];

  const result = h('section', { class: 'results', 'aria-live': 'polite' });
  const top = h('div', { class: 'stack-lg' });
  put(root, pageHead(t('Series Generator'), t('Design a long-running AI animation series: premise, characters, episodes, hooks and a mystery that is not resolved too early.')), top, result);

  // ---------- open a saved series (generate next episodes) ----------
  if (ctx.query.project) {
    put(result, skeletonCards(1));
    try {
      const { data: p } = await api.get(`/projects/${encodeURIComponent(ctx.query.project)}`);
      if (p.project_type !== 'series') throw new Error(t('This library item is not a series.'));
      current = { ...p.content_json };
      linkProject(current, p);
      genreIds = p.genre_id ? [p.genre_id] : [];
      put(top, h('div', { class: 'notice' }, icon('info', 18), h('span', null, `${t('Continuing “{title}”. New episodes are added to this saved series.', { title: p.title })} `), h('a', { href: '/series' }, t('Start a new series instead'))));
      drawSeries();
    } catch (e) { put(result, errorState(e, { onRetry: () => mount(root, ctx) })); }
    return;
  }

  // ---------- new series form ----------
  const picker = genrePicker({ max: Math.min(3, maxGenres()), value: pre.genre_ids || [] });
  const name = textInput({ value: pre.series_name || '', placeholder: t('Series name'), maxlength: 150 });
  const character = textInput({ value: pre.main_character || '', placeholder: t('Main character (optional)') });
  const hint = textArea({ value: pre.premise_hint || '', placeholder: t('Premise idea (optional)'), maxlength: 1500 });
  const epMax = Math.max(1, maxEpisodes());
  const episodes = textInput({ type: 'number', min: 1, max: epMax, value: String(Math.min(5, epMax)), onInput: () => est.refresh() });
  const duration = selectBox(metaList('series_durations'), { value: metaList('series_durations').some((d) => d.value === '60s') ? '60s' : undefined });
  const language = selectBox(metaList('languages'), { value: pre.language || defaultLanguage() });
  const tone = selectBox(metaList('tones'), { value: defaultTone(), placeholder: t('Any tone') });
  const modes = metaList('story_modes');
  const mode = selectBox(modes, { value: 'long_running' });
  const modeHint = h('p', { class: 'hint' }, modes.find((m) => m.value === 'long_running')?.description || '');
  mode.addEventListener('change', () => { modeHint.textContent = modes.find((m) => m.value === mode.value)?.description || ''; });
  const preset = selectBox(state.presets.map((p) => ({ value: p.id, label: p.name })), { placeholder: t('No preset'), disabled: !allowed('presets') });
  const extra = textArea({ placeholder: t('Extra instructions (optional)'), disabled: !allowed('advanced') });
  // ---------- ready-made formats ----------
  const templates = metaList('series_templates');
  let tplId = '';
  const tplNote = h('p', { class: 'hint' });
  const tplCards = new Map();
  function applyTemplate(id) {
    tplId = tplId === id ? '' : id;
    tplCards.forEach((el, k) => { const on = k === tplId; el.classList.toggle('is-on', on); el.setAttribute('aria-pressed', String(on)); });
    const tp = templates.find((x) => x.value === tplId);
    if (!tp) { tplNote.textContent = ''; return; }
    const d = tp.defaults || {};
    if (d.episode_count) episodes.value = String(Math.min(epMax, d.episode_count));
    if (d.episode_duration && metaList('series_durations').some((x) => x.value === d.episode_duration)) duration.value = d.episode_duration;
    if (d.tone) tone.value = d.tone;
    if (d.story_mode) { mode.value = d.story_mode; modeHint.textContent = modes.find((m) => m.value === mode.value)?.description || ''; }
    const wanted = (tp.genres || []).map((n) => n.toLowerCase());
    const ids = state.genres.filter((g) => wanted.includes(String(g.name).toLowerCase())).map((g) => g.id);
    if (ids.length) picker.setIds(ids);
    tplNote.textContent = t('Format applied. You can still change any setting below. The format only shapes the structure; the story is always new.');
    est.refresh();
  }
  let tplGroup = '';
  const groupBar = h('div', { class: 'chips', role: 'group', 'aria-label': t('Ready-made formats') });
  const groups = [...new Set(templates.map((x) => x.group).filter(Boolean))];
  function drawGroups() {
    put(groupBar, [{ v: '', l: t('All formats') }, ...groups.map((g) => ({ v: g, l: t(g) }))].map((g) =>
      h('button', { class: `chip${tplGroup === g.v ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(tplGroup === g.v),
        onClick: () => { tplGroup = g.v; drawGroups(); tplCards.forEach((el, k) => { el.hidden = !!tplGroup && templates.find((x) => x.value === k)?.group !== tplGroup; }); } }, g.l)));
  }
  drawGroups();
  const gallery = templates.length ? h('div', { class: 'field' },
    h('div', { class: 'field-label' }, t('Ready-made formats')),
    h('p', { class: 'hint' }, t('Pick a format to fill in the settings and set how each episode is built. Optional.')),
    groupBar,
    h('div', { class: 'tpl-grid' }, templates.map((tp) => {
      const btn = h('button', { class: 'tpl-card', type: 'button', 'aria-pressed': 'false', onClick: () => applyTemplate(tp.value) },
        h('strong', null, t(tp.label)), h('span', { class: 'muted small' }, t(tp.description)),
        h('span', { class: 'tpl-meta small' }, `${tp.defaults?.episode_count ?? ''} ${t('episodes')} · ${tp.defaults?.episode_duration ?? ''}`));
      tplCards.set(tp.value, btn);
      return btn;
    })), tplNote) : null;
  // ---------- visual looks (light, colour, camera) ----------
  const looks = metaList('series_looks');
  let lookId = '';
  const lookNote = h('p', { class: 'hint' });
  const lookCards = new Map();
  const opts = (key) => metaList(key).map((o) => ({ value: o.value, label: t(o.label) }));
  const endingType = selectBox(opts('ending_types'), { placeholder: t('Let the AI choose') });
  const subtitleStyle = selectBox(opts('subtitle_styles'), { placeholder: t('Let the AI choose') });
  const layout = selectBox(opts('series_layouts'), { placeholder: t('Let the AI choose') });
  const castSize = selectBox(opts('cast_sizes'), { placeholder: t('Let the AI choose') });
  function applyLook(id) {
    lookId = lookId === id ? '' : id;
    lookCards.forEach((el, k) => { const on = k === lookId; el.classList.toggle('is-on', on); el.setAttribute('aria-pressed', String(on)); });
    const lk = looks.find((x) => x.value === lookId);
    if (!lk) { lookNote.textContent = ''; return; }
    if (lk.caption && !subtitleStyle.value) subtitleStyle.value = lk.caption;
    lookNote.textContent = t('Look applied. The AI adapts the palette to your story and plans light, colour and camera for every episode.');
  }
  const lookGallery = looks.length ? h('div', { class: 'field' },
    h('div', { class: 'field-label' }, t('Visual look')),
    h('p', { class: 'hint' }, t('Choose the light, colour and camera feel of the whole series. Optional.')),
    h('div', { class: 'tpl-grid look-grid' }, looks.map((lk) => {
      const btn = h('button', { class: 'tpl-card look-card', type: 'button', 'aria-pressed': 'false', onClick: () => applyLook(lk.value) },
        h('span', { class: 'swatches', 'aria-hidden': 'true' }, (lk.palette || []).map((c) => colorDot(c.hex, `${c.hex} ${c.role}`))),
        h('strong', null, t(lk.label)), h('span', { class: 'muted small' }, t(lk.description)));
      lookCards.set(lk.value, btn);
      return btn;
    })), lookNote) : null;
  const productionOptions = h('div', { class: 'grid-2' },
    field(t('Episode ending'), endingType), field(t('Subtitle style'), subtitleStyle),
    field(t('Screen layout'), layout), field(t('Characters on screen'), castSize));
  const epCount = () => Math.min(epMax, Math.max(1, parseInt(episodes.value, 10) || 1));
  const est = estimator(() => ({ type: 'series', episodes: epCount() }));
  const submit = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, icon('layers', 18), t('Generate series'));

  const form = h('form', { class: 'card card-pad stack-lg', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    if (!name.value.trim()) { name.focus(); reportError(new Error(t('Enter a series name.'))); return; }
    withBusy(submit, async () => {
      put(result, skeletonCards(2));
      try {
        const { data, meta } = await api.ai('/ai/series', clean({
          series_name: name.value, genre_ids: picker.getIds(), main_character: character.value, premise_hint: hint.value,
          episode_count: epCount(), episode_duration: duration.value, language: language.value, tone: tone.value,
          story_mode: mode.value, template_id: tplId, look_id: lookId, ending_type: endingType.value, subtitle_style: subtitleStyle.value, layout: layout.value, cast_size: castSize.value, preset_id: preset.value, additional_instructions: extra.value,
        }));
        setBalance(meta?.balance);
        current = data.item;
        genreIds = picker.getIds();
        drawSeries();
        est.refresh();
        toastOk(`${t('Series generated')} · ${t('{n} credits', { n: meta?.cost ?? 0 })}`);
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) { put(result, aiErrorState(err, { onRetry: () => form.requestSubmit() })); est.refresh(); }
    });
  } },
  gallery,
  lookGallery,
  productionOptions,
  field(t('Series name'), name, { required: true }),
  field(t('Genres'), picker.el, { hint: t('Up to {n}.', { n: Math.min(3, maxGenres()) }) }),
  h('div', { class: 'grid-2' }, field(t('Main character'), character), field(t('Number of episodes (1–{max})', { max: epMax }), episodes)),
  field(t('Premise idea'), hint),
  h('div', { class: 'grid-3' }, field(t('Episode duration'), duration), field(t('Language'), language), field(t('Story tone'), tone)),
  h('div', { class: 'grid-2' }, field(t('Story mode'), mode), field(t('Story preset'), preset, { lock: allowed('presets') ? null : 'Creator' })),
  modeHint,
  field(t('Additional instructions'), extra, { lock: allowed('advanced') ? null : 'Pro' }),
  h('div', { class: 'form-foot' }, est, submit));
  put(top, form);
  put(result, emptyState({ icon: 'layers', title: t('Your series plan will appear here'), text: t('Name your series and generate. You decide when it ends — add more episodes later.') }));

  // ---------- result + continue ----------
  function drawSeries() {
    const canContinue = current.story_mode !== 'final_episode';
    const actions = [
      actBtn(t('Copy'), 'copy', async () => { await copyText(itemToText('series', current)); toastOk(t('Series copied')); }),
      actBtn(t('Export TXT'), 'download', () => downloadFile(`${safeFilename(current.series_name)}.txt`, itemToText('series', current))),
      ...saveButtons('series', current, () => genreIds[0]),
    ];
    put(result, seriesView(current, { actions, extra: canContinue ? continuePanel() : finalNote() }));
  }

  const finalNote = () => h('div', { class: 'notice' }, icon('check', 18), h('span', null, t('This series is marked as finished (final episode).')));

  function continuePanel() {
    const maxNext = Math.max(1, Math.min(epMax, 10));
    const n = textInput({ type: 'number', min: 1, max: maxNext, value: String(Math.min(3, maxNext)), onInput: () => cEst.refresh() });
    const getN = () => Math.min(maxNext, Math.max(1, parseInt(n.value, 10) || 1));
    const finalBox = h('input', { class: 'check', type: 'checkbox', id: 'make-final' });
    const cEst = estimator(() => ({ type: 'series', episodes: getN() }));
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, icon('plus', 16), t('Generate next episodes'));
    const err = h('div');
    btn.addEventListener('click', () => withBusy(btn, async () => {
      put(err);
      try {
        await continueSeries(getN(), finalBox.checked);
      } catch (e) { put(err, aiErrorState(e)); }
    }));
    return h('div', { class: 'continue-panel' },
      h('h3', null, t('Continue the series')),
      h('p', { class: 'muted' }, t('Each new episode continues from the previous ones. The main mystery stays open until you choose to finish.')),
      h('div', { class: 'row wrap' }, field(t('How many episodes?'), n),
        h('label', { class: 'row', for: 'make-final' }, finalBox, h('span', null, t('Make this the final episode(s) — resolve the story')))),
      h('div', { class: 'form-foot' }, cEst, btn), err);
  }

  function visualNotes(v) {
    if (!v) return '';
    const pal = (v.palette || []).map((c) => `${c.hex} ${c.role}`).join(', ');
    return [v.look && `Look: ${v.look}`, pal && `Palette: ${pal}`, v.lighting && `Lighting: ${v.lighting}`, v.camera && `Camera: ${v.camera}`, v.color_arc && `Colour arc: ${v.color_arc}`].filter(Boolean).join('. ').slice(0, 1500);
  }
  async function continueSeries(count, final) {
    const eps = current.episodes || [];
    const last = eps.reduce((m, e) => Math.max(m, Number(e.episode_number) || 0), 0);
    const body = clean({
      series_name: current.series_name, genre_ids: genreIds, episode_count: count, template_id: current.template_id, look_id: current.look_id, ending_type: current.ending_type, subtitle_style: current.subtitle_style, layout: current.layout, cast_size: current.cast_size,
      episode_duration: current.episode_duration, language: current.language || defaultLanguage(), tone: tone?.value,
      story_mode: final ? 'final_episode' : (current.story_mode && current.story_mode !== 'standalone' ? current.story_mode : 'long_running'),
      continue_from: clean({
        series_premise: current.series_premise,
        character_profiles: current.character_profiles,
        long_term_mystery: current.long_term_mystery,
        unresolved_question: current.unresolved_question,
        episodes: eps.slice(-10).map((e) => clean({ episode_number: e.episode_number, title: e.title, story_concept: e.story_concept, cliffhanger: e.cliffhanger })),
        visual_notes: visualNotes(current.visual_direction),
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
      try { await updateSaved(current); toastOk(t('Saved series updated')); } catch (e) { reportError(e); }
    }
    drawSeries();
    toastOk(`${t('Added {n} episode(s)', { n: (it.episodes || []).length })} · ${t('{n} credits', { n: meta?.cost ?? 0 })}`);
  }

  // `tone` only exists in the new-series form; keep a safe reference for continue requests.
  void labelOf;
}

function maxGenres() { return Number(state.me?.plan?.limits?.max_genres_per_request) || 1; }
