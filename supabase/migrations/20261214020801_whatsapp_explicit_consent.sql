-- Record a versioned, explicit WhatsApp expense-capture authorization.
-- Existing grants remain linked but cannot process expenses until the member
-- confirms the current notice in authenticated settings.

alter table public.whatsapp_connections
  add column if not exists consented_at timestamptz,
  add column if not exists consent_version text;

alter table public.whatsapp_link_challenges
  add column if not exists consent_version text;

drop function if exists public.create_whatsapp_link_challenge(uuid, text, timestamptz);

create or replace function public.create_whatsapp_link_challenge(
  p_user_id uuid,
  p_code_hash text,
  p_expires_at timestamptz,
  p_consent_version text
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
    or p_expires_at > now() + interval '11 minutes'
    or p_consent_version is distinct from '2026-12-13.3' then
    return false;
  end if;

  insert into public.whatsapp_link_challenges as challenge (
    user_id, code_hash, created_at, expires_at, attempts, consent_version
  ) values (
    p_user_id, p_code_hash, now(), p_expires_at, 0, p_consent_version
  )
  on conflict (user_id) do update
    set code_hash = excluded.code_hash,
        created_at = excluded.created_at,
        expires_at = excluded.expires_at,
        attempts = 0,
        consent_version = excluded.consent_version
    where challenge.created_at <= now() - interval '1 minute'
  returning true into created;

  return coalesce(created, false);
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
  challenge_consent_version text;
begin
  if p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$'
    or p_sender_hash is null or p_sender_hash !~ '^[a-f0-9]{64}$'
    or p_provider_message_id is null or length(p_provider_message_id) not between 1 and 200 then
    return 'invalid';
  end if;

  select challenge.user_id, challenge.consent_version
  into challenge_user_id, challenge_consent_version
  from public.whatsapp_link_challenges as challenge
  where challenge.code_hash = p_code_hash
    and challenge.expires_at > now()
    and challenge.attempts < 5
  for update;

  if challenge_user_id is null then return 'invalid'; end if;
  if challenge_consent_version is distinct from '2026-12-13.3' then return 'consent_required'; end if;

  if exists (
    select 1 from public.whatsapp_connections as connection
    where connection.sender_hash = p_sender_hash and connection.user_id <> challenge_user_id
  ) then return 'sender_in_use'; end if;

  if exists (
    select 1 from public.whatsapp_connections as connection
    where connection.user_id = challenge_user_id and connection.sender_hash <> p_sender_hash
  ) then return 'account_already_linked'; end if;

  insert into public.whatsapp_connections (user_id, sender_hash, consented_at, consent_version)
  values (challenge_user_id, p_sender_hash, now(), challenge_consent_version)
  on conflict (user_id) do nothing;

  if not exists (
    select 1 from public.whatsapp_connections as connection
    where connection.user_id = challenge_user_id and connection.sender_hash = p_sender_hash
  ) then return 'sender_in_use'; end if;

  delete from public.whatsapp_link_challenges as challenge where challenge.user_id = challenge_user_id;
  delete from public.whatsapp_link_attempts as link_attempt where link_attempt.sender_hash = p_sender_hash;

  update public.whatsapp_webhook_events as webhook_event
  set user_id = challenge_user_id, processed_at = now()
  where webhook_event.provider_message_id = p_provider_message_id;

  return 'linked';
end;
$$;

revoke all on function public.create_whatsapp_link_challenge(uuid, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.create_whatsapp_link_challenge(uuid, text, timestamptz, text) to service_role;
revoke all on function public.consume_whatsapp_link_challenge(text, text, text) from public, anon, authenticated;
grant execute on function public.consume_whatsapp_link_challenge(text, text, text) to service_role;

update public.document_versions
set is_active = false
where document_key = 'privacy' and is_active;

insert into public.document_versions (document_key, version, public_path, is_active)
values ('privacy', '2026-12-13.3', '/privacidad', true);
