import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { badge, errorState, pageHead, skeletonCards } from '../ui.js';
import { fmtPrice, fmtDay, fmtNum } from '../format.js';
import { t } from '../i18n/index.js';

// Build a wa.me link from any number format ("+856 20 1234 5678" -> 8562012345678).
function waLink(raw, text) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export async function mount(root) {
  const body = h('div', { class: 'stack-lg' });
  put(root, pageHead(t('Pricing'), t('Plans and monthly credits.')), body);

  const load = async () => {
    put(body, skeletonCards(3));
    try {
      const [plans, sub] = await Promise.all([api.get('/plans'), api.get('/subscription')]);
      draw(plans.data || [], sub.data || {});
    } catch (e) { put(body, errorState(e, { onRetry: load })); }
  };

  function draw(plans, sub) {
    const current = sub.plan?.id || state.me?.plan?.id || 'free';
    const c = sub.contact || {};
    const contactBits = [
      c.email && t('Email: {v}', { v: c.email }),
      c.line_id && t('LINE: {v}', { v: c.line_id }),
      c.whatsapp && t('WhatsApp: {v}', { v: c.whatsapp }),
    ].filter(Boolean);
    const generalWa = waLink(c.whatsapp, t('Hello, I have a question about Hook for video ai animation.'));

    put(body,
      h('div', { class: 'notice is-warn' }, icon('info', 18),
        h('div', null, h('strong', null, t('Admin-managed subscription. ')),
          h('span', null, t(sub.payment_notice || 'Subscriptions are managed manually by the administrator. No online payment is processed on this site.')),
          h('div', { class: 'muted small' }, [c.text && t(c.text), ...contactBits].filter(Boolean).join(' · ')),
          generalWa ? h('p', null, h('a', { class: 'wa-btn', href: generalWa, target: '_blank', rel: 'noopener noreferrer' }, icon('external', 16), t('Chat on WhatsApp'))) : null)),
      h('div', { class: 'grid-3' }, plans.map((p) => {
        const mine = p.id === current;
        const upgradeLink = !mine && p.price_cents ? waLink(c.whatsapp, t('Hello, I would like to upgrade to the {plan} plan on Hook for video ai animation.', { plan: t(p.name) })) : null;
        return h('article', { class: ['card', 'card-pad', 'plan', mine && 'is-current', p.id === 'creator' && 'is-featured'] },
          h('div', { class: 'row between' }, h('h2', null, t(p.name)), mine ? badge(t('Your plan'), 'green') : p.id === 'creator' ? badge(t('Popular'), 'blue') : null),
          h('div', { class: 'plan-price' }, h('strong', null, fmtPrice(p.price_cents, p.currency)), p.price_cents ? h('span', { class: 'muted' }, t(' / month')) : null),
          h('p', { class: 'muted' }, t(p.description)),
          h('div', { class: 'plan-credits' }, icon('zap', 16), t('{n} credits / month', { n: fmtNum(p.monthly_credits) })),
          h('ul', { class: 'check-list' }, (p.features || []).map((f) => h('li', null, icon('check', 16), t(f)))),
          mine
            ? h('p', { class: 'muted small' }, sub.current_period_end ? t('Current period ends {date}', { date: fmtDay(sub.current_period_end) }) : t('Active'))
            : upgradeLink
              ? h('a', { class: 'wa-btn', href: upgradeLink, target: '_blank', rel: 'noopener noreferrer' }, icon('external', 16), t('Upgrade via WhatsApp'))
              : h('p', { class: 'muted small' }, p.price_cents ? t('Contact the administrator to switch to this plan.') : t('Included for everyone.')));
      })));
  }
  await load();
}
