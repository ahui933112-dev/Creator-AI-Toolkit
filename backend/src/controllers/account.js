import { send } from '../utils/http.js';
import { must } from '../utils/db.js';
import { publicPlan } from '../services/entitlements.js';
import { calculateCost } from '../services/credits.js';

export function accountController({ services, db }) {
  const { entitlements, credits, settings, usage, dashboard } = services;

  async function buildMe(profile) {
    const { subscription, plan } = await entitlements.getPlanContext(profile.id);
    const wallet = await credits.wallet(profile.id);
    const pub = publicPlan(plan);
    return {
      id: profile.id, email: profile.email, display_name: profile.display_name, role: profile.role,
      is_suspended: profile.is_suspended, preferences: profile.preferences ?? {},
      plan: { id: pub.id, name: pub.name, monthly_credits: pub.monthly_credits, limits: pub.limits },
      subscription: {
        status: subscription.status, provider: subscription.provider,
        current_period_start: subscription.current_period_start, current_period_end: subscription.current_period_end,
      },
      wallet: { balance: wallet.balance },
    };
  }

  return {
    me: async (req, res) => send(res, await buildMe(req.profile)),

    async updateMe(req, res) {
      const body = req.valid.body;
      const patch = {};
      if (body.display_name !== undefined) patch.display_name = body.display_name;
      if (body.preferences) patch.preferences = { ...(req.profile.preferences ?? {}), ...Object.fromEntries(Object.entries(body.preferences).filter(([, v]) => v !== undefined)) };
      let profile = req.profile;
      if (Object.keys(patch).length) {
        profile = must(await db.from('profiles').update(patch).eq('id', req.user.id)
          .select('id,email,display_name,role,is_suspended,preferences,created_at').single());
      }
      send(res, await buildMe(profile));
    },

    async dashboard(req, res) {
      const [data, ctx] = await Promise.all([dashboard.get(req.user.id), entitlements.getPlanContext(req.user.id)]);
      send(res, { ...data, plan: { id: ctx.plan.id, name: ctx.plan.name } });
    },

    async credits(req, res) {
      const { subscription, plan } = await entitlements.getPlanContext(req.user.id);
      const [wallet, costs] = await Promise.all([credits.wallet(req.user.id), settings.get('credit_costs')]);
      send(res, {
        balance: wallet.balance, lifetime_granted: Number(wallet.lifetime_granted), lifetime_spent: Number(wallet.lifetime_spent),
        plan: { id: plan.id, name: plan.name, monthly_credits: plan.monthly_credits }, period_end: subscription.current_period_end, costs,
      });
    },

    async estimate(req, res) {
      const { type, count, episodes } = req.valid.query;
      const cost = calculateCost(type, { count, episodes }, await settings.get('credit_costs'));
      const { balance } = await credits.wallet(req.user.id);
      send(res, { cost, balance, affordable: balance >= cost });
    },

    async creditHistory(req, res) {
      const { rows, meta } = await credits.history(req.user.id, req.valid.query);
      send(res, rows, meta);
    },

    async subscription(req, res) {
      const { subscription, plan } = await entitlements.getPlanContext(req.user.id);
      const [payment, contact] = await Promise.all([settings.get('payment'), settings.get('contact_info')]);
      send(res, {
        plan: publicPlan(plan), status: subscription.status, provider: subscription.provider,
        current_period_start: subscription.current_period_start, current_period_end: subscription.current_period_end,
        payment_mode: payment.mode, payment_notice: payment.notice, contact,
      });
    },

    async history(req, res) {
      const { rows, meta } = await usage.list(req.user.id, req.valid.query);
      send(res, rows, meta);
    },

    async historyOne(req, res) {
      send(res, await usage.get(req.user.id, req.valid.params.id));
    },
  };
}
