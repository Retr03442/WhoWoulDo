-- Fase 1: tabella profili utente per autenticazione Email + Password via Supabase Auth.
-- NOTA: script storico della Fase 1. Per lo schema completo (gruppi, RLS, trigger)
-- usare supabase/migrations/001_schema_and_rls.sql.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  total_questions_created integer not null default 0,
  total_reactions_received integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migrazione idempotente da installazioni precedenti (schema Google OAuth).
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists total_questions_created integer not null default 0;
alter table public.profiles add column if not exists total_reactions_received integer not null default 0;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'full_name'
  ) then
    execute 'update public.profiles set display_name = coalesce(display_name, full_name) where display_name is null';
  end if;

  -- google_uid non è più richiesto: se presente in vecchi schemi, rimuove il NOT NULL.
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'google_uid'
  ) then
    execute 'alter table public.profiles alter column google_uid drop not null';
  end if;
end $$;

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);
