-- lyrquick database schema for player accounts and saved game progress.
-- Run this once in your Supabase Dashboard -> SQL Editor.

-- 1. Player profiles (linked 1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Automatically create a profile row whenever a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Saved song runs (per-user progress logbook)
create table if not exists public.game_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  track_title text not null,
  artist_name text not null,
  spotify_uri text,
  room_code text,
  score integer not null check (score >= 0),
  average_wpm integer not null check (average_wpm >= 0),
  accuracy_percent integer not null check (accuracy_percent >= 0 and accuracy_percent <= 100),
  lines_completed integer not null check (lines_completed >= 0),
  total_lines integer not null check (total_lines >= 0),
  best_streak integer not null check (best_streak >= 0),
  played_at timestamptz not null default now()
);

create index if not exists game_runs_user_played_at_idx
  on public.game_runs (user_id, played_at desc);

alter table public.game_runs enable row level security;

drop policy if exists "Users can read their own game runs" on public.game_runs;
create policy "Users can read their own game runs"
  on public.game_runs for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own game runs" on public.game_runs;
create policy "Users can insert their own game runs"
  on public.game_runs for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own game runs" on public.game_runs;
create policy "Users can delete their own game runs"
  on public.game_runs for delete
  using (auth.uid() = user_id);
