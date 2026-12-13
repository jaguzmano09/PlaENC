create function public.portfolio_journal_totals()
returns table(currency_code text, sales bigint, priced_sales bigint, gross numeric, dividends numeric, fees numeric)
language sql stable security invoker set search_path = ''
as $$
  select a.currency_code,
    count(*) filter (where a.movement_type = 'sell'),
    count(a.sold_cost) filter (where a.movement_type = 'sell'),
    sum(a.amount - a.sold_cost) filter (where a.movement_type = 'sell'),
    coalesce(sum(a.amount) filter (where a.movement_type = 'dividend'), 0),
    coalesce(sum(a.amount) filter (where a.movement_type = 'fee'), 0)
  from public.portfolio_manual_activity a
  where a.user_id = (select auth.uid())
    and a.movement_type in ('sell','dividend','fee')
  group by a.currency_code order by a.currency_code
$$;
revoke all on function public.portfolio_journal_totals() from public, anon;
grant execute on function public.portfolio_journal_totals() to authenticated;
