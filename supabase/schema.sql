-- ============================================================
-- Gemini — منظّم الوقت والمنبهات (v3.1)
-- Supabase PostgreSQL Schema + Row Level Security (RLS)
-- جاهز للنسخ واللصق في Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1) Extensions
create extension if not exists pgcrypto;

-- 2) Helper trigger to keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- 3) Profiles (1:1 with auth.users)
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'مستخدم Gemini',
  bio text not null default 'تنظيم الدراسة والعمل اليومي',
  avatar_url text not null default 'avatars/av1.jpg',
  first_use date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- ============================================================
-- 4) User Settings
-- ============================================================
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'auto' check (theme in ('auto','light','dark')),
  accent text not null default 'blue' check (accent in ('blue','violet','emerald','sunset','rose','graphite')),
  font_scale numeric(3,2) not null default 1.00 check (font_scale between 0.85 and 1.30),
  hour12 boolean not null default true,
  digits text not null default 'latn' check (digits in ('latn','arab')),
  default_tone text not null default 'sunrise',
  volume numeric(3,2) not null default 0.70 check (volume between 0.00 and 1.00),
  fade boolean not null default true,
  vibrate boolean not null default true,
  snooze integer not null default 5 check (snooze between 1 and 60),
  pre_remind integer not null default 10 check (pre_remind between 0 and 120),
  challenge boolean not null default false,
  master boolean not null default true,
  reduce_motion boolean not null default false,
  work_days smallint[] not null default array[0,1,2,3,4]::smallint[],
  focus jsonb not null default '{"work":25,"short":5,"long":15,"rounds":4}'::jsonb,
  goal_min integer not null default 120 check (goal_min between 15 and 720),
  timer_chime boolean not null default true,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_settings_updated_at on public.user_settings;
create trigger trg_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;

drop policy if exists "settings_all_own" on public.user_settings;
create policy "settings_all_own" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 5) Categories
-- ============================================================
create table if not exists public.categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  color text not null default '#0A6CF0' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text not null default 'bookmark',
  kind text not null default 'other' check (kind in ('focus','other','rest')),
  sort_order smallint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_categories_user on public.categories (user_id, sort_order);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

alter table public.categories enable row level security;

drop policy if exists "categories_all_own" on public.categories;
create policy "categories_all_own" on public.categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 6) Activities (Schedule & Alarms)
-- ============================================================
create table if not exists public.activities (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  cat_id text not null default 'study',
  title text not null,
  description text not null default '',
  start_time text not null check (start_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  end_time text not null check (end_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  repeat_days smallint[] not null default array[0,1,2,3,4,5,6]::smallint[],
  once_date date,
  priority text not null default 'normal' check (priority in ('normal','high')),
  alarm boolean not null default false,
  tone text not null default 'sunrise',
  subtasks jsonb not null default '[]'::jsonb,
  since_date date not null default current_date,
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_activities_user_active on public.activities (user_id) where deleted_at is null;
create index if not exists idx_activities_once_date on public.activities (user_id, once_date) where once_date is not null;

drop trigger if exists trg_activities_updated_at on public.activities;
create trigger trg_activities_updated_at
  before update on public.activities
  for each row execute function public.set_updated_at();

alter table public.activities enable row level security;

drop policy if exists "activities_all_own" on public.activities;
create policy "activities_all_own" on public.activities
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 7) Habits
-- ============================================================
create table if not exists public.habits (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  icon text not null default 'droplet',
  color text not null default '#0A6CF0' check (color ~ '^#[0-9a-fA-F]{6}$'),
  target integer not null default 1 check (target between 1 and 30),
  days smallint[] not null default array[0,1,2,3,4,5,6]::smallint[],
  since_date date not null default current_date,
  deleted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_habits_user_active on public.habits (user_id) where deleted_at is null;

drop trigger if exists trg_habits_updated_at on public.habits;
create trigger trg_habits_updated_at
  before update on public.habits
  for each row execute function public.set_updated_at();

alter table public.habits enable row level security;

drop policy if exists "habits_all_own" on public.habits;
create policy "habits_all_own" on public.habits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 8) Daily Logs (Completions, Habit Counts, Notes, Focus, Alarms)
-- ============================================================
create table if not exists public.activity_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  activity_id text not null,
  status text not null check (status in ('done','skipped')),
  sub_done jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date, activity_id)
);

create index if not exists idx_activity_logs_date on public.activity_logs (user_id, log_date desc);
alter table public.activity_logs enable row level security;

drop policy if exists "activity_logs_all_own" on public.activity_logs;
create policy "activity_logs_all_own" on public.activity_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.habit_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  habit_id text not null,
  count integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date, habit_id)
);

create index if not exists idx_habit_logs_date on public.habit_logs (user_id, log_date desc);
alter table public.habit_logs enable row level security;

drop policy if exists "habit_logs_all_own" on public.habit_logs;
create policy "habit_logs_all_own" on public.habit_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.daily_notes (
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  content text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

alter table public.daily_notes enable row level security;

drop policy if exists "daily_notes_all_own" on public.daily_notes;
create policy "daily_notes_all_own" on public.daily_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null default current_date,
  activity_id text,
  minutes integer not null check (minutes >= 1 and minutes <= 600),
  created_at timestamptz not null default now()
);

create index if not exists idx_focus_sessions_user_date on public.focus_sessions (user_id, log_date desc);
alter table public.focus_sessions enable row level security;

drop policy if exists "focus_sessions_all_own" on public.focus_sessions;
create policy "focus_sessions_all_own" on public.focus_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.alarm_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null default current_date,
  activity_id text not null,
  action text not null check (action in ('stopped','snoozed','missed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_alarm_logs_user_date on public.alarm_logs (user_id, log_date desc);
alter table public.alarm_logs enable row level security;

drop policy if exists "alarm_logs_all_own" on public.alarm_logs;
create policy "alarm_logs_all_own" on public.alarm_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 9) Fast Sync Snapshot (used by Web PWA for instant 1-request sync)
-- ============================================================
create table if not exists public.user_sync_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null default 3,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_snapshots_updated_at on public.user_sync_snapshots;
create trigger trg_snapshots_updated_at
  before update on public.user_sync_snapshots
  for each row execute function public.set_updated_at();

alter table public.user_sync_snapshots enable row level security;

drop policy if exists "snapshots_all_own" on public.user_sync_snapshots;
create policy "snapshots_all_own" on public.user_sync_snapshots
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- 10) Auto-Provision New User (Profile + Settings + Default Categories)
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'مستخدم'), '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.categories (user_id, id, name, color, icon, kind, sort_order) values
    (new.id, 'study',    'دراسة',   '#0A6CF0', 'book-open', 'focus', 0),
    (new.id, 'work',     'عمل',     '#7C3AED', 'laptop',    'focus', 1),
    (new.id, 'sport',    'رياضة',   '#10B981', 'dumbbell',  'other', 2),
    (new.id, 'rest',     'استراحة', '#F59E0B', 'coffee',    'rest',  3),
    (new.id, 'personal', 'شخصي',    '#EC4899', 'heart',     'other', 4),
    (new.id, 'sleep',    'نوم',     '#64748B', 'bed',       'rest',  5)
  on conflict (user_id, id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 11) Storage Buckets for Avatars & Custom Alarm Tones
-- ============================================================
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true), ('tones', 'tones', false)
on conflict (id) do nothing;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars_user_write" on storage.objects;
create policy "avatars_user_write" on storage.objects
  for all using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "tones_user_all" on storage.objects;
create policy "tones_user_all" on storage.objects
  for all using (bucket_id = 'tones' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'tones' and (storage.foldername(name))[1] = auth.uid()::text);
