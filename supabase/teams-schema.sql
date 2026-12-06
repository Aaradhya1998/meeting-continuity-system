-- Run once in the Supabase SQL editor.

create table if not exists teams (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists team_members (
  team_id text not null references teams(id) on delete cascade,
  email text not null,
  role text not null check (role in ('organizer', 'secretary', 'member', 'viewer')),
  primary key (team_id, email)
);

create table if not exists series_team_links (
  series_id text not null references series(id) on delete cascade,
  team_id text not null references teams(id) on delete cascade,
  role text not null check (role in ('organizer', 'secretary', 'member', 'viewer')),
  primary key (series_id, team_id)
);

alter table teams enable row level security;
alter table team_members enable row level security;
alter table series_team_links enable row level security;
