-- Telegram Login Widget linking.
-- The user proves Telegram ownership with a payload signed by Telegram, so no code is
-- typed into the chat. Consent is recorded first and consumed by the link call.

create or replace function public.record_telegram_consent(
  p_user_id uuid, p_code_hash text, p_consent_version text, p_expires_at timestamptz
)
returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if p_user_id is null or p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$'
    or p_consent_version is null or length(p_consent_version) not between 1 and 40
    or p_expires_at is null or p_expires_at <= now()
    or p_expires_at > now() + interval '16 minutes' then
    return false;
  end if;
  insert into public.telegram_link_challenges as challenge (user_id, code_hash, consent_version, created_at, expires_at)
  values (p_user_id, p_code_hash, p_consent_version, now(), p_expires_at)
  on conflict (user_id) do update set code_hash = excluded.code_hash,
    consent_version = excluded.consent_version, created_at = excluded.created_at, expires_at = excluded.expires_at;
  return true;
end;
$$;

create or replace function public.link_telegram_account(p_user_id uuid, p_chat_hash text)
returns text
language plpgsql security invoker set search_path = '' as $$
declare challenge_consent text;
begin
  if p_user_id is null or p_chat_hash !~ '^[a-f0-9]{64}$' then return 'invalid'; end if;
  select challenge.consent_version into challenge_consent
    from public.telegram_link_challenges as challenge
    where challenge.user_id = p_user_id and challenge.expires_at > now()
    for update;
  if challenge_consent is null then return 'no_consent'; end if;
  if exists (select 1 from public.telegram_connections as connection
    where connection.chat_hash = p_chat_hash and connection.user_id <> p_user_id) then return 'chat_in_use'; end if;
  insert into public.telegram_connections (user_id, chat_hash, consented_at, consent_version)
    values (p_user_id, p_chat_hash, now(), challenge_consent)
  on conflict (user_id) do update set chat_hash = excluded.chat_hash, linked_at = now(),
    consented_at = now(), consent_version = excluded.consent_version;
  delete from public.telegram_link_challenges as challenge where challenge.user_id = p_user_id;
  delete from public.telegram_link_attempts as attempt where attempt.chat_hash = p_chat_hash;
  return 'linked';
end;
$$;

revoke all on function public.record_telegram_consent(uuid, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.link_telegram_account(uuid, text) from public, anon, authenticated;
grant execute on function public.record_telegram_consent(uuid, text, text, timestamptz) to service_role;
grant execute on function public.link_telegram_account(uuid, text) to service_role;
