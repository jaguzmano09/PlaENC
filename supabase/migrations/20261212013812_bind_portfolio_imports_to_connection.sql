-- Imported provider rows belong to one explicit broker connection.
alter table public.portfolio_snapshots drop constraint portfolio_snapshots_connection_owner_fkey;
alter table public.portfolio_snapshots alter column connection_id set not null;
alter table public.portfolio_snapshots add constraint portfolio_snapshots_connection_owner_fkey
  foreign key (connection_id, user_id) references public.portfolio_provider_connections(id, user_id) on delete cascade;

alter table public.portfolio_provider_movements drop constraint portfolio_provider_movements_connection_owner_fkey;
alter table public.portfolio_provider_movements alter column connection_id set not null;
alter table public.portfolio_provider_movements add constraint portfolio_provider_movements_connection_owner_fkey
  foreign key (connection_id, user_id) references public.portfolio_provider_connections(id, user_id) on delete cascade;
alter table public.portfolio_provider_movements
  drop constraint portfolio_provider_movements_user_id_provider_external_move_key;
alter table public.portfolio_provider_movements
  add constraint portfolio_provider_movements_connection_external_id_unique unique (connection_id, external_movement_id);
