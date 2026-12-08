import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { defaultLanguage, defaultTone, genreIdByName, metaList, setBalance, setPrefill, takePrefill } from '../meta.js';
import { allowed } from '../plan.js';
import { copyText, itemToText } from '../format.js';
import { emptyState, pageHead, skeletonCards, toastOk, withBusy } from '../ui.js';
import { clean, estimator, field, genreOptions, selectBox, textArea, textInput } from '../components/forms.js';
import { actBtn, saveButtons } from '../components/cards.js';
import { storyView } from '../components/views.js';
import { aiErrorState } from '../components/errors.js';
import { navigate } from '../router.js';
import { t } from '../i18n/index.js';

export async function mount(root) {
  const pre = takePrefill('story') || {};
  const ready = takePrefill('story_result');

  const title = textInput({ value: pre.title || '', placeholder: t('The title to expand into a story'), maxlength: 200 });
  const concept = textArea({ value: pre.short_concept || '', placeholder: t('Short concept (optional)'), maxlength: 1500 });
  const hook = textInput({ value: pre.hook || '', placeholder: t('Opening hook (optional)'), maxlength: 500 });
  const conflict = textInput({ value: pre.main_conflict || '', placeholder: t('Main conflict (optional)') });
  const character = textInput({ placeholder: t('Main character (optional)') });
  const setting = textInput({ placeholder: t('Setting (optional)') });
  const genre = selectBox(genreOptions(), { value: pre.genre_id || genreIdByName(pre.genre) || '', placeholder: t('No genre') });
  const language = selectBox(metaList('languages'), { value: pre.language || defaultLanguage() });
  const tone = selectBox(metaList('tones'), { value: defaultTone(), placeholder: t('Any tone') });
  const length = selectBox(metaList('story_lengths'), { placeholder: t('Any length') });
  const mode = selectBox(metaList('story_modes'), { value: 'standalone', disabled: !allowed('advanced') });
  const preset = selectBox(state.presets.map((p) => ({ value: p.id, label: p.name })), { placeholder: t('No preset'), disabled: !allowed('presets') });
  const extra = textArea({ placeholder: t('Extra instructions (optional)'), disabled: !allowed('advanced') });
  const est = estimator(() => ({ type: 'story_idea' }));

  const result = h('section', { class: 'results', 'aria-live': 'polite' });
  const submit = h('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, icon('book', 18), t('Generate story idea'));

  const body = () => clean({
    title: title.value, short_concept: concept.value, hook: hook.value, main_conflict: conflict.value,
    genre_id: genre.value, main_character: character.value, setting: setting.value, language: language.value,
    tone: tone.value, story_length: length.value, story_mode: mode.value !== 'standalone' ? mode.value : undefined,
    preset_id: preset.value, additional_instructions: extra.value,
  });

  function show(story) {
    const actions = [
      actBtn(t('Copy'), 'copy', async () => { await copyText(itemToText('story_idea', story)); toastOk(t('Story idea copied')); }),
      ...saveButtons('story_idea', story, () => genre.value || undefined),
      actBtn(t('Create Series'), 'layers', () => {
        setPrefill('series', {
          series_name: story.story_title, main_character: story.main_character,
          premise_hint: [story.story_premise, story.possible_continuation].filter(Boolean).join(' — '),
          language: story.language || language.value, genre_ids: genre.value ? [genre.value] : [],
        });
        navigate('/series');
      }),
      actBtn(t('Regenerate'), 'refresh', () => generate()),
    ];
    put(result, storyView(story, { actions }));
  }

  async function generate() {
    if (!title.value.trim()) { title.focus(); put(result, aiErrorState(new Error(t('Enter a title to expand.')))); return; }
    put(result, skeletonCards(1));
    try {
      const { data, meta } = await api.ai('/ai/story-ideas', body());
      setBalance(meta?.balance);
      show(data.item);
      est.refresh();
      toastOk(`${t('Story idea created')} · ${t('{n} credits', { n: meta?.cost ?? 0 })}`);
      result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      put(result, aiErrorState(e, { onRetry: () => form.requestSubmit() }));
      est.refresh();
    }
  }

  const form = h('form', { class: 'card card-pad stack-lg', novalidate: true, onSubmit: (e) => { e.preventDefault(); withBusy(submit, generate); } },
    field(t('Title'), title, { required: true }),
    field(t('Short concept'), concept),
    h('div', { class: 'grid-2' }, field(t('Hook'), hook), field(t('Main conflict'), conflict)),
    h('div', { class: 'grid-2' }, field(t('Main character'), character), field(t('Setting'), setting)),
    h('div', { class: 'grid-3' }, field(t('Genre'), genre), field(t('Language'), language), field(t('Tone'), tone)),
    h('div', { class: 'grid-3' },
      field(t('Story length'), length),
      field(t('Story preset'), preset, { lock: allowed('presets') ? null : 'Creator' }),
      field(t('Story type'), mode, { lock: allowed('advanced') ? null : 'Pro', hint: t('Standalone stories end cleanly — a cliffhanger is never forced.') })),
    field(t('Additional instructions'), extra, { lock: allowed('advanced') ? null : 'Pro' }),
    h('div', { class: 'form-foot' }, est, submit));

  put(root, pageHead(t('Story Idea Generator'), t('Expand a title into a short, easy-to-film story concept.')), form, result);
  if (ready?.item) {
    if (ready.source?.title) title.value = ready.source.title;
    show(ready.item);
  } else {
    put(result, emptyState({ icon: 'book', title: t('Your story idea will appear here'), text: t('Enter a title and generate.') }));
  }
}
