create function public.confirm_telegram_expense_encrypted(
  p_user_id uuid, p_chat_hash text, p_update_id bigint, p_submission_id uuid,
  p_occurred_at date, p_amount numeric, p_description text,
  p_account_id uuid, p_wallet_id uuid, p_category_id uuid, p_reply_envelope text,
  p_revealed_draft text,
  p_source_cop_rate numeric default null,
  p_source_cop_rate_date date default null,
  p_source_cop_rate_source text default null
)
returns table(transaction_id uuid, already_confirmed boolean)
language plpgsql security invoker set search_path = '' as $$
declare
  conversation_state jsonb; existing_id uuid; inserted_id uuid; saved boolean; was_already_confirmed boolean := false;
  account_currency text;
  resolved_cop_rate numeric;
  resolved_cop_rate_date date;
  resolved_cop_rate_source text;
begin
  if p_user_id is null or p_chat_hash !~ '^[a-f0-9]{64}$' or p_update_id < 0 or p_submission_id is null
    or p_occurred_at is null or p_amount is null or p_amount <= 0 or p_amount <> trunc(p_amount)
    or p_description is null or length(btrim(p_description)) not between 1 and 2000
    or p_account_id is null or p_category_id is null
    or p_reply_envelope is null or length(p_reply_envelope) not between 40 and 12000
    or (p_source_cop_rate is not null and p_source_cop_rate <= 0)
    or (p_source_cop_rate_source is not null and p_source_cop_rate_source not in ('cop', 'frankfurter_reference', 'manual')) then
    raise exception 'Invalid Telegram expense confirmation';
  end if;
  perform 1 from public.telegram_connections as connection where connection.user_id = p_user_id and connection.chat_hash = p_chat_hash for update;
  if not found then raise exception 'Telegram connection is unavailable'; end if;
  if not exists (select 1 from public.telegram_webhook_events as event where event.update_id = p_update_id
    and event.user_id = p_user_id and event.processed_at is null and event.claimed_at is not null and event.reply_envelope is null) then raise exception 'Telegram event is unavailable'; end if;
  select conversation.state into conversation_state from public.telegram_conversations as conversation
    where conversation.user_id = p_user_id and conversation.expires_at > now() for update;
  if not found then
    select transaction.id into existing_id from public.transactions as transaction where transaction.user_id = p_user_id and transaction.submission_id = p_submission_id;
    if existing_id is null then raise exception 'Telegram draft expired'; end if;
    was_already_confirmed := true;
    update public.telegram_webhook_events as event set reply_envelope = p_reply_envelope where event.update_id = p_update_id and event.user_id = p_user_id returning true into saved;
    if not coalesce(saved, false) then raise exception 'Telegram receipt could not be saved'; end if;
    return query select existing_id, true; return;
  end if;
  conversation_state := public.verify_telegram_draft_reveal(conversation_state, p_user_id, p_revealed_draft);
  select account.currency_code into account_currency from public.accounts as account
    where account.id = p_account_id and account.user_id = p_user_id;
  if account_currency is null then raise exception 'Telegram account is unavailable'; end if;
  if conversation_state->'capture'->>'stage' is distinct from 'awaiting_confirmation'
    or conversation_state->>'submission_id' is distinct from p_submission_id::text
    or conversation_state->'capture'->>'occurred_at' is distinct from p_occurred_at::text
    or (conversation_state->'capture'->>'amount')::numeric <> p_amount
    or conversation_state->'capture'->>'description' is distinct from p_description
    or conversation_state->'capture'->>'account_id' is distinct from p_account_id::text
    or nullif(conversation_state->'capture'->>'wallet_id', '') is distinct from p_wallet_id::text
    or conversation_state->'capture'->>'category_id' is distinct from p_category_id::text then raise exception 'Telegram draft changed'; end if;
  if account_currency = 'COP' then
    if conversation_state->'capture'->>'currency_code' is not null
      and conversation_state->'capture'->>'currency_code' is distinct from 'COP' then
      raise exception 'Telegram draft changed';
    end if;
    resolved_cop_rate := 1;
    resolved_cop_rate_date := p_occurred_at;
    resolved_cop_rate_source := 'cop';
  else
    if p_source_cop_rate is null or p_source_cop_rate <= 0 or p_source_cop_rate_date is null
      or p_source_cop_rate_source is null or p_source_cop_rate_source not in ('frankfurter_reference', 'manual') then
      raise exception 'A COP reference rate is required for this Telegram expense';
    end if;
    if conversation_state->'capture'->>'currency_code' is distinct from account_currency
      or conversation_state->'capture'->>'source_cop_rate' is null
      or (conversation_state->'capture'->>'source_cop_rate')::numeric <> p_source_cop_rate
      or conversation_state->'capture'->>'source_cop_rate_date' is distinct from p_source_cop_rate_date::text
      or conversation_state->'capture'->>'source_cop_rate_source' is distinct from p_source_cop_rate_source then
      raise exception 'Telegram draft changed';
    end if;
    resolved_cop_rate := p_source_cop_rate;
    resolved_cop_rate_date := p_source_cop_rate_date;
    resolved_cop_rate_source := p_source_cop_rate_source;
  end if;
  if p_occurred_at <> (now() at time zone 'America/Bogota')::date then raise exception 'Telegram draft date expired'; end if;
  insert into public.transactions (
    user_id, occurred_at, type, category_id, account_id, wallet_id, description, amount, source, status, submission_id,
    source_cop_rate, source_cop_rate_date, source_cop_rate_source
  )
  values (
    p_user_id, p_occurred_at, 'Gasto', p_category_id, p_account_id, p_wallet_id, btrim(p_description), p_amount, 'telegram', 'confirmada', p_submission_id,
    resolved_cop_rate, resolved_cop_rate_date, resolved_cop_rate_source
  )
  on conflict (user_id, submission_id) where submission_id is not null do nothing returning id into inserted_id;
  if inserted_id is null then
    select transaction.id into existing_id from public.transactions as transaction where transaction.user_id = p_user_id and transaction.submission_id = p_submission_id;
    if existing_id is null then raise exception 'Telegram expense could not be confirmed'; end if;
    inserted_id := existing_id;
    was_already_confirmed := true;
  end if;
  update public.telegram_webhook_events as event set reply_envelope = p_reply_envelope
  where event.update_id = p_update_id and event.user_id = p_user_id and event.reply_envelope is null
    and event.processed_at is null and event.claimed_at is not null returning true into saved;
  if not coalesce(saved, false) then raise exception 'Telegram receipt could not be saved'; end if;
  delete from public.telegram_conversations as conversation where conversation.user_id = p_user_id;
  return query select inserted_id, was_already_confirmed;
end;
$$;

revoke all on function public.confirm_telegram_expense_encrypted(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid, text, text, numeric, date, text) from public, anon, authenticated;

grant execute on function public.confirm_telegram_expense_encrypted(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid, text, text, numeric, date, text) to service_role;

create or replace function public.confirm_telegram_income_encrypted(
  p_user_id uuid, p_chat_hash text, p_update_id bigint, p_submission_id uuid,
  p_occurred_at date, p_amount numeric, p_description text,
  p_account_id uuid, p_wallet_id uuid, p_category_id uuid, p_reply_envelope text,
  p_revealed_draft text,
  p_source_cop_rate numeric default null,
  p_source_cop_rate_date date default null,
  p_source_cop_rate_source text default null
)
returns table(transaction_id uuid, already_confirmed boolean)
language plpgsql security invoker set search_path = '' as $$
declare
  conversation_state jsonb; existing_id uuid; inserted_id uuid; saved boolean; was_already_confirmed boolean := false;
  account_currency text;
  previous_sub text := current_setting('request.jwt.claim.sub', true);
  resolved_cop_rate numeric;
  resolved_cop_rate_date date;
  resolved_cop_rate_source text;
begin
  if p_user_id is null or p_chat_hash !~ '^[a-f0-9]{64}$' or p_update_id < 0 or p_submission_id is null
    or p_occurred_at is null or p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) or p_amount > 999999999999
    or p_description is null or length(btrim(p_description)) not between 1 and 2000
    or p_account_id is null or p_category_id is null
    or p_reply_envelope is null or length(p_reply_envelope) not between 40 and 12000
    or (p_source_cop_rate is not null and p_source_cop_rate <= 0)
    or (p_source_cop_rate_source is not null and p_source_cop_rate_source not in ('cop', 'frankfurter_reference', 'manual')) then
    raise exception 'Invalid Telegram income confirmation';
  end if;
  perform 1 from public.telegram_connections as connection where connection.user_id = p_user_id and connection.chat_hash = p_chat_hash and connection.income_consent_version = '2026-12-17.1' and connection.income_consented_at is not null for update;
  if not found then raise exception 'Telegram connection is unavailable'; end if;
  if not exists (select 1 from public.telegram_webhook_events as event where event.update_id = p_update_id
    and event.user_id = p_user_id and event.processed_at is null and event.claimed_at is not null and event.reply_envelope is null) then raise exception 'Telegram event is unavailable'; end if;
  select conversation.state into conversation_state from public.telegram_conversations as conversation
    where conversation.user_id = p_user_id and conversation.expires_at > now() for update;
  if not found then
    select transaction.id into existing_id from public.transactions as transaction where transaction.user_id = p_user_id and transaction.submission_id = p_submission_id and transaction.type = 'Ingreso' and transaction.source = 'telegram';
    if existing_id is null then raise exception 'Telegram draft expired'; end if;
    was_already_confirmed := true;
    update public.telegram_webhook_events as event set reply_envelope = p_reply_envelope where event.update_id = p_update_id and event.user_id = p_user_id returning true into saved;
    if not coalesce(saved, false) then raise exception 'Telegram receipt could not be saved'; end if;
    return query select existing_id, true; return;
  end if;
  conversation_state := public.verify_telegram_draft_reveal(conversation_state, p_user_id, p_revealed_draft);
  select account.currency_code into account_currency from public.accounts as account
    where account.id = p_account_id and account.user_id = p_user_id and account.is_active;
  if account_currency is null then raise exception 'Telegram account is unavailable'; end if;
  if not exists (select 1 from public.categories as category where category.id = p_category_id and category.user_id = p_user_id and category.is_active)
    or (p_wallet_id is not null and not exists (select 1 from public.wallets as wallet where wallet.id = p_wallet_id and wallet.account_id = p_account_id and wallet.user_id = p_user_id and wallet.is_active)) then
    raise exception 'Telegram income destination unavailable';
  end if;
  if public.get_effective_location_category(p_user_id, p_account_id, p_wallet_id, date_trunc('month', p_occurred_at::timestamp)::date) is not null
    and public.get_effective_location_category(p_user_id, p_account_id, p_wallet_id, date_trunc('month', p_occurred_at::timestamp)::date) is distinct from p_category_id then
    raise exception 'Telegram income category changed';
  end if;
  if conversation_state->>'flow' is distinct from 'income' or conversation_state->'capture'->>'stage' is distinct from 'confirmation'
    or conversation_state->>'submission_id' is distinct from p_submission_id::text
    or conversation_state->'capture'->>'occurred_at' is distinct from p_occurred_at::text
    or (conversation_state->'capture'->>'amount')::numeric is distinct from p_amount
    or conversation_state->'capture'->>'description' is distinct from p_description
    or conversation_state->'capture'->>'account_id' is distinct from p_account_id::text
    or nullif(conversation_state->'capture'->>'wallet_id', '') is distinct from p_wallet_id::text
    or conversation_state->'capture'->>'category_id' is distinct from p_category_id::text then raise exception 'Telegram draft changed'; end if;
  if account_currency = 'COP' then
    if conversation_state->'capture'->>'currency_code' is not null
      and conversation_state->'capture'->>'currency_code' is distinct from 'COP' then
      raise exception 'Telegram draft changed';
    end if;
    resolved_cop_rate := 1;
    resolved_cop_rate_date := p_occurred_at;
    resolved_cop_rate_source := 'cop';
  else
    if p_source_cop_rate is null or p_source_cop_rate <= 0 or p_source_cop_rate_date is null
      or p_source_cop_rate_source is null or p_source_cop_rate_source not in ('frankfurter_reference', 'manual') then
      raise exception 'A COP reference rate is required for this Telegram income';
    end if;
    if conversation_state->'capture'->>'currency_code' is distinct from account_currency
      or conversation_state->'capture'->>'source_cop_rate' is null
      or (conversation_state->'capture'->>'source_cop_rate')::numeric <> p_source_cop_rate
      or conversation_state->'capture'->>'source_cop_rate_date' is distinct from p_source_cop_rate_date::text
      or conversation_state->'capture'->>'source_cop_rate_source' is distinct from p_source_cop_rate_source then
      raise exception 'Telegram draft changed';
    end if;
    resolved_cop_rate := p_source_cop_rate;
    resolved_cop_rate_date := p_source_cop_rate_date;
    resolved_cop_rate_source := p_source_cop_rate_source;
  end if;
  if p_occurred_at <> (now() at time zone 'America/Bogota')::date then raise exception 'Telegram draft date expired'; end if;
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  insert into public.transactions (
    user_id, occurred_at, type, category_id, account_id, wallet_id, description, amount, source, status, submission_id,
    source_cop_rate, source_cop_rate_date, source_cop_rate_source
  )
  values (
    p_user_id, p_occurred_at, 'Ingreso', p_category_id, p_account_id, p_wallet_id, btrim(p_description), p_amount, 'telegram', 'confirmada', p_submission_id,
    resolved_cop_rate, resolved_cop_rate_date, resolved_cop_rate_source
  )
  on conflict (user_id, submission_id) where submission_id is not null do nothing returning id into inserted_id;
  perform set_config('request.jwt.claim.sub', coalesce(previous_sub, ''), true);
  if inserted_id is null then
    select transaction.id into existing_id from public.transactions as transaction where transaction.user_id = p_user_id and transaction.submission_id = p_submission_id and transaction.type = 'Ingreso' and transaction.source = 'telegram';
    if existing_id is null then raise exception 'Telegram income could not be confirmed'; end if;
    inserted_id := existing_id;
    was_already_confirmed := true;
  end if;
  update public.telegram_webhook_events as event set reply_envelope = p_reply_envelope
  where event.update_id = p_update_id and event.user_id = p_user_id and event.reply_envelope is null
    and event.processed_at is null and event.claimed_at is not null returning true into saved;
  if not coalesce(saved, false) then raise exception 'Telegram receipt could not be saved'; end if;
  delete from public.telegram_conversations as conversation where conversation.user_id = p_user_id;
  return query select inserted_id, was_already_confirmed;
end;
$$;

revoke all on function public.confirm_telegram_income_encrypted(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid, text, text, numeric, date, text) from public, anon, authenticated;

grant execute on function public.confirm_telegram_income_encrypted(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid, text, text, numeric, date, text) to service_role;
