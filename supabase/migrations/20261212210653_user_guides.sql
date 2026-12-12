create table public.user_guides (
  user_id uuid not null references auth.users(id) on delete cascade,
  route text not null check (length(route) between 1 and 80 and route like '/%'),
  step integer not null default 0 check (step between 0 and 20),
  seen boolean not null default false,
  dismissed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, route)
);

alter table public.user_guides enable row level security;
revoke all on public.user_guides from public, anon, authenticated;
grant select, insert, update, delete on public.user_guides to authenticated;
create policy own_guides on public.user_guides for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
