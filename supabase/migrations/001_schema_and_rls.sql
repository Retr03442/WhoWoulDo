-- ============================================================================
-- Spicy Ask — Fase 2: schema completo, indici, helper e Row Level Security
-- Incollare integralmente nel SQL Editor di Supabase ed eseguire.
-- Lo script è idempotente: può essere rieseguito senza perdere i dati.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PROFILI
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null default 'Utente',
  avatar_url text,
  total_questions_created integer not null default 0,
  total_reactions_received integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migrazione idempotente da installazioni della Fase 1 / Google OAuth.
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists total_questions_created integer not null default 0;
alter table public.profiles add column if not exists total_reactions_received integer not null default 0;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'full_name'
  ) then
    execute 'update public.profiles set display_name = coalesce(display_name, full_name) where display_name is null';
    execute 'alter table public.profiles alter column full_name drop not null';
  end if;

  -- google_uid non è più richiesto: se presente in vecchi schemi, rimuove il NOT NULL.
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'google_uid'
  ) then
    execute 'alter table public.profiles alter column google_uid drop not null';
  end if;
end $$;

-- Normalizza eventuali profili creati prima del vincolo NOT NULL.
update public.profiles
set display_name = coalesce(
  nullif(display_name, ''),
  nullif(split_part(coalesce(email, ''), '@', 1), ''),
  'Utente'
)
where display_name is null or display_name = '';

alter table public.profiles alter column display_name set default 'Utente';
alter table public.profiles alter column display_name set not null;

-- ----------------------------------------------------------------------------
-- 2. GRUPPI PRIVATI
-- ----------------------------------------------------------------------------
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  top_author_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. MEMBRI DEI GRUPPI
-- ----------------------------------------------------------------------------
create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 4. DOMANDE
-- ----------------------------------------------------------------------------
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  text text not null,
  is_spicy boolean not null default false,
  is_custom boolean not null default true,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. RISPOSTE
-- ----------------------------------------------------------------------------
create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  reactions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (question_id, group_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 6. COMMENTI ALLE RISPOSTE (thread)
-- ----------------------------------------------------------------------------
create table if not exists public.answer_comments (
  id uuid primary key default gen_random_uuid(),
  answer_id uuid not null references public.answers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. INDICI
-- ----------------------------------------------------------------------------
create index if not exists group_members_group_id_idx on public.group_members(group_id);
create index if not exists group_members_user_id_idx on public.group_members(user_id);
create index if not exists questions_group_created_idx on public.questions(group_id, created_at desc);
create index if not exists questions_feed_idx on public.questions(is_custom, created_at desc);
create index if not exists answers_question_idx on public.answers(question_id);
create index if not exists answers_group_idx on public.answers(group_id);
create index if not exists answer_comments_answer_idx on public.answer_comments(answer_id);

-- ----------------------------------------------------------------------------
-- 8. FUNZIONI HELPER (SECURITY DEFINER: evitano la ricorsione delle policy RLS)
-- ----------------------------------------------------------------------------
create or replace function public.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = p_group_id
      and gm.user_id = auth.uid()
  );
$$;

create or replace function public.is_answer_group_member(p_answer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.answers a
    where a.id = p_answer_id
      and public.is_group_member(a.group_id)
  );
$$;

revoke all on function public.is_group_member(uuid) from public;
revoke all on function public.is_answer_group_member(uuid) from public;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_answer_group_member(uuid) to authenticated;

-- Creazione automatica del profilo alla registrazione (Email + Password).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(new.raw_user_meta_data->>'display_name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Utente'
    ),
    nullif(new.raw_user_meta_data->>'avatar_url', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;
alter table public.answer_comments enable row level security;

-- Permessi di tabella per il ruolo autenticato (le RLS restano il filtro reale).
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.groups to authenticated;
grant select, insert, delete on public.group_members to authenticated;
grant select, insert on public.questions to authenticated;
grant select, insert, update on public.answers to authenticated;
grant select, insert on public.answer_comments to authenticated;

-- PROFILES: lettura per tutti gli utenti autenticati (servono i nomi dei membri),
-- scrittura solo sul proprio profilo.
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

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

-- GROUPS: lettura per autenticati, creazione con se stessi come creatori,
-- aggiornamento riservato ai membri del gruppo.
drop policy if exists "groups_select_authenticated" on public.groups;
create policy "groups_select_authenticated"
  on public.groups for select
  to authenticated
  using (true);

drop policy if exists "groups_insert_authenticated" on public.groups;
create policy "groups_insert_authenticated"
  on public.groups for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "groups_update_members" on public.groups;
create policy "groups_update_members"
  on public.groups for update
  to authenticated
  using (public.is_group_member(id))
  with check (public.is_group_member(id));

-- GROUP_MEMBERS: lettura per autenticati, ingresso solo per se stessi,
-- uscita solo della propria membership.
drop policy if exists "group_members_select_authenticated" on public.group_members;
create policy "group_members_select_authenticated"
  on public.group_members for select
  to authenticated
  using (true);

drop policy if exists "group_members_insert_self" on public.group_members;
create policy "group_members_insert_self"
  on public.group_members for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "group_members_delete_self" on public.group_members;
create policy "group_members_delete_self"
  on public.group_members for delete
  to authenticated
  using (user_id = auth.uid());

-- QUESTIONS: le domande ufficiali sono leggibili da tutti gli autenticati,
-- quelle custom solo dai membri del gruppo. Insert solo per membri e come se stessi.
drop policy if exists "questions_select_visible" on public.questions;
create policy "questions_select_visible"
  on public.questions for select
  to authenticated
  using (is_custom = false or public.is_group_member(group_id));

drop policy if exists "questions_insert_members" on public.questions;
create policy "questions_insert_members"
  on public.questions for insert
  to authenticated
  with check (author_id = auth.uid() and public.is_group_member(group_id));

-- ANSWERS: visibili e modificabili solo dai membri del gruppo, insert come se stessi.
drop policy if exists "answers_select_members" on public.answers;
create policy "answers_select_members"
  on public.answers for select
  to authenticated
  using (public.is_group_member(group_id));

drop policy if exists "answers_insert_members" on public.answers;
create policy "answers_insert_members"
  on public.answers for insert
  to authenticated
  with check (user_id = auth.uid() and public.is_group_member(group_id));

drop policy if exists "answers_update_members" on public.answers;
create policy "answers_update_members"
  on public.answers for update
  to authenticated
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));

-- ANSWER_COMMENTS: lettura e insert solo per membri del gruppo della risposta.
drop policy if exists "answer_comments_select_members" on public.answer_comments;
create policy "answer_comments_select_members"
  on public.answer_comments for select
  to authenticated
  using (public.is_answer_group_member(answer_id));

drop policy if exists "answer_comments_insert_members" on public.answer_comments;
create policy "answer_comments_insert_members"
  on public.answer_comments for insert
  to authenticated
  with check (user_id = auth.uid() and public.is_answer_group_member(answer_id));
