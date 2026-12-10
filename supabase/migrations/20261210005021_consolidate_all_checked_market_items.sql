-- Every checked item in active lists belongs to the reviewed purchase snapshot.
-- Each confirmed purchase keeps its own price observation for reusable lists.
alter table public.price_history add column if not exists purchase_draft_id uuid;
create unique index if not exists shopping_purchase_drafts_owner_id_idx on public.shopping_purchase_drafts(user_id, id);
alter table public.price_history add constraint price_history_owner_draft_fkey
  foreign key (user_id, purchase_draft_id) references public.shopping_purchase_drafts(user_id, id) on delete cascade;
drop index if exists public.price_history_list_item_idx;
create unique index if not exists price_history_purchase_line_idx on public.price_history(purchase_draft_id, list_item_id) where source = 'lista' and purchase_draft_id is not null;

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
  where l.id = any(p_list_ids) and l.user_id = v_user_id and l.status = 'activa';

  if v_requested_count = 0 or v_requested_count <> v_owned_count then
    raise exception 'Selecciona solo listas activas disponibles';
  end if;

  perform l.id from public.shopping_lists l
  where l.id = any(p_list_ids) and l.user_id = v_user_id and l.status = 'activa'
  order by l.id for update;

  -- Serialize edits to the source items while the handoff snapshot is read.
  perform i.id
  from public.shopping_list_items i
  join public.shopping_lists l on l.id = i.list_id and l.user_id = v_user_id
  where i.user_id = v_user_id
    and i.list_id = any(p_list_ids)
    and i.is_checked
  order by i.id
  for update of i;

  if exists (
    select 1 from public.shopping_list_items i
    where i.user_id = v_user_id and i.list_id = any(p_list_ids)
      and i.is_checked and i.actual_unit_price is null
  ) then
    raise exception 'Todos los artículos marcados necesitan precio real';
  end if;

  select array_agg(i.id order by i.id), string_agg(distinct l.name, ', ' order by l.name)
  into v_item_ids, v_list_names
  from public.shopping_list_items i
  join public.shopping_lists l on l.id = i.list_id and l.user_id = v_user_id
  where i.user_id = v_user_id
    and i.list_id = any(p_list_ids)
    and i.is_checked
    and i.actual_unit_price is not null;

  if coalesce(cardinality(v_item_ids), 0) = 0 then
    raise exception 'Marca al menos un artículo para registrar la compra';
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



create or replace function public.confirm_shopping_purchase(
  p_draft_id uuid,
  p_occurred_at date,
  p_category_id uuid,
  p_account_id uuid,
  p_wallet_id uuid,
  p_description text,
  p_is_necessary boolean,
  p_submission_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_draft public.shopping_purchase_drafts%rowtype;
  v_total numeric(14,2);
  v_line_count bigint;
  v_transaction_id uuid;
  v_account_owner uuid;
  v_account_active boolean;
  v_account_currency text;
  v_wallet_owner uuid;
  v_wallet_account_id uuid;
  v_wallet_active boolean;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_draft
  from public.shopping_purchase_drafts
  where id = p_draft_id and user_id = v_user_id
  for update;

  if not found then raise exception 'Borrador de compra no encontrado'; end if;
  if v_draft.status = 'confirmado' then
    if v_draft.transaction_id is null then raise exception 'El borrador confirmado no tiene transacción'; end if;
    return v_draft.transaction_id;
  end if;
  if v_draft.status <> 'borrador' then raise exception 'El borrador no está disponible'; end if;

  if p_occurred_at is null or p_category_id is null or p_account_id is null or p_submission_id is null then
    raise exception 'La fecha, categoría, cuenta y referencia de envío son obligatorias';
  end if;

  select account.user_id, account.is_active, account.currency_code
  into v_account_owner, v_account_active, v_account_currency
  from public.accounts account
  where account.id = p_account_id;

  if v_account_owner is distinct from v_user_id or not coalesce(v_account_active, false) then
    raise exception 'La cuenta seleccionada no está disponible';
  end if;
  if v_account_currency is distinct from 'COP' then
    raise exception 'La compra del mercado debe registrarse en una cuenta COP';
  end if;

  if p_wallet_id is not null then
    select wallet.user_id, wallet.account_id, wallet.is_active
    into v_wallet_owner, v_wallet_account_id, v_wallet_active
    from public.wallets wallet
    where wallet.id = p_wallet_id;

    if v_wallet_owner is distinct from v_user_id
      or v_wallet_account_id is distinct from p_account_id
      or not coalesce(v_wallet_active, false) then
      raise exception 'El bolsillo seleccionado no está disponible';
    end if;
  end if;

  perform list.id
  from public.shopping_lists list
  where list.id in (
    select distinct line.list_id from public.shopping_purchase_draft_lines line where line.draft_id = v_draft.id
  ) and list.user_id = v_user_id and list.status = 'activa'
  order by list.id for update;

  perform item.id
  from public.shopping_purchase_draft_lines line
  join public.shopping_list_items item on item.id = line.item_id
  where line.draft_id = v_draft.id
  order by item.id
  for update of item;

  select count(*) into v_line_count
  from public.shopping_purchase_draft_lines line
  where line.draft_id = v_draft.id;
  if v_line_count = 0 then raise exception 'El borrador no tiene artículos'; end if;

  if exists (
    select 1
    from public.shopping_purchase_draft_lines line
    left join public.shopping_list_items item on item.id = line.item_id
    left join public.shopping_lists list on list.id = line.list_id
    where line.draft_id = v_draft.id
      and (
        item.id is null
        or item.user_id is distinct from v_user_id
        or list.id is null
        or list.user_id is distinct from v_user_id
        or list.status <> 'activa'
        or item.list_id is distinct from line.list_id
        or not item.is_checked
        or item.actual_unit_price is null
        or item.name is distinct from line.name
        or item.quantity is distinct from line.quantity
        or item.unit is distinct from line.unit
        or item.actual_unit_price is distinct from line.actual_unit_price
      )
  ) then
    raise exception 'Uno o más artículos cambiaron; prepara nuevamente la compra';
  end if;

  if exists (
    select 1 from public.shopping_list_items item
    where item.user_id = v_user_id and item.is_checked
      and item.list_id in (
        select distinct line.list_id from public.shopping_purchase_draft_lines line where line.draft_id = v_draft.id
      )
      and not exists (
        select 1 from public.shopping_purchase_draft_lines line
        where line.draft_id = v_draft.id and line.item_id = item.id
      )
  ) then
    raise exception 'La selección cambió; prepara nuevamente la compra';
  end if;

  select coalesce(sum(line.actual_unit_price * line.quantity), 0)
  into v_total
  from public.shopping_purchase_draft_lines line
  where line.draft_id = v_draft.id;

  if v_total <= 0 then raise exception 'El borrador no tiene artículos con precio real'; end if;

  insert into public.transactions (
    user_id, occurred_at, type, category_id, account_id, wallet_id,
    description, amount, is_necessary, source, status, submission_id
  ) values (
    v_user_id, p_occurred_at, 'Gasto', p_category_id, p_account_id, p_wallet_id,
    coalesce(nullif(p_description, ''), v_draft.description), v_total,
    p_is_necessary, 'manual', 'confirmada', p_submission_id
  ) returning id into v_transaction_id;

  -- Preserve each purchased product's unit price in the same atomic commit as
  -- its expense. The transaction date is the date the price was observed.
  insert into public.price_history (
    user_id, name, name_key, store_id, unit, unit_price, observed_on,
    source, list_id, list_item_id, purchase_draft_id
  )
  select
    v_user_id, line.name, item.name_key, list.store_id, line.unit,
    line.actual_unit_price, p_occurred_at, 'lista', line.list_id, line.item_id, v_draft.id
  from public.shopping_purchase_draft_lines line
  join public.shopping_list_items item on item.id = line.item_id
  join public.shopping_lists list on list.id = line.list_id
  where line.draft_id = v_draft.id
    and item.user_id = v_user_id
    and list.user_id = v_user_id
  on conflict (purchase_draft_id, list_item_id) where source = 'lista' and purchase_draft_id is not null
  do nothing;

  update public.shopping_list_items item
  set is_checked = false
  where item.user_id = v_user_id and item.is_checked
    and item.id in (select line.item_id from public.shopping_purchase_draft_lines line where line.draft_id = v_draft.id);

  update public.shopping_purchase_drafts
  set status = 'confirmado', transaction_id = v_transaction_id, confirmed_at = now()
  where id = v_draft.id and user_id = v_user_id;

  return v_transaction_id;
end;
$$;


revoke all on function public.create_shopping_purchase_draft(uuid[]) from public, anon, authenticated;
revoke all on function public.confirm_shopping_purchase(uuid, date, uuid, uuid, uuid, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.create_shopping_purchase_draft(uuid[]) to authenticated;
grant execute on function public.confirm_shopping_purchase(uuid, date, uuid, uuid, uuid, text, boolean, uuid) to authenticated;
