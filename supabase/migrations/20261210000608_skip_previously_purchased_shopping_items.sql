-- Include only checked items that have not been confirmed in a prior purchase.
create or replace function public.create_shopping_purchase_draft(p_list_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_requested_count bigint;
  v_owned_count bigint;
  v_item_ids uuid[];
  v_list_names text;
  v_draft_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_list_ids is null or cardinality(p_list_ids) = 0 then
    raise exception 'Selecciona al menos una lista';
  end if;

  select count(*) into v_requested_count
  from (select distinct id from unnest(p_list_ids) as requested(id) where id is not null) requested_lists;

  select count(*) into v_owned_count
  from public.shopping_lists l
  where l.id = any(p_list_ids) and l.user_id = v_user_id;

  if v_requested_count = 0 or v_requested_count <> v_owned_count then
    raise exception 'Una o más listas no están disponibles';
  end if;

  -- Serialize edits to the source items while the handoff snapshot is read.
  perform i.id
  from public.shopping_list_items i
  join public.shopping_lists l on l.id = i.list_id and l.user_id = v_user_id
  where i.user_id = v_user_id
    and i.list_id = any(p_list_ids)
    and i.is_checked
    and i.actual_unit_price is not null
    and not exists (
      select 1 from public.shopping_purchase_draft_lines prior_line
      join public.shopping_purchase_drafts prior_draft on prior_draft.id = prior_line.draft_id
      where prior_line.item_id = i.id and prior_draft.user_id = v_user_id and prior_draft.status = 'confirmado'
    )
  order by i.id
  for update of i;

  select array_agg(i.id order by i.id), string_agg(distinct l.name, ', ' order by l.name)
  into v_item_ids, v_list_names
  from public.shopping_list_items i
  join public.shopping_lists l on l.id = i.list_id and l.user_id = v_user_id
  where i.user_id = v_user_id
    and i.list_id = any(p_list_ids)
    and i.is_checked
    and i.actual_unit_price is not null
    and not exists (
      select 1 from public.shopping_purchase_draft_lines prior_line
      join public.shopping_purchase_drafts prior_draft on prior_draft.id = prior_line.draft_id
      where prior_line.item_id = i.id and prior_draft.user_id = v_user_id and prior_draft.status = 'confirmado'
    );

  if coalesce(cardinality(v_item_ids), 0) = 0 then
    raise exception 'No hay artículos nuevos marcados con precio real';
  end if;

  -- Repeated submissions of the same selection return the existing draft.
  select draft.id into v_draft_id
  from public.shopping_purchase_drafts draft
  where draft.user_id = v_user_id
    and draft.status = 'borrador'
    and (
      select array_agg(line.item_id order by line.item_id)
      from public.shopping_purchase_draft_lines line
      where line.draft_id = draft.id
    ) = v_item_ids
    and not exists (
      select 1
      from public.shopping_purchase_draft_lines line
      join public.shopping_list_items item on item.id = line.item_id
      where line.draft_id = draft.id
        and (
          item.user_id <> v_user_id
          or item.list_id <> line.list_id
          or not item.is_checked
          or item.actual_unit_price is null
          or item.name is distinct from line.name
          or item.quantity is distinct from line.quantity
          or item.unit is distinct from line.unit
          or item.actual_unit_price is distinct from line.actual_unit_price
        )
    )
  order by draft.created_at desc
  limit 1
  for update;

  if v_draft_id is not null then return v_draft_id; end if;

  insert into public.shopping_purchase_drafts (user_id, description)
  values (v_user_id, 'Compra de mercado: ' || v_list_names)
  returning id into v_draft_id;

  insert into public.shopping_purchase_draft_lines (
    draft_id, item_id, list_id, name, quantity, unit, actual_unit_price
  )
  select v_draft_id, i.id, i.list_id, i.name, i.quantity, i.unit, i.actual_unit_price
  from public.shopping_list_items i
  where i.id = any(v_item_ids) and i.user_id = v_user_id
  order by i.id;

  return v_draft_id;
end;
$$;


revoke all on function public.create_shopping_purchase_draft(uuid[]) from public, anon, authenticated;
grant execute on function public.create_shopping_purchase_draft(uuid[]) to authenticated;
