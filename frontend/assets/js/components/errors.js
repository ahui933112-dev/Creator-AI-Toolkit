import { h, icon } from '../dom.js';
import { toastErr } from '../ui.js';
import { t } from '../i18n/index.js';

export function describeError(err) {
  const d = err?.details || {};
  // Server messages are English; t() translates the ones we know and leaves the rest untouched.
  const srv = (m) => (m ? t(m) : m);
  switch (err?.code) {
    case 'INSUFFICIENT_CREDITS':
      return { title: t('Not enough credits'), message: t('This needs {required} credits but your balance is {balance}.', { required: d.required ?? '?', balance: d.balance ?? 0 }), cta: 'pricing' };
    case 'PLAN_FEATURE_LOCKED':
      return { title: t('Feature locked'), message: `${srv(err.message)}${d.required_plan ? ` (${t('requires the {plan} plan', { plan: d.required_plan })})` : ''}`, cta: 'pricing' };
    case 'PLAN_LIMIT':
      return { title: t('Plan limit reached'), message: srv(err.message), cta: 'pricing' };
    case 'AI_UNAVAILABLE':
      return { title: t('AI provider unavailable'), message: t('The AI provider is unavailable or not configured, so nothing was generated. Any credits that were reserved have been refunded. Please try again later.') };
    case 'AI_TIMEOUT':
      return { title: t('The AI took too long'), message: t('The AI provider did not answer in time. Your credits were refunded — please try again.') };
    case 'AI_BAD_RESPONSE':
      return { title: t('Unusable AI response'), message: t('The AI returned an answer we could not use. Your credits were refunded — please try again.') };
    case 'RATE_LIMITED':
      return { title: t('Slow down a little'), message: t('Too many requests in a short time. Wait a few seconds and try again.') };
    case 'MAINTENANCE':
      return { title: t('Maintenance'), message: err.message ? srv(err.message) : t('The service is temporarily in maintenance mode.') };
    case 'SUSPENDED':
      return { title: t('Account suspended'), message: t('Your account is suspended. Please contact the administrator.') };
    case 'DUPLICATE_REQUEST':
      return { title: t('Already running'), message: t('This request is still being processed. Please wait for it to finish.') };
    case 'TIMEOUT':
    case 'NETWORK_ERROR':
      return { title: t('Connection problem'), message: `${srv(err.message)} ${t('If you were generating, check History before retrying so you are not charged twice.')}` };
    default:
      return { title: t('Something went wrong'), message: err?.message ? srv(err.message) : t('Unexpected error.') };
  }
}

export function reportError(err) {
  toastErr(describeError(err).message);
}

export function aiErrorState(err, { onRetry } = {}) {
  const d = describeError(err);
  return h('div', { class: 'error-state', role: 'alert' },
    h('div', { class: 'empty-icon is-danger' }, icon('alert', 26)),
    h('h3', null, d.title),
    h('p', { class: 'muted' }, d.message),
    h('div', { class: 'row center' },
      d.cta === 'pricing' ? h('a', { class: 'btn btn-primary', href: '/pricing' }, t('View plans')) : null,
      onRetry && d.cta !== 'pricing' ? h('button', { class: 'btn', type: 'button', onClick: onRetry }, icon('refresh', 16), t('Try again')) : null));
}
