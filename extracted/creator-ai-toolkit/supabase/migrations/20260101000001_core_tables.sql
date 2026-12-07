-- ============================================================
-- Creator AI Toolkit - core tables
-- Run order: 0001 (tables) -> 0002 (functions/triggers) -> 0003 (RLS/grants) -> seed.sql
-- ============================================================

create extension if not exists pg_trgm with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- plans ----------
create table public.plans (
  id            text primary key check (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  name          text not null check (char_length(name) between 1 and 60),
  description   text not null default '',
  price_cents   integer not null default 0 check (price_cents >= 0),
  currency      text not null default 'USD' check (char_length(currency) = 3),
  monthly_credits integer not null default 0 check (monthly_credits >= 0),
  features      jsonb not null default '[]'::jsonb,
  limits        jsonb not null default '{}'::jsonb,
  is_active     boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger plans_updated_at before update on public.plans
  for each row execute function public.set_updated_at();

-- ---------- profiles ----------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null,
  display_name  text not null default '' check (char_length(display_name) <= 80),
  role          text not null default 'user' check (role in ('user', 'admin')),
  is_suspended  boolean not null default false,
  preferences   jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role) where role = 'admin';
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------- genres / subgenres / story presets (admin managed, no code changes needed) ----------
create table public.genres (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 80),
  category      text not null check (char_length(category) between 1 and 60),
  description   text not null default '' check (char_length(description) <= 500),
  is_active     boolean not null default true,
  is_basic      boolean not null default false,   -- available on the FREE plan
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (category, name)
);
create index genres_active_idx on public.genres (is_active, category, sort_order);
create trigger genres_updated_at before update on public.genres
  for each row execute function public.set_updated_at();

create table public.subgenres (
  id            uuid primary key default gen_random_uuid(),
  genre_id      uuid not null references public.genres (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 80),
  description   text not null default '' check (char_length(description) <= 500),
  is_active     boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (genre_id, name)
);
create index subgenres_genre_idx on public.subgenres (genre_id, is_active, sort_order);
create trigger subgenres_updated_at before update on public.subgenres
  for each row execute function public.set_updated_at();

create table public.story_presets (
  id            uuid primary key default gen_random_uuid(),
  key           text not null unique check (key ~ '^[a-z][a-z0-9_]{1,47}$'),
  name          text not null check (char_length(name) between 1 and 80),
  description   text not null default '' check (char_length(description) <= 500),
  instructions  text not null check (char_length(instructions) between 1 and 3000), -- prompt fragment, never sent to clients
  is_active     boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger story_presets_updated_at before update on public.story_presets
  for each row execute function public.set_updated_at();

-- ---------- projects (library) ----------
create table public.projects (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  project_type  text not null check (project_type in ('title', 'hook', 'story_idea', 'series')),
  title         text not null check (char_length(title) between 1 and 300),
  genre_id      uuid references public.genres (id) on delete set null,
  content_json  jsonb not null default '{}'::jsonb check (jsonb_typeof(content_json) = 'object'),
  search_text   text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id)
);
create index projects_user_created_idx on public.projects (user_id, created_at desc);
create index projects_user_type_idx on public.projects (user_id, project_type);
create index projects_user_genre_idx on public.projects (user_id, genre_id);
create index projects_search_trgm_idx on public.projects using gin (search_text extensions.gin_trgm_ops);
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------- favorites (a favorite always belongs to the same user as the project) ----------
create table public.favorites (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  project_id    uuid not null,
  created_at    timestamptz not null default now(),
  unique (user_id, project_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);
create index favorites_user_idx on public.favorites (user_id, created_at desc);

-- ---------- credits ----------
create table public.credit_wallets (
  user_id           uuid primary key references public.profiles (id) on delete cascade,
  balance           integer not null default 0 check (balance >= 0),   -- never negative
  lifetime_granted  bigint not null default 0 check (lifetime_granted >= 0),
  lifetime_spent    bigint not null default 0 check (lifetime_spent >= 0),
  updated_at        timestamptz not null default now()
);
create trigger credit_wallets_updated_at before update on public.credit_wallets
  for each row execute function public.set_updated_at();

create table public.credit_transactions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  amount           integer not null check (amount <> 0),               -- signed
  type             text not null check (type in ('signup_bonus', 'monthly_grant', 'grant', 'adjustment', 'spend', 'refund')),
  balance_after    integer not null check (balance_after >= 0),
  reason           text not null default '',
  reference_id     uuid,                                                -- usage_logs.id for spend/refund
  idempotency_key  text unique,                                         -- prevents duplicate deduction/grant
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index credit_tx_user_idx on public.credit_transactions (user_id, created_at desc);
create index credit_tx_reference_idx on public.credit_transactions (reference_id) where reference_id is not null;

-- ---------- subscriptions ----------
create table public.subscriptions (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles (id) on delete cascade,
  plan_id               text not null references public.plans (id),
  status                text not null default 'active' check (status in ('active', 'canceled', 'expired')),
  provider              text not null default 'admin_managed',   -- 'admin_managed' until a real payment provider is wired in
  external_id           text,
  current_period_start  timestamptz not null default now(),
  current_period_end    timestamptz not null default (now() + interval '30 days'),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create unique index subscriptions_one_active_idx on public.subscriptions (user_id) where status = 'active';
create index subscriptions_plan_idx on public.subscriptions (plan_id, status);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ---------- usage logs (generation history) ----------
create table public.usage_logs (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  request_id         text check (request_id is null or char_length(request_id) <= 100),
  generation_type    text not null check (generation_type in ('titles', 'hooks', 'story_idea', 'series')),
  status             text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  credits_cost       integer not null default 0 check (credits_cost >= 0),
  credits_refunded   integer not null default 0 check (credits_refunded >= 0),
  item_count         integer not null default 0,
  input_json         jsonb not null default '{}'::jsonb,
  output_json        jsonb,
  provider           text,
  model              text,
  prompt_tokens      integer,
  completion_tokens  integer,
  latency_ms         integer,
  error_code         text,
  error_message      text,
  created_at         timestamptz not null default now(),
  completed_at       timestamptz
);
create unique index usage_logs_request_idx on public.usage_logs (user_id, request_id) where request_id is not null;
create index usage_logs_user_idx on public.usage_logs (user_id, created_at desc);
create index usage_logs_created_idx on public.usage_logs (created_at desc);
create index usage_logs_type_status_idx on public.usage_logs (generation_type, status);

-- ---------- admin audit ----------
create table public.admin_audit_logs (
  id            uuid primary key default gen_random_uuid(),
  admin_id      uuid references public.profiles (id) on delete set null,
  action        text not null,
  entity_type   text not null,
  entity_id     text,
  details       jsonb not null default '{}'::jsonb,
  ip            text,
  created_at    timestamptz not null default now()
);
create index audit_created_idx on public.admin_audit_logs (created_at desc);
create index audit_action_idx on public.admin_audit_logs (action);

-- ---------- system settings (admin editable key/value) ----------
create table public.system_settings (
  key           text primary key check (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  value         jsonb not null,
  updated_by    uuid references public.profiles (id) on delete set null,
  updated_at    timestamptz not null default now()
);
