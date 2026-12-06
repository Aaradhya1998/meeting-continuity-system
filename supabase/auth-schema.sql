-- Run once in the Supabase SQL Editor.

create table if not exists series_members (
  series_id text not null references series(id) on delete cascade,
  email text not null,
  role text not null check (role in ('organizer', 'secretary', 'member', 'viewer')),
  primary key (series_id, email)
);

alter table series_members enable row level security;
