-- Keep price memory tied to observed purchase prices, not list lifecycle.
-- Confirming a market expense records its line prices in the same transaction.

create or replace function public.complete_shopping_list(
  p_list_id uuid,
  p_observed_on date default current_date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_list public.shopping_lists%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select *
  into v_list
  from public.shopping_lists
  where id = p_list_id and user_id = v_user_id
  for update;

  if not found then raise exception 'Lista no encontrada'; end if;
  if v_list.status = 'completada' then raise exception 'La lista ya está completada'; end if;

  -- Keep the date argument for RPC compatibility; list completion is no longer
  -- a price observation. Confirmed purchase prices are recorded below.
  update public.shopping_lists
  set status = 'completada', completed_at = now()
  where id = v_list.id and user_id = v_user_id;
end;
$$;

create or replace function public.reopen_shopping_list(p_list_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_list public.shopping_lists%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select *
  into v_list
  from public.shopping_lists
  where id = p_list_id and user_id = v_user_id
  for update;

  if not found then raise exception 'Lista no encontrada'; end if;
  if v_list.status <> 'completada' then raise exception 'La lista no está completada'; end if;

  -- Price observations survive reopening because they describe a purchase,
  -- not the current completion state of the shopping list.
  update public.shopping_lists
  set status = 'activa', completed_at = null
  where id = v_list.id and user_id = v_user_id;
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
    select 1
    from public.shopping_purchase_draft_lines current_line
    join public.shopping_purchase_draft_lines prior_line on prior_line.item_id = current_line.item_id
    join public.shopping_purchase_drafts prior_draft on prior_draft.id = prior_line.draft_id
    where current_line.draft_id = v_draft.id
      and prior_draft.user_id = v_user_id
      and prior_draft.status = 'confirmado'
      and prior_draft.id <> v_draft.id
  ) then
    raise exception 'Uno o más artículos ya forman parte de un gasto confirmado';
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
    source, list_id, list_item_id
  )
  select
    v_user_id, line.name, item.name_key, list.store_id, line.unit,
    line.actual_unit_price, p_occurred_at, 'lista', line.list_id, line.item_id
  from public.shopping_purchase_draft_lines line
  join public.shopping_list_items item on item.id = line.item_id
  join public.shopping_lists list on list.id = line.list_id
  where line.draft_id = v_draft.id
    and item.user_id = v_user_id
    and list.user_id = v_user_id
  on conflict (list_item_id) where source = 'lista' and list_item_id is not null
  do update set
    name = excluded.name,
    name_key = excluded.name_key,
    store_id = excluded.store_id,
    unit = excluded.unit,
    unit_price = excluded.unit_price,
    observed_on = excluded.observed_on
  where public.price_history.user_id = excluded.user_id;

  update public.shopping_purchase_drafts
  set status = 'confirmado', transaction_id = v_transaction_id, confirmed_at = now()
  where id = v_draft.id and user_id = v_user_id;

  return v_transaction_id;
end;
$$;

-- Populate price memory for earlier confirmed market purchases. Only source
-- items that still match the saved line snapshot are eligible for backfill.
with eligible_purchases as (
  select distinct on (line.item_id)
    draft.user_id,
    line.name,
    item.name_key,
    list.store_id,
    line.unit,
    line.actual_unit_price,
    purchase_transaction.occurred_at,
    line.list_id,
    line.item_id
  from public.shopping_purchase_drafts draft
  join public.transactions purchase_transaction
    on purchase_transaction.id = draft.transaction_id
    and purchase_transaction.user_id = draft.user_id
    and purchase_transaction.status = 'confirmada'
  join public.shopping_purchase_draft_lines line on line.draft_id = draft.id
  join public.shopping_list_items item
    on item.id = line.item_id
    and item.user_id = draft.user_id
  join public.shopping_lists list
    on list.id = line.list_id
    and list.user_id = draft.user_id
  where draft.status = 'confirmado'
    and line.name = item.name
    and line.quantity = item.quantity
    and line.unit = item.unit
    and line.actual_unit_price = item.actual_unit_price
  order by line.item_id, purchase_transaction.occurred_at desc, draft.confirmed_at desc, draft.id desc
)
insert into public.price_history (
  user_id, name, name_key, store_id, unit, unit_price, observed_on,
  source, list_id, list_item_id
)
select
  user_id, name, name_key, store_id, unit, actual_unit_price, occurred_at,
  'lista', list_id, item_id
from eligible_purchases
on conflict (list_item_id) where source = 'lista' and list_item_id is not null
do update set
  name = excluded.name,
  name_key = excluded.name_key,
  store_id = excluded.store_id,
  unit = excluded.unit,
  unit_price = excluded.unit_price,
  observed_on = excluded.observed_on
where public.price_history.user_id = excluded.user_id;
