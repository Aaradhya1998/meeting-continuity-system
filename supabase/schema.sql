-- Run this script once in the Supabase SQL Editor to create the tables
-- and enable Row Level Security (with no public policies; only the
-- server-side service role accesses these tables).

create table if not exists series (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists meetings (
  id text primary key,
  series_id text not null references series(id) on delete cascade,
  title text not null,
  date text not null,
  status text not null,
  transcript_lines jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists items (
  id text primary key,
  meeting_id text not null references meetings(id) on delete cascade,
  type text not null,
  text text not null,
  owner text null,
  due_date text null,
  source_lines jsonb not null,
  link_status text not null,
  flags jsonb not null,
  status text not null,
  first_seen_meeting_id text not null,
  superseded_by text null,
  superseded_meeting_id text null,
  suggested_done_by jsonb null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table series enable row level security;
alter table meetings enable row level security;
alter table items enable row level security;
