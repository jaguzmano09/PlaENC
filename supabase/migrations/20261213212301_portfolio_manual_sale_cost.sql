alter table public.portfolio_manual_activity
  drop constraint portfolio_manual_activity_movement_type_check,
  add constraint portfolio_manual_activity_movement_type_check
    check (movement_type in ('buy','sell','deposit','withdrawal','dividend','fee')),
  add column sold_cost numeric(20,6)
    check (sold_cost is null or (movement_type = 'sell' and sold_cost > 0 and sold_cost < 1e14));
