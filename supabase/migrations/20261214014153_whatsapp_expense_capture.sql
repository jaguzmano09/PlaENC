-- Webhook event leases avoid concurrent processing of the same provider event.
alter table public.whatsapp_webhook_events
  add column if not exists claimed_at timestamptz;

create or replace function public.claim_whatsapp_webhook_event(p_provider_message_id text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  claimed boolean;
begin
  update public.whatsapp_webhook_events as event
  set claimed_at = now()
  where event.provider_message_id = p_provider_message_id
    and event.processed_at is null
    and (event.claimed_at is null or event.claimed_at < now() - interval '3 minutes')
  returning true into claimed;
  return coalesce(claimed, false);
end;
$$;

create or replace function public.confirm_whatsapp_expense(
  p_user_id uuid,
  p_sender_hash text,
  p_provider_message_id text,
  p_submission_id uuid,
  p_occurred_at date,
  p_amount numeric,
  p_description text,
  p_account_id uuid,
  p_wallet_id uuid,
  p_category_id uuid
)
returns table(transaction_id uuid, already_confirmed boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  conversation_state jsonb;
  existing_id uuid;
  inserted_id uuid;
begin
  if p_user_id is null or p_sender_hash is null or p_sender_hash !~ '^[a-f0-9]{64}$'
    or p_provider_message_id is null or length(p_provider_message_id) not between 1 and 200
    or p_submission_id is null or p_occurred_at is null or p_amount is null
    or p_amount <= 0 or p_amount <> trunc(p_amount)
    or p_description is null or length(btrim(p_description)) not between 1 and 2000
    or p_account_id is null or p_category_id is null then
    raise exception 'Invalid WhatsApp expense confirmation';
  end if;

  perform 1 from public.whatsapp_connections as connection
  where connection.user_id = p_user_id and connection.sender_hash = p_sender_hash
  for update;
  if not found then raise exception 'WhatsApp connection is unavailable'; end if;

  if not exists (
    select 1 from public.whatsapp_webhook_events as event
    where event.provider_message_id = p_provider_message_id and event.user_id = p_user_id
      and event.processed_at is null and event.claimed_at is not null
  ) then raise exception 'WhatsApp event is unavailable'; end if;

  select conversation.state into conversation_state
  from public.whatsapp_conversations as conversation
  where conversation.user_id = p_user_id and conversation.expires_at > now()
  for update;
  if not found then
    select transaction.id into existing_id from public.transactions as transaction
    where transaction.user_id = p_user_id and transaction.submission_id = p_submission_id;
    if existing_id is not null then return query select existing_id, true; return; end if;
    raise exception 'WhatsApp draft expired';
  end if;

  if jsonb_typeof(conversation_state->'capture') is distinct from 'object'
    or conversation_state->'capture'->>'stage' is distinct from 'awaiting_confirmation'
    or conversation_state->>'submission_id' is distinct from p_submission_id::text
    or conversation_state->'capture'->>'occurred_at' is distinct from p_occurred_at::text
    or (conversation_state->'capture'->>'amount')::numeric <> p_amount
    or conversation_state->'capture'->>'description' is distinct from p_description
    or conversation_state->'capture'->>'account_id' is distinct from p_account_id::text
    or nullif(conversation_state->'capture'->>'wallet_id', '') is distinct from p_wallet_id::text
    or conversation_state->'capture'->>'category_id' is distinct from p_category_id::text then
    raise exception 'WhatsApp draft changed';
  end if;

  if p_occurred_at <> (now() at time zone 'America/Bogota')::date then
    raise exception 'WhatsApp draft date expired';
  end if;

  insert into public.transactions (
    user_id, occurred_at, type, category_id, account_id, wallet_id,
    description, amount, source, status, submission_id
  ) values (
    p_user_id, p_occurred_at, 'Gasto', p_category_id, p_account_id, p_wallet_id,
    btrim(p_description), p_amount, 'whatsapp', 'confirmada', p_submission_id
  )
  on conflict (user_id, submission_id) where submission_id is not null do nothing
  returning id into inserted_id;

  if inserted_id is null then
    select transaction.id into existing_id from public.transactions as transaction
    where transaction.user_id = p_user_id and transaction.submission_id = p_submission_id;
    if existing_id is null then raise exception 'WhatsApp expense could not be confirmed'; end if;
    delete from public.whatsapp_conversations as conversation where conversation.user_id = p_user_id;
    return query select existing_id, true;
    return;
  end if;

  delete from public.whatsapp_conversations as conversation where conversation.user_id = p_user_id;
  return query select inserted_id, false;
end;
$$;

revoke all on function public.claim_whatsapp_webhook_event(text) from public, anon, authenticated;
revoke all on function public.confirm_whatsapp_expense(uuid, text, text, uuid, date, numeric, text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_whatsapp_webhook_event(text) to service_role;
grant execute on function public.confirm_whatsapp_expense(uuid, text, text, uuid, date, numeric, text, uuid, uuid, uuid) to service_role;
