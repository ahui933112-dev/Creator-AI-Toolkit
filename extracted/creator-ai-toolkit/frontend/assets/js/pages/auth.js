import { h, mount, icon } from '../dom.js';
import { APP_NAME, APP_SUB } from '../config.js';
import { clearRecovery, getSession, sendPasswordReset, signIn, signUp, updatePassword } from '../auth.js';
import { navigate } from '../router.js';
import { field, textInput } from '../components/forms.js';
import { withBusy } from '../ui.js';

function layout(title, subtitle, ...children) {
  return h('div', { class: 'auth-wrap' },
    h('div', { class: 'auth-card card card-pad' },
      h('div', { class: 'auth-brand' },
        h('img', { src: '/assets/images/logo.svg', alt: '', width: '48', height: '48' }),
        h('div', null, h('strong', null, APP_NAME), h('span', { class: 'muted small' }, APP_SUB))),
      h('h1', null, title),
      subtitle ? h('p', { class: 'muted' }, subtitle) : null,
      ...children),
    h('p', { class: 'muted small auth-note' }, 'This site generates ideas, titles and hooks only. It does not create or process videos.'));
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
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Sign in');
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    showError(err, '');
    if (!email.value.trim() || !pass.value) { showError(err, 'Enter your email and password.'); return; }
    withBusy(btn, async () => {
      try {
        await signIn(email.value.trim(), pass.value);
        navigate(safeNext(ctx.query.next), { replace: true });
      } catch (ex) { showError(err, ex.message); }
    });
  } },
  field('Email', email, { required: true }), field('Password', pass, { required: true }), err, btn,
  h('div', { class: 'row between small' }, h('a', { href: '/forgot-password' }, 'Forgot password?'), h('a', { href: '/register' }, 'Create an account')));
  mount(root, layout('Welcome back', 'Sign in to generate titles, hooks and story ideas.', form));
}

function register(root) {
  const name = textInput({ name: 'name', autocomplete: 'name', maxlength: 80 });
  const email = textInput({ type: 'email', name: 'email', autocomplete: 'email', required: true, maxlength: 254 });
  const pass = textInput({ type: 'password', name: 'password', autocomplete: 'new-password', required: true, maxlength: 200 });
  const pass2 = textInput({ type: 'password', name: 'confirm', autocomplete: 'new-password', required: true, maxlength: 200 });
  const err = errorBox();
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Create account');
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    showError(err, '');
    if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { showError(err, 'Enter a valid email address.'); return; }
    if (pass.value.length < 8) { showError(err, 'Password must be at least 8 characters.'); return; }
    if (pass.value !== pass2.value) { showError(err, 'Passwords do not match.'); return; }
    withBusy(btn, async () => {
      try {
        const data = await signUp(email.value.trim(), pass.value, name.value.trim() || undefined);
        if (data.session) { navigate('/', { replace: true }); return; }
        mount(root, layout('Check your email', `We sent a verification link to ${email.value.trim()}. Open it to activate your account, then sign in.`,
          h('a', { class: 'btn btn-primary btn-block', href: '/login' }, 'Go to sign in')));
      } catch (ex) { showError(err, ex.message); }
    });
  } },
  field('Display name', name), field('Email', email, { required: true }),
  field('Password', pass, { required: true, hint: 'At least 8 characters.' }), field('Confirm password', pass2, { required: true }),
  err, btn, h('p', { class: 'small center' }, 'Already have an account? ', h('a', { href: '/login' }, 'Sign in')));
  mount(root, layout('Create your account', 'Start with free monthly credits. No payment needed.', form));
}

function forgot(root) {
  const email = textInput({ type: 'email', name: 'email', autocomplete: 'email', required: true, maxlength: 254 });
  const err = errorBox();
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Send reset link');
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    showError(err, '');
    if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { showError(err, 'Enter a valid email address.'); return; }
    withBusy(btn, async () => {
      try {
        await sendPasswordReset(email.value.trim());
        mount(root, layout('Check your email', 'If an account exists for that address, a password reset link is on its way.',
          h('a', { class: 'btn btn-block', href: '/login' }, 'Back to sign in')));
      } catch (ex) { showError(err, ex.message); }
    });
  } }, field('Email', email, { required: true }), err, btn, h('p', { class: 'small center' }, h('a', { href: '/login' }, 'Back to sign in')));
  mount(root, layout('Reset your password', 'We will email you a link to choose a new one.', form));
}

function reset(root) {
  if (!getSession()) {
    mount(root, layout('Link expired', 'This password reset link is invalid or has expired.', h('a', { class: 'btn btn-primary btn-block', href: '/forgot-password' }, 'Request a new link')));
    return;
  }
  const pass = textInput({ type: 'password', autocomplete: 'new-password', required: true, maxlength: 200 });
  const pass2 = textInput({ type: 'password', autocomplete: 'new-password', required: true, maxlength: 200 });
  const err = errorBox();
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Update password');
  const form = h('form', { class: 'stack', novalidate: true, onSubmit: (e) => {
    e.preventDefault();
    showError(err, '');
    if (pass.value.length < 8) { showError(err, 'Password must be at least 8 characters.'); return; }
    if (pass.value !== pass2.value) { showError(err, 'Passwords do not match.'); return; }
    withBusy(btn, async () => {
      try {
        await updatePassword(pass.value);
        clearRecovery();
        navigate('/', { replace: true });
      } catch (ex) { showError(err, ex.message); }
    });
  } }, field('New password', pass, { required: true, hint: 'At least 8 characters.' }), field('Confirm new password', pass2, { required: true }), err, btn);
  mount(root, layout('Choose a new password', null, form));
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
