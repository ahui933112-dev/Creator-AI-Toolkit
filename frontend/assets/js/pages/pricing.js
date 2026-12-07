import { h, icon, mount as put } from '../dom.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { badge, errorState, pageHead, skeletonCards } from '../ui.js';
import { fmtPrice, fmtDay, fmtNum } from '../format.js';

export async function mount(root) {
  const body = h('div', { class: 'stack-lg' });
  put(root, pageHead('Pricing', 'Plans and monthly credits.'), body);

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
    const contactBits = [c.email && `Email: ${c.email}`, c.line_id && `LINE: ${c.line_id}`, c.whatsapp && `WhatsApp: ${c.whatsapp}`].filter(Boolean);
    put(body,
      h('div', { class: 'notice is-warn' }, icon('info', 18),
        h('div', null, h('strong', null, 'Admin-managed subscription. '),
          h('span', null, sub.payment_notice || 'Subscriptions are managed manually by the administrator. No online payment is processed on this site.'),
          h('div', { class: 'muted small' }, [c.text, ...contactBits].filter(Boolean).join(' · ')))),
      h('div', { class: 'grid-3' }, plans.map((p) => {
        const mine = p.id === current;
        return h('article', { class: ['card', 'card-pad', 'plan', mine && 'is-current', p.id === 'creator' && 'is-featured'] },
          h('div', { class: 'row between' }, h('h2', null, p.name), mine ? badge('Your plan', 'green') : p.id === 'creator' ? badge('Popular', 'blue') : null),
          h('div', { class: 'plan-price' }, h('strong', null, fmtPrice(p.price_cents, p.currency)), p.price_cents ? h('span', { class: 'muted' }, ' / month') : null),
          h('p', { class: 'muted' }, p.description),
          h('div', { class: 'plan-credits' }, icon('zap', 16), `${fmtNum(p.monthly_credits)} credits / month`),
          h('ul', { class: 'check-list' }, (p.features || []).map((f) => h('li', null, icon('check', 16), f))),
          mine
            ? h('p', { class: 'muted small' }, sub.current_period_end ? `Current period ends ${fmtDay(sub.current_period_end)}` : 'Active')
            : h('p', { class: 'muted small' }, p.price_cents ? 'Contact the administrator to switch to this plan.' : 'Included for everyone.'));
      })));
  }
  await load();
}
