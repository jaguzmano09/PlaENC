-- Add atomic, service-role-only primitives for private WhatsApp number linking.

create unique index whatsapp_link_challenges_code_hash_uidx
  on public.whatsapp_link_challenges(code_hash);

create or replace function public.create_whatsapp_link_challenge(
  p_user_id uuid,
  p_code_hash text,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created boolean := false;
begin
  if p_user_id is null or p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$'
    or p_expires_at is null or p_expires_at <= now()
    or p_expires_at > now() + interval '11 minutes' then
    return false;
  end if;

  insert into public.whatsapp_link_challenges as challenge (
    user_id, code_hash, created_at, expires_at, attempts
  ) values (
    p_user_id, p_code_hash, now(), p_expires_at, 0
  )
  on conflict (user_id) do update
    set code_hash = excluded.code_hash,
        created_at = excluded.created_at,
        expires_at = excluded.expires_at,
        attempts = 0
    where challenge.created_at <= now() - interval '1 minute'
  returning true into created;

  return coalesce(created, false);
end;
$$;

create or replace function public.record_whatsapp_link_attempt(p_sender_hash text)
returns table (allowed boolean, attempts integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_attempts integer;
begin
  if p_sender_hash is null or p_sender_hash !~ '^[a-f0-9]{64}$' then
    return query select false, 5;
    return;
  end if;

  insert into public.whatsapp_link_attempts as link_attempt (
    sender_hash, window_started_at, attempts, expires_at
  ) values (
    p_sender_hash, now(), 1, now() + interval '1 hour'
  )
  on conflict (sender_hash) do update
    set window_started_at = case when link_attempt.expires_at <= now() then now() else link_attempt.window_started_at end,
        attempts = case when link_attempt.expires_at <= now() then 1 else link_attempt.attempts + 1 end,
        expires_at = case when link_attempt.expires_at <= now() then now() + interval '1 hour' else link_attempt.expires_at end
    where link_attempt.expires_at <= now() or link_attempt.attempts < 5
  returning link_attempt.attempts into current_attempts;

  if current_attempts is null then
    select link_attempt.attempts into current_attempts
    from public.whatsapp_link_attempts as link_attempt
    where link_attempt.sender_hash = p_sender_hash;
    return query select false, coalesce(current_attempts, 5);
  else
    return query select true, current_attempts;
  end if;
end;
$$;

create or replace function public.consume_whatsapp_link_challenge(
  p_code_hash text,
  p_sender_hash text,
  p_provider_message_id text
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  challenge_user_id uuid;
begin
  if p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$'
    or p_sender_hash is null or p_sender_hash !~ '^[a-f0-9]{64}$'
    or p_provider_message_id is null or length(p_provider_message_id) not between 1 and 200 then
    return 'invalid';
  end if;

  select challenge.user_id into challenge_user_id
  from public.whatsapp_link_challenges as challenge
  where challenge.code_hash = p_code_hash
    and challenge.expires_at > now()
    and challenge.attempts < 5
  for update;

  if challenge_user_id is null then
    return 'invalid';
  end if;

  if exists (
    select 1 from public.whatsapp_connections as connection
    where connection.sender_hash = p_sender_hash
      and connection.user_id <> challenge_user_id
  ) then
    return 'sender_in_use';
  end if;

  if exists (
    select 1 from public.whatsapp_connections as connection
    where connection.user_id = challenge_user_id
      and connection.sender_hash <> p_sender_hash
  ) then
    return 'account_already_linked';
  end if;

  insert into public.whatsapp_connections (user_id, sender_hash)
  values (challenge_user_id, p_sender_hash)
  on conflict (user_id) do nothing;

  if not exists (
    select 1 from public.whatsapp_connections as connection
    where connection.user_id = challenge_user_id
      and connection.sender_hash = p_sender_hash
  ) then
    return 'sender_in_use';
  end if;

  delete from public.whatsapp_link_challenges as challenge
  where challenge.user_id = challenge_user_id;

  delete from public.whatsapp_link_attempts as link_attempt
  where link_attempt.sender_hash = p_sender_hash;

  update public.whatsapp_webhook_events as webhook_event
  set user_id = challenge_user_id, processed_at = now()
  where webhook_event.provider_message_id = p_provider_message_id;

  return 'linked';
end;
$$;

create or replace function public.unlink_whatsapp_number(p_user_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  linked_sender_hash text;
begin
  if p_user_id is null then
    return false;
  end if;

  select connection.sender_hash into linked_sender_hash
  from public.whatsapp_connections as connection
  where connection.user_id = p_user_id
  for update;

  delete from public.whatsapp_conversations as conversation where conversation.user_id = p_user_id;
  delete from public.whatsapp_link_challenges as challenge where challenge.user_id = p_user_id;
  delete from public.whatsapp_webhook_events as event where event.user_id = p_user_id;
  if linked_sender_hash is not null then
    delete from public.whatsapp_link_attempts as link_attempt
    where link_attempt.sender_hash = linked_sender_hash;
  end if;
  delete from public.whatsapp_connections as connection where connection.user_id = p_user_id;

  return true;
end;
$$;

revoke all on function public.create_whatsapp_link_challenge(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.record_whatsapp_link_attempt(text) from public, anon, authenticated;
revoke all on function public.consume_whatsapp_link_challenge(text, text, text) from public, anon, authenticated;
revoke all on function public.unlink_whatsapp_number(uuid) from public, anon, authenticated;
grant execute on function public.create_whatsapp_link_challenge(uuid, text, timestamptz) to service_role;
grant execute on function public.record_whatsapp_link_attempt(text) to service_role;
grant execute on function public.consume_whatsapp_link_challenge(text, text, text) to service_role;
grant execute on function public.unlink_whatsapp_number(uuid) to service_role;
