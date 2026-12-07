-- ============================================================
-- Row Level Security + grants
--
-- Model:
--   * The browser may only READ its own rows (and active catalog rows) with the anon key + user JWT.
--   * ALL writes go through the Express backend using the service_role key (plan limits, credits, audit logging).
--   * Owner-scoped write policies are still defined on user data as defence in depth: if write privileges are ever
--     re-granted to `authenticated`, a user still can never touch another user's rows.
--   * Credit functions are executable by service_role only.
-- ============================================================

alter table public.profiles            enable row level security;
alter table public.plans               enable row level security;
alter table public.genres              enable row level security;
alter table public.subgenres           enable row level security;
alter table public.story_presets       enable row level security;
alter table public.projects            enable row level security;
alter table public.favorites           enable row level security;
alter table public.credit_wallets      enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.subscriptions       enable row level security;
alter table public.usage_logs          enable row level security;
alter table public.admin_audit_logs    enable row level security;
alter table public.system_settings     enable row level security;

-- Start from zero privileges for client roles, then grant exactly what is needed.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

-- ---------- catalog (read-only) ----------
create policy plans_read_active on public.plans
  for select to anon, authenticated using (is_active);
create policy genres_read_active on public.genres
  for select to anon, authenticated using (is_active);
create policy subgenres_read_active on public.subgenres
  for select to anon, authenticated using (is_active);
create policy story_presets_read_active on public.story_presets
  for select to authenticated using (is_active);

grant select on public.plans, public.genres, public.subgenres to anon, authenticated;
-- `instructions` is the hidden prompt fragment: not selectable by clients.
grant select (id, key, name, description, is_active, sort_order) on public.story_presets to authenticated;

-- ---------- user-owned data ----------
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());

create policy projects_select_own on public.projects
  for select to authenticated using (user_id = auth.uid());
create policy projects_insert_own on public.projects
  for insert to authenticated with check (user_id = auth.uid());
create policy projects_update_own on public.projects
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy projects_delete_own on public.projects
  for delete to authenticated using (user_id = auth.uid());

create policy favorites_select_own on public.favorites
  for select to authenticated using (user_id = auth.uid());
create policy favorites_insert_own on public.favorites
  for insert to authenticated with check (user_id = auth.uid());
create policy favorites_delete_own on public.favorites
  for delete to authenticated using (user_id = auth.uid());

create policy wallets_select_own on public.credit_wallets
  for select to authenticated using (user_id = auth.uid());
create policy credit_tx_select_own on public.credit_transactions
  for select to authenticated using (user_id = auth.uid());
create policy subscriptions_select_own on public.subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy usage_logs_select_own on public.usage_logs
  for select to authenticated using (user_id = auth.uid());

-- ---------- admin-only ----------
create policy audit_select_admin on public.admin_audit_logs
  for select to authenticated using (public.is_admin());
create policy settings_select_admin on public.system_settings
  for select to authenticated using (public.is_admin());

-- Client privileges: read only (writes are performed by the backend with service_role).
grant select on public.profiles, public.projects, public.favorites,
                public.credit_wallets, public.credit_transactions,
                public.subscriptions, public.usage_logs,
                public.admin_audit_logs, public.system_settings
  to authenticated;

-- service_role bypasses RLS but still needs table privileges in some setups.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ---------- functions ----------
grant execute on function public.is_admin() to authenticated;

revoke all on function public.grant_credits(uuid, integer, text, text, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.spend_credits(uuid, integer, text, text, uuid)             from public, anon, authenticated;
revoke all on function public.refund_credits(uuid, uuid, integer, text)                   from public, anon, authenticated;
revoke all on function public.renew_subscription_if_due(uuid)                             from public, anon, authenticated;
revoke all on function public.admin_assign_plan(uuid, text, integer, boolean, uuid)       from public, anon, authenticated;

grant execute on function public.grant_credits(uuid, integer, text, text, text, uuid, uuid) to service_role;
grant execute on function public.spend_credits(uuid, integer, text, text, uuid)             to service_role;
grant execute on function public.refund_credits(uuid, uuid, integer, text)                   to service_role;
grant execute on function public.renew_subscription_if_due(uuid)                             to service_role;
grant execute on function public.admin_assign_plan(uuid, text, integer, boolean, uuid)       to service_role;
