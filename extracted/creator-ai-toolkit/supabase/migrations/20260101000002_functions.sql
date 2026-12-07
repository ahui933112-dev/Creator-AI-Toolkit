-- ============================================================
-- Functions & triggers.
-- All credit mutations go through these SECURITY DEFINER functions:
--   * row lock on the wallet (serialises concurrent calls)
--   * idempotency keys (no duplicate deduction)
--   * balance can never go negative
-- They are executable ONLY by service_role (see 0003_rls_and_grants.sql).
-- ============================================================

-- ---------- admin check (used by RLS) ----------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and not p.is_suspended
  );
$$;

-- ---------- projects.search_text ----------
create or replace function public.projects_set_search_text()
returns trigger
language plpgsql
as $$
begin
  new.search_text := lower(coalesce(new.title, '') || ' ' || coalesce(new.content_json::text, ''));
  return new;
end;
$$;
create trigger projects_search_text before insert or update of title, content_json on public.projects
  for each row execute function public.projects_set_search_text();

-- ---------- grant_credits: positive grants and signed admin adjustments ----------
create or replace function public.grant_credits(
  p_user        uuid,
  p_amount      integer,
  p_type        text,
  p_reason      text,
  p_idem        text default null,
  p_created_by  uuid default null,
  p_reference   uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
  v_new     integer;
  v_existing public.credit_transactions;
begin
  if p_amount is null or p_amount = 0 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if p_type not in ('signup_bonus', 'monthly_grant', 'grant', 'adjustment') then
    raise exception 'INVALID_TYPE';
  end if;

  select balance into v_balance from public.credit_wallets where user_id = p_user for update;
  if not found then
    raise exception 'WALLET_NOT_FOUND';
  end if;

  if p_idem is not null then
    select * into v_existing from public.credit_transactions where idempotency_key = p_idem;
    if found then
      return jsonb_build_object('duplicate', true, 'transaction_id', v_existing.id, 'balance', v_balance);
    end if;
  end if;

  v_new := v_balance + p_amount;
  if v_new < 0 then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  update public.credit_wallets
     set balance = v_new,
         lifetime_granted = lifetime_granted + greatest(p_amount, 0)
   where user_id = p_user;

  insert into public.credit_transactions (user_id, amount, type, balance_after, reason, reference_id, idempotency_key, created_by)
  values (p_user, p_amount, p_type, v_new, coalesce(p_reason, ''), p_reference, p_idem, p_created_by);

  return jsonb_build_object('duplicate', false, 'balance', v_new);
end;
$$;

-- ---------- spend_credits: atomic, idempotent deduction ----------
create or replace function public.spend_credits(
  p_user       uuid,
  p_amount     integer,
  p_reason     text,
  p_idem       text,
  p_reference  uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
  v_new     integer;
  v_existing public.credit_transactions;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if p_idem is null then
    raise exception 'IDEMPOTENCY_KEY_REQUIRED';
  end if;

  select balance into v_balance from public.credit_wallets where user_id = p_user for update;
  if not found then
    raise exception 'WALLET_NOT_FOUND';
  end if;

  select * into v_existing from public.credit_transactions where idempotency_key = p_idem;
  if found then
    return jsonb_build_object('duplicate', true, 'transaction_id', v_existing.id, 'balance', v_balance);
  end if;

  if v_balance < p_amount then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  v_new := v_balance - p_amount;
  update public.credit_wallets
     set balance = v_new, lifetime_spent = lifetime_spent + p_amount
   where user_id = p_user;

  insert into public.credit_transactions (user_id, amount, type, balance_after, reason, reference_id, idempotency_key)
  values (p_user, -p_amount, 'spend', v_new, coalesce(p_reason, ''), p_reference, p_idem);

  return jsonb_build_object('duplicate', false, 'balance', v_new);
end;
$$;

-- ---------- refund_credits: full or partial refund of one spend (at most once per usage log) ----------
create or replace function public.refund_credits(
  p_user    uuid,
  p_usage   uuid,
  p_amount  integer default null,   -- null = refund everything that was spent
  p_reason  text default 'Refund'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
  v_spent   integer;
  v_refund  integer;
  v_new     integer;
  v_key     text := 'refund:' || p_usage::text;
begin
  select balance into v_balance from public.credit_wallets where user_id = p_user for update;
  if not found then
    raise exception 'WALLET_NOT_FOUND';
  end if;

  if exists (select 1 from public.credit_transactions where idempotency_key = v_key) then
    return jsonb_build_object('duplicate', true, 'refunded', 0, 'balance', v_balance);
  end if;

  select -amount into v_spent
    from public.credit_transactions
   where user_id = p_user and reference_id = p_usage and type = 'spend'
   limit 1;
  if v_spent is null then
    return jsonb_build_object('duplicate', false, 'refunded', 0, 'balance', v_balance);
  end if;

  v_refund := least(coalesce(p_amount, v_spent), v_spent);
  if v_refund <= 0 then
    return jsonb_build_object('duplicate', false, 'refunded', 0, 'balance', v_balance);
  end if;

  v_new := v_balance + v_refund;
  update public.credit_wallets
     set balance = v_new, lifetime_spent = greatest(lifetime_spent - v_refund, 0)
   where user_id = p_user;

  insert into public.credit_transactions (user_id, amount, type, balance_after, reason, reference_id, idempotency_key)
  values (p_user, v_refund, 'refund', v_new, coalesce(p_reason, 'Refund'), p_usage, v_key);

  return jsonb_build_object('duplicate', false, 'refunded', v_refund, 'balance', v_new);
end;
$$;

-- ---------- ensure_subscription / renew (admin-managed mode) ----------
-- * Free plan renews every 30 days: wallet is topped up to the monthly allowance (unused credits do not stack).
-- * Paid plans managed by an admin EXPIRE at period end (admin must extend them after confirming payment);
--   the user falls back to the free plan.
-- Returns the active subscription row as jsonb.
create or replace function public.renew_subscription_if_due(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub      public.subscriptions;
  v_plan     public.plans;
  v_balance  integer;
  v_topup    integer;
  v_start    timestamptz;
begin
  -- serialise per user using the wallet row lock
  select balance into v_balance from public.credit_wallets where user_id = p_user for update;
  if not found then
    raise exception 'WALLET_NOT_FOUND';
  end if;

  select * into v_sub from public.subscriptions where user_id = p_user and status = 'active';

  if found and v_sub.current_period_end > now() then
    return to_jsonb(v_sub);
  end if;

  if found and v_sub.plan_id <> 'free' and v_sub.provider = 'admin_managed' then
    update public.subscriptions set status = 'expired' where id = v_sub.id;
    v_sub := null;
  end if;

  if v_sub.id is null then
    insert into public.subscriptions (user_id, plan_id, status, provider, current_period_start, current_period_end)
    values (p_user, 'free', 'active', 'admin_managed', now(), now() + interval '30 days')
    returning * into v_sub;
    v_start := v_sub.current_period_start;
  else
    -- free (or externally managed) plan: roll the period forward
    update public.subscriptions
       set current_period_start = now(), current_period_end = now() + interval '30 days'
     where id = v_sub.id
    returning * into v_sub;
    v_start := v_sub.current_period_start;
  end if;

  select * into v_plan from public.plans where id = v_sub.plan_id;
  v_topup := greatest(coalesce(v_plan.monthly_credits, 0) - v_balance, 0);
  if v_topup > 0 then
    perform public.grant_credits(
      p_user, v_topup, 'monthly_grant', 'Monthly allowance (' || v_plan.name || ')',
      'period:' || v_sub.id::text || ':' || to_char(v_start at time zone 'utc', 'YYYYMMDDHH24MISS'),
      null, null
    );
  end if;

  return to_jsonb(v_sub);
end;
$$;

-- ---------- admin: assign plan (expires the current active subscription, creates a new one) ----------
create or replace function public.admin_assign_plan(
  p_user         uuid,
  p_plan         text,
  p_period_days  integer default 30,
  p_grant        boolean default true,
  p_admin        uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan     public.plans;
  v_sub      public.subscriptions;
  v_balance  integer;
  v_topup    integer;
begin
  select * into v_plan from public.plans where id = p_plan;
  if not found then
    raise exception 'PLAN_NOT_FOUND';
  end if;
  if p_period_days is null or p_period_days < 1 or p_period_days > 3650 then
    raise exception 'INVALID_PERIOD';
  end if;

  select balance into v_balance from public.credit_wallets where user_id = p_user for update;
  if not found then
    raise exception 'WALLET_NOT_FOUND';
  end if;

  update public.subscriptions set status = 'canceled' where user_id = p_user and status = 'active';

  insert into public.subscriptions (user_id, plan_id, status, provider, current_period_start, current_period_end)
  values (p_user, p_plan, 'active', 'admin_managed', now(), now() + make_interval(days => p_period_days))
  returning * into v_sub;

  if p_grant then
    v_topup := greatest(v_plan.monthly_credits - v_balance, 0);
    if v_topup > 0 then
      perform public.grant_credits(
        p_user, v_topup, 'monthly_grant', 'Plan assigned: ' || v_plan.name,
        'assign:' || v_sub.id::text, p_admin, null
      );
    end if;
  end if;

  return to_jsonb(v_sub);
end;
$$;

-- ---------- new user bootstrap ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name    text;
  v_credits integer;
  v_sub_id  uuid;
begin
  v_name := coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1));

  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), left(v_name, 80));

  insert into public.credit_wallets (user_id, balance) values (new.id, 0);

  insert into public.subscriptions (user_id, plan_id, status, provider)
  values (new.id, 'free', 'active', 'admin_managed')
  returning id into v_sub_id;

  select monthly_credits into v_credits from public.plans where id = 'free';
  if coalesce(v_credits, 0) > 0 then
    perform public.grant_credits(new.id, v_credits, 'signup_bonus', 'Welcome credits', 'signup:' || new.id::text, null, null);
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- keep profiles.email in sync when the auth email changes
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();
