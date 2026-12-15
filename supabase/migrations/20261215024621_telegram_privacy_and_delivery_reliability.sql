-- Keep Telegram disabled until the privacy notice and product controls are ready.
-- Store webhook reply retries only as authenticated ciphertext and expire them after seven days.
alter table public.telegram_webhook_events
  add column reply_envelope text,
  add constraint telegram_webhook_reply_envelope_size
    check (reply_envelope is null or octet_length(reply_envelope) <= 12000);

create or replace function public.consume_telegram_link_challenge(
  p_code_hash text, p_chat_hash text, p_update_id bigint
)
returns text
language plpgsql security invoker set search_path = '' as $$
declare challenge_user_id uuid; challenge_consent_version text;
begin
  if p_code_hash !~ '^[a-f0-9]{64}$' or p_chat_hash !~ '^[a-f0-9]{64}$' or p_update_id < 0 then return 'invalid'; end if;
  if not exists (select 1 from public.telegram_webhook_events as event where event.update_id = p_update_id and event.claimed_at is not null and event.processed_at is null) then return 'event_unavailable'; end if;
  select challenge.user_id, challenge.consent_version into challenge_user_id, challenge_consent_version
    from public.telegram_link_challenges as challenge where challenge.code_hash = p_code_hash and challenge.expires_at > now() for update;
  if challenge_user_id is null then return 'invalid'; end if;
  if exists (select 1 from public.telegram_connections as connection where connection.chat_hash = p_chat_hash and connection.user_id <> challenge_user_id) then return 'chat_in_use'; end if;
  if exists (select 1 from public.telegram_connections as connection where connection.user_id = challenge_user_id and connection.chat_hash <> p_chat_hash) then return 'account_already_linked'; end if;
  insert into public.telegram_connections (user_id, chat_hash, consented_at, consent_version)
    values (challenge_user_id, p_chat_hash, now(), challenge_consent_version)
    on conflict (user_id) do update set chat_hash = excluded.chat_hash, linked_at = now(), consented_at = now(), consent_version = excluded.consent_version;
  delete from public.telegram_link_challenges as challenge where challenge.user_id = challenge_user_id;
  delete from public.telegram_link_attempts as attempt where attempt.chat_hash = p_chat_hash;
  update public.telegram_webhook_events as event set user_id = challenge_user_id where event.update_id = p_update_id and event.processed_at is null;
  return 'linked';
end;
$$;

create or replace function public.save_telegram_webhook_reply(
  p_update_id bigint, p_user_id uuid, p_conversation_state jsonb,
  p_conversation_expires_at timestamptz, p_reply_envelope text
)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare saved boolean := false;
begin
  if p_update_id < 0 or p_reply_envelope is null or length(p_reply_envelope) not between 40 and 12000 then return false; end if;
  if (p_conversation_state is null) <> (p_conversation_expires_at is null) then return false; end if;
  if p_conversation_state is not null and (
    p_user_id is null or jsonb_typeof(p_conversation_state) <> 'object'
    or octet_length(p_conversation_state::text) > 12000
    or p_conversation_expires_at <= now()
    or p_conversation_expires_at > now() + interval '31 minutes'
  ) then return false; end if;

  update public.telegram_webhook_events as event set reply_envelope = p_reply_envelope
  where event.update_id = p_update_id and event.user_id is not distinct from p_user_id
    and event.claimed_at is not null and event.processed_at is null and event.reply_envelope is null
  returning true into saved;
  if not coalesce(saved, false) then return false; end if;

  if p_user_id is not null then
    if p_conversation_state is null then
      delete from public.telegram_conversations as conversation where conversation.user_id = p_user_id;
    else
      insert into public.telegram_conversations (user_id, state, updated_at, expires_at)
      values (p_user_id, p_conversation_state, now(), p_conversation_expires_at)
      on conflict (user_id) do update set state = excluded.state, updated_at = excluded.updated_at, expires_at = excluded.expires_at;
    end if;
  end if;
  return true;
end;
$$;

drop function public.confirm_telegram_expense(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid);
create function public.confirm_telegram_expense(
  p_user_id uuid, p_chat_hash text, p_update_id bigint, p_submission_id uuid,
  p_occurred_at date, p_amount numeric, p_description text,
  p_account_id uuid, p_wallet_id uuid, p_category_id uuid, p_reply_envelope text
)
returns table(transaction_id uuid, already_confirmed boolean)
language plpgsql security invoker set search_path = '' as $$
declare conversation_state jsonb; existing_id uuid; inserted_id uuid; saved boolean; was_already_confirmed boolean := false;
begin
  if p_user_id is null or p_chat_hash !~ '^[a-f0-9]{64}$' or p_update_id < 0 or p_submission_id is null
    or p_occurred_at is null or p_amount is null or p_amount <= 0 or p_amount <> trunc(p_amount)
    or p_description is null or length(btrim(p_description)) not between 1 and 2000
    or p_account_id is null or p_category_id is null
    or p_reply_envelope is null or length(p_reply_envelope) not between 40 and 12000 then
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
  if conversation_state->'capture'->>'stage' is distinct from 'awaiting_confirmation'
    or conversation_state->>'submission_id' is distinct from p_submission_id::text
    or conversation_state->'capture'->>'occurred_at' is distinct from p_occurred_at::text
    or (conversation_state->'capture'->>'amount')::numeric <> p_amount
    or conversation_state->'capture'->>'description' is distinct from p_description
    or conversation_state->'capture'->>'account_id' is distinct from p_account_id::text
    or nullif(conversation_state->'capture'->>'wallet_id', '') is distinct from p_wallet_id::text
    or conversation_state->'capture'->>'category_id' is distinct from p_category_id::text then raise exception 'Telegram draft changed'; end if;
  if p_occurred_at <> (now() at time zone 'America/Bogota')::date then raise exception 'Telegram draft date expired'; end if;
  insert into public.transactions (user_id, occurred_at, type, category_id, account_id, wallet_id, description, amount, source, status, submission_id)
  values (p_user_id, p_occurred_at, 'Gasto', p_category_id, p_account_id, p_wallet_id, btrim(p_description), p_amount, 'telegram', 'confirmada', p_submission_id)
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

create or replace function public.unlink_telegram_chat(p_user_id uuid)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare linked_chat_hash text;
begin
  if p_user_id is null then return false; end if;
  select connection.chat_hash into linked_chat_hash from public.telegram_connections as connection where connection.user_id = p_user_id for update;
  delete from public.telegram_conversations where user_id = p_user_id;
  delete from public.telegram_link_challenges where user_id = p_user_id;
  delete from public.telegram_webhook_events where user_id = p_user_id;
  delete from public.telegram_link_attempts where chat_hash = linked_chat_hash;
  delete from public.telegram_connections where user_id = p_user_id;
  return true;
end;
$$;

create or replace function public.cleanup_expired_telegram_data()
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.telegram_conversations where expires_at <= now();
  delete from public.telegram_link_challenges where expires_at <= now();
  delete from public.telegram_link_attempts where expires_at <= now();
  delete from public.telegram_webhook_events where expires_at <= now();
end;
$$;

revoke all on function public.save_telegram_webhook_reply(bigint, uuid, jsonb, timestamptz, text) from public, anon, authenticated;
revoke all on function public.confirm_telegram_expense(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.cleanup_expired_telegram_data() from public, anon, authenticated;
grant execute on function public.save_telegram_webhook_reply(bigint, uuid, jsonb, timestamptz, text) to service_role;
grant execute on function public.confirm_telegram_expense(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid, text) to service_role;
grant execute on function public.cleanup_expired_telegram_data() to service_role;

do $schedule$
declare v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'telegram-expired-data-cleanup';
  if v_job_id is not null then perform cron.unschedule(v_job_id); end if;
  perform cron.schedule('telegram-expired-data-cleanup', '10 * * * *', 'select public.cleanup_expired_telegram_data()');
end;
$schedule$;
