-- Telegram is the active messaging channel. Keep WhatsApp tables intact as historical data.
alter type public.transaction_source add value if not exists 'telegram';

create table public.telegram_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_hash text not null unique check (chat_hash ~ '^[a-f0-9]{64}$'),
  linked_at timestamptz not null default now(),
  consented_at timestamptz not null,
  consent_version text not null
);

create table public.telegram_link_challenges (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[a-f0-9]{64}$'),
  consent_version text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create table public.telegram_link_attempts (
  chat_hash text primary key check (chat_hash ~ '^[a-f0-9]{64}$'),
  attempts smallint not null default 0 check (attempts between 0 and 5),
  expires_at timestamptz not null
);

create table public.telegram_conversations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 12000),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table public.telegram_webhook_events (
  update_id bigint primary key check (update_id >= 0),
  user_id uuid references auth.users(id) on delete cascade,
  claimed_at timestamptz,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index telegram_conversations_expiry_idx on public.telegram_conversations(expires_at);
create index telegram_webhook_events_expiry_idx on public.telegram_webhook_events(expires_at);
create index telegram_link_attempts_expiry_idx on public.telegram_link_attempts(expires_at);

alter table public.telegram_connections enable row level security;
alter table public.telegram_link_challenges enable row level security;
alter table public.telegram_link_attempts enable row level security;
alter table public.telegram_conversations enable row level security;
alter table public.telegram_webhook_events enable row level security;

revoke all on public.telegram_connections, public.telegram_link_challenges,
  public.telegram_link_attempts, public.telegram_conversations,
  public.telegram_webhook_events from public, anon, authenticated;
grant select, insert, update, delete on public.telegram_connections,
  public.telegram_link_challenges, public.telegram_link_attempts,
  public.telegram_conversations, public.telegram_webhook_events to service_role;

create or replace function public.create_telegram_link_challenge(
  p_user_id uuid, p_code_hash text, p_expires_at timestamptz, p_consent_version text
)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare created boolean := false;
begin
  if p_user_id is null or p_code_hash !~ '^[a-f0-9]{64}$' or p_expires_at <= now()
    or p_expires_at > now() + interval '11 minutes'
    or p_consent_version is null or length(p_consent_version) not between 1 and 40 then
    return false;
  end if;
  insert into public.telegram_link_challenges as challenge (user_id, code_hash, consent_version, created_at, expires_at)
  values (p_user_id, p_code_hash, p_consent_version, now(), p_expires_at)
  on conflict (user_id) do update set code_hash = excluded.code_hash,
    consent_version = excluded.consent_version, created_at = excluded.created_at, expires_at = excluded.expires_at
  where challenge.created_at <= now() - interval '1 minute'
  returning true into created;
  return coalesce(created, false);
end;
$$;

create or replace function public.record_telegram_link_attempt(p_chat_hash text)
returns table (allowed boolean, attempts integer)
language plpgsql security invoker set search_path = '' as $$
declare current_attempts integer;
begin
  if p_chat_hash is null or p_chat_hash !~ '^[a-f0-9]{64}$' then return query select false, 5; return; end if;
  insert into public.telegram_link_attempts as attempt (chat_hash, attempts, expires_at)
  values (p_chat_hash, 1, now() + interval '1 hour')
  on conflict (chat_hash) do update set attempts = case when attempt.expires_at <= now() then 1 else attempt.attempts + 1 end,
    expires_at = case when attempt.expires_at <= now() then now() + interval '1 hour' else attempt.expires_at end
  where attempt.expires_at <= now() or attempt.attempts < 5
  returning telegram_link_attempts.attempts into current_attempts;
  if current_attempts is null then
    select attempt.attempts into current_attempts from public.telegram_link_attempts as attempt where attempt.chat_hash = p_chat_hash;
    return query select false, coalesce(current_attempts, 5);
  else return query select true, current_attempts; end if;
end;
$$;

create or replace function public.consume_telegram_link_challenge(p_code_hash text, p_chat_hash text, p_update_id bigint)
returns text
language plpgsql security invoker set search_path = '' as $$
declare challenge_user_id uuid; challenge_consent_version text;
begin
  if p_code_hash !~ '^[a-f0-9]{64}$' or p_chat_hash !~ '^[a-f0-9]{64}$' or p_update_id < 0 then return 'invalid'; end if;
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
  update public.telegram_webhook_events as event set user_id = challenge_user_id, processed_at = now() where event.update_id = p_update_id;
  return 'linked';
end;
$$;

create or replace function public.claim_telegram_webhook_event(p_update_id bigint)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare claimed boolean;
begin
  update public.telegram_webhook_events as event set claimed_at = now()
  where event.update_id = p_update_id and event.processed_at is null
    and (event.claimed_at is null or event.claimed_at < now() - interval '3 minutes')
  returning true into claimed;
  return coalesce(claimed, false);
end;
$$;

create or replace function public.confirm_telegram_expense(
  p_user_id uuid, p_chat_hash text, p_update_id bigint, p_submission_id uuid,
  p_occurred_at date, p_amount numeric, p_description text,
  p_account_id uuid, p_wallet_id uuid, p_category_id uuid
)
returns table(transaction_id uuid, already_confirmed boolean)
language plpgsql security invoker set search_path = '' as $$
declare conversation_state jsonb; existing_id uuid; inserted_id uuid;
begin
  if p_user_id is null or p_chat_hash !~ '^[a-f0-9]{64}$' or p_update_id < 0 or p_submission_id is null
    or p_occurred_at is null or p_amount is null or p_amount <= 0 or p_amount <> trunc(p_amount)
    or p_description is null or length(btrim(p_description)) not between 1 and 2000
    or p_account_id is null or p_category_id is null then raise exception 'Invalid Telegram expense confirmation'; end if;
  perform 1 from public.telegram_connections as connection where connection.user_id = p_user_id and connection.chat_hash = p_chat_hash for update;
  if not found then raise exception 'Telegram connection is unavailable'; end if;
  if not exists (select 1 from public.telegram_webhook_events as event where event.update_id = p_update_id
    and event.user_id = p_user_id and event.processed_at is null and event.claimed_at is not null) then raise exception 'Telegram event is unavailable'; end if;
  select conversation.state into conversation_state from public.telegram_conversations as conversation
    where conversation.user_id = p_user_id and conversation.expires_at > now() for update;
  if not found then
    select transaction.id into existing_id from public.transactions as transaction where transaction.user_id = p_user_id and transaction.submission_id = p_submission_id;
    if existing_id is not null then return query select existing_id, true; return; end if;
    raise exception 'Telegram draft expired';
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
    delete from public.telegram_conversations as conversation where conversation.user_id = p_user_id;
    return query select existing_id, true; return;
  end if;
  delete from public.telegram_conversations as conversation where conversation.user_id = p_user_id;
  return query select inserted_id, false;
end;
$$;

create or replace function public.unlink_telegram_chat(p_user_id uuid)
returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if p_user_id is null then return false; end if;
  delete from public.telegram_conversations where user_id = p_user_id;
  delete from public.telegram_link_challenges where user_id = p_user_id;
  delete from public.telegram_webhook_events where user_id = p_user_id;
  delete from public.telegram_connections where user_id = p_user_id;
  return true;
end;
$$;

revoke all on function public.create_telegram_link_challenge(uuid, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.record_telegram_link_attempt(text) from public, anon, authenticated;
revoke all on function public.consume_telegram_link_challenge(text, text, bigint) from public, anon, authenticated;
revoke all on function public.claim_telegram_webhook_event(bigint) from public, anon, authenticated;
revoke all on function public.confirm_telegram_expense(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.unlink_telegram_chat(uuid) from public, anon, authenticated;
grant execute on function public.create_telegram_link_challenge(uuid, text, timestamptz, text) to service_role;
grant execute on function public.record_telegram_link_attempt(text) to service_role;
grant execute on function public.consume_telegram_link_challenge(text, text, bigint) to service_role;
grant execute on function public.claim_telegram_webhook_event(bigint) to service_role;
grant execute on function public.confirm_telegram_expense(uuid, text, bigint, uuid, date, numeric, text, uuid, uuid, uuid) to service_role;
grant execute on function public.unlink_telegram_chat(uuid) to service_role;
