import { h, icon, mount as put } from '../dom.js';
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
  const name = textInput({ value: me.display_name || '', maxlength: 80 });
  const lang = selectBox(metaList('languages'), { value: me.preferences?.default_language || 'th' });
  const tone = selectBox(metaList('tones'), { value: me.preferences?.default_tone || '', placeholder: 'No default tone' });
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save profile');

  const profile = h('form', { class: 'card card-pad stack', onSubmit: async (e) => {
    e.preventDefault();
    await withBusy(saveBtn, async () => {
      try {
        const preferences = { default_language: lang.value };
        if (tone.value) preferences.default_tone = tone.value;
        const { data } = await api.patch('/me', { display_name: name.value.trim(), preferences });
        setState({ me: data });
        toastOk('Profile saved');
      } catch (err) { reportError(err); }
    });
  } },
  h('h2', { class: 'section-title' }, 'Profile & defaults'),
  field('Email', textInput({ value: me.email, disabled: true })),
  field('Display name', name),
  h('div', { class: 'grid-2' }, field('Default language', lang), field('Default tone', tone)),
  h('div', null, saveBtn));

  const p1 = textInput({ type: 'password', maxlength: 128, autocomplete: 'new-password' });
  const p2 = textInput({ type: 'password', maxlength: 128, autocomplete: 'new-password' });
  const pwBtn = h('button', { class: 'btn', type: 'submit' }, 'Change password');
  const password = h('form', { class: 'card card-pad stack', onSubmit: async (e) => {
    e.preventDefault();
    if (p1.value.length < 8) { toastErr('Password must be at least 8 characters.'); return; }
    if (p1.value !== p2.value) { toastErr('Passwords do not match.'); return; }
    await withBusy(pwBtn, async () => {
      try { await updatePassword(p1.value); p1.value = ''; p2.value = ''; toastOk('Password updated'); } catch (err) { toastErr(err.message || 'Could not update password'); }
    });
  } },
  h('h2', { class: 'section-title' }, 'Password'),
  h('div', { class: 'grid-2' }, field('New password', p1), field('Confirm new password', p2)),
  h('div', null, pwBtn));

  const sub = state.me.subscription || {};
  const plan = h('section', { class: 'card card-pad stack' },
    h('h2', { class: 'section-title' }, 'Plan & credits'),
    h('div', { class: 'grid-3' },
      h('div', null, h('div', { class: 'muted small' }, 'Plan'), h('strong', null, state.me.plan?.name || 'Free')),
      h('div', null, h('div', { class: 'muted small' }, 'Credit balance'), h('strong', null, fmtNum(state.me.wallet?.balance))),
      h('div', null, h('div', { class: 'muted small' }, 'Period ends'), h('strong', null, fmtDay(sub.current_period_end)))),
    h('div', { class: 'row' }, h('a', { class: 'btn', href: '/pricing' }, 'View plans'), h('a', { class: 'btn btn-ghost', href: '/history' }, 'Credit history')));

  const exportBtn = h('button', { class: 'btn', type: 'button', onClick: () => withBusy(exportBtn, async () => {
    try {
      const rows = await fetchAll('/projects', { sort: 'recent' });
      downloadFile(`creator-ai-toolkit-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(rows, null, 2), 'application/json');
      toastOk(`Exported ${rows.length} project${rows.length === 1 ? '' : 's'}`);
    } catch (err) { reportError(err); }
  }) }, icon('download', 16), 'Export all my projects (JSON)');

  const data = h('section', { class: 'card card-pad stack' },
    h('h2', { class: 'section-title' }, 'Your data'),
    h('p', { class: 'muted' }, 'Download everything saved in your library.'),
    h('div', null, exportBtn));

  const out = h('button', { class: 'btn btn-danger-ghost', type: 'button', onClick: async () => {
    if (await confirmDialog({ title: 'Sign out?', message: 'You will need to sign in again.', confirmText: 'Sign out' })) signOut();
  } }, icon('logout', 16), 'Sign out');

  put(root, pageHead('Settings', 'Manage your account and defaults.'), h('div', { class: 'stack-lg narrow' }, profile, plan, password, data, h('div', null, out)));
}
