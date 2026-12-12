create table public.destination_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  pattern_key text not null check (pattern_key ~ '^[a-f0-9]{64}$'),
  destination text check (destination ~ '^(account|wallet):[a-f0-9-]{36}$'),
  paused boolean not null default false,
  primary key (user_id, pattern_key)
);
alter table public.destination_preferences enable row level security;
revoke all on public.destination_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.destination_preferences to authenticated;
create policy own_preferences on public.destination_preferences for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
