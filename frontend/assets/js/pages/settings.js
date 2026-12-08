import { h, icon, mount as put } from '../dom.js';
import { t } from '../i18n/index.js';
import { langSwitch } from '../components/langSwitch.js';
import { api, fetchAll } from '../api.js';
import { setState, state } from '../store.js';
import { signOut, updatePassword } from '../auth.js';
import { confirmDialog, pageHead, toastErr, toastOk, withBusy } from '../ui.js';
import { downloadFile, fmtDay, fmtNum } from '../format.js';
import { field, selectBox, textInput } from '../components/forms.js';
import { metaList } from '../meta.js';
import { reportError } from '../components/errors.js';

export async function mount(root) {
  const me = state.me;
  const appLang = h('section', { class: 'card card-pad stack' }, h('h2', { class: 'section-title' }, t('Interface language')), h('p', { class: 'muted' }, t('Choose the language used across the website.')), langSwitch());
  const name = textInput({ value: me.display_name || '', maxlength: 80 });
  const lang = selectBox(metaList('languages'), { value: me.preferences?.default_language || 'th' });
  const tone = selectBox(metaList('tones'), { value: me.preferences?.default_tone || '', placeholder: t('No default tone') });
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, t('Save profile'));

  const profile = h('form', { class: 'card card-pad stack', onSubmit: async (e) => {
    e.preventDefault();
    await withBusy(saveBtn, async () => {
      try {
        const preferences = { default_language: lang.value };
        if (tone.value) preferences.default_tone = tone.value;
        const { data } = await api.patch('/me', { display_name: name.value.trim(), preferences });
        setState({ me: data });
        toastOk(t('Profile saved'));
      } catch (err) { reportError(err); }
    });
  } },
  h('h2', { class: 'section-title' }, t('Profile & defaults')),
  field(t('Email'), textInput({ value: me.email, disabled: true })),
  field(t('Display name'), name),
  h('div', { class: 'grid-2' }, field(t('Default language'), lang), field(t('Default tone'), tone)),
  h('div', null, saveBtn));

  const p1 = textInput({ type: 'password', maxlength: 128, autocomplete: 'new-password' });
  const p2 = textInput({ type: 'password', maxlength: 128, autocomplete: 'new-password' });
  const pwBtn = h('button', { class: 'btn', type: 'submit' }, t('Change password'));
  const password = h('form', { class: 'card card-pad stack', onSubmit: async (e) => {
    e.preventDefault();
    if (p1.value.length < 8) { toastErr(t('Password must be at least 8 characters.')); return; }
    if (p1.value !== p2.value) { toastErr(t('Passwords do not match.')); return; }
    await withBusy(pwBtn, async () => {
      try { await updatePassword(p1.value); p1.value = ''; p2.value = ''; toastOk(t('Password updated')); } catch (err) { toastErr(err.message || t('Could not update password')); }
    });
  } },
  h('h2', { class: 'section-title' }, t('Password')),
  h('div', { class: 'grid-2' }, field(t('New password'), p1), field(t('Confirm new password'), p2)),
  h('div', null, pwBtn));

  const sub = state.me.subscription || {};
  const plan = h('section', { class: 'card card-pad stack' },
    h('h2', { class: 'section-title' }, t('Plan & credits')),
    h('div', { class: 'grid-3' },
      h('div', null, h('div', { class: 'muted small' }, t('Plan')), h('strong', null, t(state.me.plan?.name || 'Free'))),
      h('div', null, h('div', { class: 'muted small' }, t('Credit balance')), h('strong', null, fmtNum(state.me.wallet?.balance))),
      h('div', null, h('div', { class: 'muted small' }, t('Period ends')), h('strong', null, fmtDay(sub.current_period_end)))),
    h('div', { class: 'row' }, h('a', { class: 'btn', href: '/pricing' }, t('View plans')), h('a', { class: 'btn btn-ghost', href: '/history' }, t('Credit history'))));

  const exportBtn = h('button', { class: 'btn', type: 'button', onClick: () => withBusy(exportBtn, async () => {
    try {
      const rows = await fetchAll('/projects', { sort: 'recent' });
      downloadFile(`creator-ai-toolkit-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(rows, null, 2), 'application/json');
      toastOk(rows.length === 1 ? t('Exported 1 project') : t('Exported {n} projects', { n: rows.length }));
    } catch (err) { reportError(err); }
  }) }, icon('download', 16), t('Export all my projects (JSON)'));

  const data = h('section', { class: 'card card-pad stack' },
    h('h2', { class: 'section-title' }, t('Your data')),
    h('p', { class: 'muted' }, t('Download everything saved in your library.')),
    h('div', null, exportBtn));

  const out = h('button', { class: 'btn btn-danger-ghost', type: 'button', onClick: async () => {
    if (await confirmDialog({ title: t('Sign out?'), message: t('You will need to sign in again.'), confirmText: t('Sign out') })) signOut();
  } }, icon('logout', 16), t('Sign out'));

  put(root, pageHead(t('Settings'), t('Manage your account and defaults.')), h('div', { class: 'stack-lg narrow' }, appLang, profile, plan, password, data, h('div', null, out)));
}
