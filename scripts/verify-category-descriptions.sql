-- Run with a database administrator connection after the description migration.
-- All fixtures are synthetic and rolled back. No existing category is changed.
begin;
do $$
declare
  owner_id uuid;
  outsider_id uuid := gen_random_uuid();
  category_id uuid;
  affected integer;
begin
  select id into owner_id from auth.users order by created_at limit 1;
  if owner_id is null then raise exception 'No fixture owner available'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.categories(user_id, name, description)
    values(owner_id, 'Category verification ' || gen_random_uuid()::text, 'Synthetic purpose')
    returning id into category_id;
  if (select description from public.categories where id = category_id) is distinct from 'Synthetic purpose' then
    raise exception 'Owner read failed';
  end if;
  update public.categories set description = 'Updated synthetic purpose' where id = category_id;
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'Owner update failed'; end if;

  begin
    update public.categories set description = repeat('x', 301) where id = category_id;
    raise exception 'Length constraint failed';
  exception when check_violation then null;
  end;
  begin
    update public.categories set description = '   ' where id = category_id;
    raise exception 'Blank constraint failed';
  exception when check_violation then null;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', outsider_id, 'role', 'authenticated')::text, true);
  select count(*) into affected from public.categories where id = category_id;
  if affected <> 0 then raise exception 'Cross-owner read was allowed'; end if;
  update public.categories set description = 'Unauthorized' where id = category_id;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Cross-owner update was allowed'; end if;
  begin
    insert into public.categories(user_id, name, description)
      values(owner_id, 'Unauthorized synthetic category', 'Forbidden');
    raise exception 'Cross-owner insert was allowed';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';
end $$;
rollback;
select 'owner round-trip, description validation and cross-owner isolation passed; fixtures rolled back' as verification;
