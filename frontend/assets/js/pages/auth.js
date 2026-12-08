import { h, mount, icon } from '../dom.js';
import { APP_NAME, APP_SUB } from '../config.js';
import { clearRecovery, getSession, sendPasswordReset, signIn, signUp, updatePassword } from '../auth.js';
import { navigate } from '../router.js';
import { field, textInput } from '../components/forms.js';
import { withBusy } from '../ui.js';
import { langSwitch } from '../components/langSwitch.js';
import { t } from '../i18n/index.js';

function layout(title, subtitle, ...children) {
  return h('div', { class: 'auth-wrap' },
    h('div', { class: 'row', style: { justifyContent: 'flex-end', width: 'min(440px, 100%)' } }, langSwitch()),
    h('div', { class: 'auth-card card card-pad' },
      h('div', { class: 'auth-brand' },
        h('img', { src: '/assets/images/logo.svg', alt: '', width: '48', height: '48' }),
        h('div', null, h('strong', null, APP_NAME), h('span', { class: 'muted small' }, APP_SUB))),
      h('h1', null, title),
      subtitle ? h('p', { class: 'muted' }, subtitle) : null,
      ...children),
    h('p', { class: 'muted small auth-note' }, t('This site generates ideas, titles and hooks only. It does not create or process videos.')));
}

const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/');

function errorBox() {
  return h('div', { class: 'form-error', role: 'alert', hidden: true });
}
function showError(box, msg) { box.textContent = msg; box.hidden = !msg; }

function login(root, ctx) {
  const email = textInput({ type: 'email', name: 'email', autocomplete: 'email', required: true, maxlength: 254 });
  const pass = textInput({ type: 'password', name: 'password', autocomplete: 'current-password', required: true, maxlength: 200 });
  const err = errorBox();
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('Sign in'));
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    showError(err, '');
    if (!email.value.trim() || !pass.value) { showError(err, t('Enter your email and password.')); return; }
    withBusy(btn, async () => {
      try {
        await signIn(email.value.trim(), pass.value);
        navigate(safeNext(ctx.query.next), { replace: true });
      } catch (ex) { showError(err, ex.message); }
    });
  } },
  field(t('Email'), email, { required: true }), field(t('Password'), pass, { required: true }), err, btn,
  h('div', { class: 'row between small' }, h('a', { href: '/forgot-password' }, t('Forgot password?')), h('a', { href: '/register' }, t('Create an account'))));
  mount(root, layout(t('Welcome back'), t('Sign in to generate titles, hooks and story ideas.'), form));
}

function register(root) {
  const name = textInput({ name: 'name', autocomplete: 'name', maxlength: 80 });
  const email = textInput({ type: 'email', name: 'email', autocomplete: 'email', required: true, maxlength: 254 });
  const pass = textInput({ type: 'password', name: 'password', autocomplete: 'new-password', required: true, maxlength: 200 });
  const pass2 = textInput({ type: 'password', name: 'confirm', autocomplete: 'new-password', required: true, maxlength: 200 });
  const err = errorBox();
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('Create account'));
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    showError(err, '');
    if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { showError(err, t('Enter a valid email address.')); return; }
    if (pass.value.length < 8) { showError(err, t('Password must be at least 8 characters.')); return; }
    if (pass.value !== pass2.value) { showError(err, t('Passwords do not match.')); return; }
    withBusy(btn, async () => {
      try {
        const data = await signUp(email.value.trim(), pass.value, name.value.trim() || undefined);
        if (data.session) { navigate('/', { replace: true }); return; }
        mount(root, layout(t('Check your email'), t('We sent a verification link to {email}. Open it to activate your account, then sign in.', { email: email.value.trim() }),
          h('a', { class: 'btn btn-primary btn-block', href: '/login' }, t('Go to sign in'))));
      } catch (ex) { showError(err, ex.message); }
    });
  } },
  field(t('Display name'), name), field(t('Email'), email, { required: true }),
  field(t('Password'), pass, { required: true, hint: t('At least 8 characters.') }), field(t('Confirm password'), pass2, { required: true }),
  err, btn, h('p', { class: 'small center' }, t('Already have an account?'), ' ', h('a', { href: '/login' }, t('Sign in'))));
  mount(root, layout(t('Create your account'), t('Start with free monthly credits. No payment needed.'), form));
}

function forgot(root) {
  const email = textInput({ type: 'email', name: 'email', autocomplete: 'email', required: true, maxlength: 254 });
  const err = errorBox();
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('Send reset link'));
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    showError(err, '');
    if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { showError(err, t('Enter a valid email address.')); return; }
    withBusy(btn, async () => {
      try {
        await sendPasswordReset(email.value.trim());
        mount(root, layout(t('Check your email'), t('If an account exists for that address, a password reset link is on its way.'),
          h('a', { class: 'btn btn-block', href: '/login' }, t('Back to sign in'))));
      } catch (ex) { showError(err, ex.message); }
    });
  } }, field(t('Email'), email, { required: true }), err, btn, h('p', { class: 'small center' }, h('a', { href: '/login' }, t('Back to sign in'))));
  mount(root, layout(t('Reset your password'), t('We will email you a link to choose a new one.'), form));
}

function reset(root) {
  if (!getSession()) {
    mount(root, layout(t('Link expired'), t('This password reset link is invalid or has expired.'), h('a', { class: 'btn btn-primary btn-block', href: '/forgot-password' }, t('Request a new link'))));
    return;
  }
  const pass = textInput({ type: 'password', autocomplete: 'new-password', required: true, maxlength: 200 });
  const pass2 = textInput({ type: 'password', autocomplete: 'new-password', required: true, maxlength: 200 });
  const err = errorBox();
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('Update password'));
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    showError(err, '');
    if (pass.value.length < 8) { showError(err, t('Password must be at least 8 characters.')); return; }
    if (pass.value !== pass2.value) { showError(err, t('Passwords do not match.')); return; }
    withBusy(btn, async () => {
      try {
        await updatePassword(pass.value);
        clearRecovery();
        navigate('/', { replace: true });
      } catch (ex) { showError(err, ex.message); }
    });
  } }, field(t('New password'), pass, { required: true, hint: t('At least 8 characters.') }), field(t('Confirm new password'), pass2, { required: true }), err, btn);
  mount(root, layout(t('Choose a new password'), null, form));
}

export function mountPage(root, ctx) {
  switch (ctx.path) {
    case '/register': return register(root, ctx);
    case '/forgot-password': return forgot(root, ctx);
    case '/reset-password': return reset(root, ctx);
    default: return login(root, ctx);
  }
}
export { mountPage as mount };
export const _icon = icon;
