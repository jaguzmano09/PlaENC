-- Keep category assignment recency deterministic even when multiple
-- transactions share the same transaction timestamp.
create sequence public.location_category_assignments_order_seq;
revoke all on sequence public.location_category_assignments_order_seq from public, anon, authenticated, service_role;

alter table public.location_category_assignments
  add column assignment_order bigint not null
  default nextval('public.location_category_assignments_order_seq');

alter sequence public.location_category_assignments_order_seq
  owned by public.location_category_assignments.assignment_order;

drop index if exists public.location_category_assignments_category_period_idx;
create index location_category_assignments_category_period_idx
  on public.location_category_assignments(user_id, category_id, period_month desc, assignment_order desc);

create or replace function public.bump_location_category_assignment_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.assignment_order := nextval('public.location_category_assignments_order_seq');
  return new;
end;
$$;

revoke all on function public.bump_location_category_assignment_order() from public, anon, authenticated, service_role;

create trigger location_category_assignments_bump_order
before update on public.location_category_assignments
for each row execute function public.bump_location_category_assignment_order();

create or replace function public.get_effective_location_category(
  p_user_id uuid,
  p_account_id uuid,
  p_wallet_id uuid,
  p_period_month date
)
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  with location as (
    select case when p_wallet_id is null then a.category_id else w.category_id end as legacy_category
    from public.accounts a
    left join public.wallets w on w.id = p_wallet_id and w.account_id = a.id and w.user_id = a.user_id
    where a.id = p_account_id and a.user_id = p_user_id
  ), exact_assignment as (
    select assignment.category_id
    from public.location_category_assignments assignment
    where assignment.user_id = p_user_id
      and assignment.account_id = p_account_id
      and assignment.wallet_id is not distinct from p_wallet_id
      and assignment.period_month = p_period_month
    order by assignment.assignment_order desc
    limit 1
  ), last_location_assignment as (
    select assignment.category_id, assignment.account_id, assignment.wallet_id
    from public.location_category_assignments assignment
    where assignment.user_id = p_user_id
      and assignment.account_id = p_account_id
      and assignment.wallet_id is not distinct from p_wallet_id
      and assignment.period_month < p_period_month
    order by assignment.period_month desc, assignment.assignment_order desc
    limit 1
  ), active_inherited_assignment as (
    select prior.category_id
    from last_location_assignment prior
    where exists (
      select 1
      from public.location_category_assignments newest
      where newest.user_id = p_user_id
        and newest.category_id = prior.category_id
        and newest.period_month <= p_period_month
        and newest.account_id = prior.account_id
        and newest.wallet_id is not distinct from prior.wallet_id
        and not exists (
          select 1
          from public.location_category_assignments later
          where later.user_id = newest.user_id
            and later.category_id = newest.category_id
            and later.period_month <= p_period_month
            and (later.period_month, later.assignment_order) > (newest.period_month, newest.assignment_order)
        )
    )
  ), legacy_assignment as (
    select location.legacy_category
    from location
    where location.legacy_category is not null
      and not exists (
        select 1 from public.location_category_assignments assignment
        where assignment.user_id = p_user_id
          and assignment.account_id = p_account_id
          and assignment.wallet_id is not distinct from p_wallet_id
          and assignment.period_month <= p_period_month
      )
      and not exists (
        select 1 from public.location_category_assignments assignment
        where assignment.user_id = p_user_id
          and assignment.category_id = location.legacy_category
          and assignment.period_month <= p_period_month
      )
  )
  select coalesce(
    (select category_id from exact_assignment),
    (select category_id from active_inherited_assignment),
    (select legacy_category from legacy_assignment)
  );
$$;

revoke all on function public.get_effective_location_category(uuid, uuid, uuid, date) from public, anon;
grant execute on function public.get_effective_location_category(uuid, uuid, uuid, date) to authenticated, service_role;
