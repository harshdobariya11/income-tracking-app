-- ============================================================================
-- ShiftLedger — Melbourne Casual Income Tracker Schema
-- Future-proofed for Expenses via unified `transactions` + `categories` tables
-- ============================================================================

-- Enable UUID helper (already enabled on Supabase, safe to run)
create extension if not exists pgcrypto;

-- Shared trigger function to maintain `updated_at`
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Employers
-- ----------------------------------------------------------------------------
create table if not exists public.employers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  default_hourly_rate numeric(10, 2) check (default_hourly_rate is null or default_hourly_rate >= 0),
  color text not null default '#10b981',
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_employers_user_id on public.employers(user_id);

drop trigger if exists trg_employers_updated_at on public.employers;
create trigger trg_employers_updated_at
  before update on public.employers
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Categories (for Phase 2 Expenses & optional Income categorization)
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  type text not null check (type in ('income', 'expense')),
  color text not null default '#64748b',
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_categories_user_id on public.categories(user_id);

-- ----------------------------------------------------------------------------
-- 3. Transactions (unified income + future expense entries)
-- ----------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null default 'income' check (type in ('income', 'expense')),
  transaction_date date not null,
  employer_id uuid references public.employers(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  amount numeric(10, 2) not null check (amount >= 0),
  hours_worked numeric(6, 2) check (hours_worked is null or hours_worked >= 0),
  shift_start time,
  shift_end time,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_transactions_user_date
  on public.transactions(user_id, transaction_date desc);

create index if not exists idx_transactions_user_type_date
  on public.transactions(user_id, type, transaction_date desc);

create index if not exists idx_transactions_employer
  on public.transactions(employer_id);

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. User Settings (timezone, reminder preferences, fortnight anchor)
-- ----------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  timezone text not null default 'Australia/Melbourne',
  reminder_enabled boolean not null default false,
  reminder_time time not null default '20:00:00',
  allow_future_dates boolean not null default false,
  fortnight_anchor_date date not null default '2026-06-29',
  last_reminded_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Web Push Subscriptions (per device/browser)
-- ----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user_id
  on public.push_subscriptions(user_id);

drop trigger if exists trg_push_subscriptions_updated_at on public.push_subscriptions;
create trigger trg_push_subscriptions_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Row-Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.employers enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.user_settings enable row level security;
alter table public.push_subscriptions enable row level security;

-- Employers policies
create policy "Users can view own employers"
  on public.employers for select
  using ((select auth.uid()) = user_id);

create policy "Users can insert own employers"
  on public.employers for insert
  with check ((select auth.uid()) = user_id);

create policy "Users can update own employers"
  on public.employers for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own employers"
  on public.employers for delete
  using ((select auth.uid()) = user_id);

-- Categories policies
create policy "Users can view own categories"
  on public.categories for select
  using ((select auth.uid()) = user_id);

create policy "Users can insert own categories"
  on public.categories for insert
  with check ((select auth.uid()) = user_id);

create policy "Users can update own categories"
  on public.categories for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own categories"
  on public.categories for delete
  using ((select auth.uid()) = user_id);

-- Transactions policies
create policy "Users can view own transactions"
  on public.transactions for select
  using ((select auth.uid()) = user_id);

create policy "Users can insert own transactions"
  on public.transactions for insert
  with check ((select auth.uid()) = user_id);

create policy "Users can update own transactions"
  on public.transactions for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own transactions"
  on public.transactions for delete
  using ((select auth.uid()) = user_id);

-- User settings policies
create policy "Users can view own settings"
  on public.user_settings for select
  using ((select auth.uid()) = user_id);

create policy "Users can insert own settings"
  on public.user_settings for insert
  with check ((select auth.uid()) = user_id);

create policy "Users can update own settings"
  on public.user_settings for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Push subscriptions policies
create policy "Users can view own push subscriptions"
  on public.push_subscriptions for select
  using ((select auth.uid()) = user_id);

create policy "Users can insert own push subscriptions"
  on public.push_subscriptions for insert
  with check ((select auth.uid()) = user_id);

create policy "Users can update own push subscriptions"
  on public.push_subscriptions for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own push subscriptions"
  on public.push_subscriptions for delete
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- Table privileges for authenticated users (required alongside RLS)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table
  public.employers,
  public.categories,
  public.transactions,
  public.user_settings,
  public.push_subscriptions
to authenticated;
