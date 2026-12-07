import { h, icon } from '../dom.js';
import { toastErr } from '../ui.js';

export function describeError(err) {
  const d = err?.details || {};
  switch (err?.code) {
    case 'INSUFFICIENT_CREDITS':
      return { title: 'Not enough credits', message: `This needs ${d.required ?? 'more'} credits but your balance is ${d.balance ?? 0}.`, cta: 'pricing' };
    case 'PLAN_FEATURE_LOCKED':
      return { title: 'Feature locked', message: `${err.message}${d.required_plan ? ` (requires the ${d.required_plan} plan)` : ''}`, cta: 'pricing' };
    case 'PLAN_LIMIT':
      return { title: 'Plan limit reached', message: err.message, cta: 'pricing' };
    case 'AI_UNAVAILABLE':
      return { title: 'AI provider unavailable', message: 'The AI provider is unavailable or not configured, so nothing was generated. Any credits that were reserved have been refunded. Please try again later.' };
    case 'AI_TIMEOUT':
      return { title: 'The AI took too long', message: 'The AI provider did not answer in time. Your credits were refunded — please try again.' };
    case 'AI_BAD_RESPONSE':
      return { title: 'Unusable AI response', message: 'The AI returned an answer we could not use. Your credits were refunded — please try again.' };
    case 'RATE_LIMITED':
      return { title: 'Slow down a little', message: 'Too many requests in a short time. Wait a few seconds and try again.' };
    case 'MAINTENANCE':
      return { title: 'Maintenance', message: err.message || 'The service is temporarily in maintenance mode.' };
    case 'SUSPENDED':
      return { title: 'Account suspended', message: 'Your account is suspended. Please contact the administrator.' };
    case 'DUPLICATE_REQUEST':
      return { title: 'Already running', message: 'This request is still being processed. Please wait for it to finish.' };
    case 'TIMEOUT':
    case 'NETWORK_ERROR':
      return { title: 'Connection problem', message: `${err.message} If you were generating, check History before retrying so you are not charged twice.` };
    default:
      return { title: 'Something went wrong', message: err?.message || 'Unexpected error.' };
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
      d.cta === 'pricing' ? h('a', { class: 'btn btn-primary', href: '/pricing' }, 'View plans') : null,
      onRetry && d.cta !== 'pricing' ? h('button', { class: 'btn', type: 'button', onClick: onRetry }, icon('refresh', 16), 'Try again') : null));
}
