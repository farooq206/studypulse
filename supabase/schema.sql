-- StudyPulse schema (v1.2). Run this whole file in Supabase > SQL Editor.
-- Safe to run more than once: it only adds what is missing.
create extension if not exists pgcrypto;

-- ───────────────────────── Tables ─────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  college text default '',
  course text default '',
  avatar_url text,
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists daily_goal_minutes integer not null default 120;

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text default '',
  due_at timestamptz,
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'pending' check (status in ('pending','completed')),
  created_at timestamptz not null default now()
);
alter table public.tasks add column if not exists completed_at timestamptz;

create table if not exists public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  frequency text not null default 'daily' check (frequency in ('daily','weekly')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  completed boolean not null default true,
  unique(habit_id, log_date)
);

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  goal_hours numeric(8,2) default 0,
  created_at timestamptz not null default now()
);
alter table public.skills add column if not exists color text not null default '#7868ef';

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null default 'Study',
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  skill_id uuid references public.skills(id) on delete set null,
  completed boolean not null default true,
  activity_date date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  skill_id uuid references public.skills(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  duration_minutes integer not null check (duration_minutes > 0),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  session_date date not null default current_date
);
alter table public.focus_sessions add column if not exists session_date date not null default current_date;

-- AI Coach chat history (kept per user, so it is still there after logout).
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists tasks_user_idx on public.tasks(user_id);
create index if not exists habit_logs_user_date_idx on public.habit_logs(user_id, log_date);
create index if not exists activities_user_date_idx on public.activities(user_id, activity_date);
create index if not exists focus_sessions_user_date_idx on public.focus_sessions(user_id, session_date);
create index if not exists ai_messages_user_idx on public.ai_messages(user_id, created_at);

-- ───────────────────── Row-level security ─────────────────────
-- Every record belongs to one account; nobody can read or change another account's rows.
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.subtasks enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.skills enable row level security;
alter table public.activities enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.ai_messages enable row level security;

drop policy if exists "profile owner access" on public.profiles;
drop policy if exists "tasks owner access" on public.tasks;
drop policy if exists "subtasks owner access" on public.subtasks;
drop policy if exists "habits owner access" on public.habits;
drop policy if exists "habit logs owner access" on public.habit_logs;
drop policy if exists "skills owner access" on public.skills;
drop policy if exists "activities owner access" on public.activities;
drop policy if exists "focus sessions owner access" on public.focus_sessions;
drop policy if exists "ai messages owner access" on public.ai_messages;

create policy "profile owner access" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "tasks owner access" on public.tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "subtasks owner access" on public.subtasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "habits owner access" on public.habits for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "habit logs owner access" on public.habit_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "skills owner access" on public.skills for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "activities owner access" on public.activities for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "focus sessions owner access" on public.focus_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "ai messages owner access" on public.ai_messages for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ───────────────── Profile row for every new account ─────────────────
-- The name is left empty on purpose: the app asks for it the first time the user logs in.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Accounts that were created before this schema ran also get a profile row.
insert into public.profiles (id, name)
select u.id, coalesce(u.raw_user_meta_data->>'full_name','')
from auth.users u
on conflict (id) do nothing;

-- ═════════════ v1.2 additions (chats with memory, multi-skill focus sessions) ═════════════
-- A focus session can be linked to several skills and several tasks at once.
alter table public.focus_sessions add column if not exists skill_ids uuid[] not null default '{}';
alter table public.focus_sessions add column if not exists task_ids uuid[] not null default '{}';
-- Study time created by a focus session points back to it, so editing/deleting the session keeps everything exact.
alter table public.activities add column if not exists session_id uuid references public.focus_sessions(id) on delete cascade;

-- Mentora AI: separate chats, plus long-term memory shared by all chats.
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ai_messages add column if not exists conversation_id uuid references public.ai_conversations(id) on delete cascade;
-- meta stores things like whether the proposed changes in a reply were applied or dismissed.
alter table public.ai_messages add column if not exists meta jsonb not null default '{}'::jsonb;
create table if not exists public.ai_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists ai_messages_conv_idx on public.ai_messages(conversation_id, created_at);
create index if not exists ai_conversations_user_idx on public.ai_conversations(user_id, updated_at);
create index if not exists ai_memory_user_idx on public.ai_memory(user_id, created_at);

alter table public.ai_conversations enable row level security;
alter table public.ai_memory enable row level security;
drop policy if exists "ai conversations owner access" on public.ai_conversations;
drop policy if exists "ai memory owner access" on public.ai_memory;
create policy "ai conversations owner access" on public.ai_conversations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "ai memory owner access" on public.ai_memory for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Chat messages saved by v1.1 (before chats existed) are moved into one "Earlier chat" per user.
do $$
declare r record; cid uuid;
begin
  for r in select distinct user_id from public.ai_messages where conversation_id is null loop
    insert into public.ai_conversations (user_id, title) values (r.user_id, 'Earlier chat') returning id into cid;
    update public.ai_messages set conversation_id = cid where user_id = r.user_id and conversation_id is null;
  end loop;
end $$;

-- ───────────────────── v1.3 ─────────────────────
-- Text of PDFs / pasted documents attached to a chat message (so follow-up questions still see them).
alter table public.ai_messages add column if not exists doc_text jsonb;

-- New accounts: keep the details typed on the sign-up form.
alter table public.profiles add column if not exists college text;
alter table public.profiles add column if not exists course text;
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, college, course)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'college',''), coalesce(new.raw_user_meta_data->>'course',''))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ───────────────────── v1.4 ─────────────────────
-- Per-task reminder: minutes before the due time (0 = at due time, -1 = never, null = use the default from Settings).
alter table public.tasks add column if not exists remind_min int;

-- Exams with a topic list; the daily study plan is calculated in the app from these.
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  exam_date date not null,
  skill_id uuid references public.skills(id) on delete set null,
  hours_needed numeric not null default 0,
  topics jsonb not null default '[]'::jsonb,
  start_date date not null default current_date,
  created_at timestamptz not null default now()
);
-- Flashcard and quiz decks (cards are stored inside the row).
create table if not exists public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  kind text not null default 'flashcards' check (kind in ('flashcards','quiz')),
  items jsonb not null default '[]'::jsonb,
  source text not null default '',
  best_score int,
  last_studied timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists exams_user_idx on public.exams(user_id, exam_date);
create index if not exists decks_user_idx on public.decks(user_id, created_at);
alter table public.exams enable row level security;
alter table public.decks enable row level security;
drop policy if exists "exams owner access" on public.exams;
drop policy if exists "decks owner access" on public.decks;
create policy "exams owner access" on public.exams for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "decks owner access" on public.decks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
