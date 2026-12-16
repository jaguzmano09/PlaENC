-- Telegram Mini App account linking.
-- The Mini App receives signed initData from Telegram and sends it to the server.
-- Once verified, the server exchanges the one-time startapp token for the chat hash.

create or replace function public.link_telegram_account_by_token(p_token_hash text, p_chat_hash text)
returns text
language plpgsql security invoker set search_path = '' as $$
declare challenge_user_id uuid; challenge_consent_version text;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'
    or p_chat_hash is null or p_chat_hash !~ '^[a-f0-9]{64}$' then return 'invalid'; end if;
  select challenge.user_id, challenge.consent_version into challenge_user_id, challenge_consent_version
    from public.telegram_link_challenges as challenge
    where challenge.code_hash = p_token_hash and challenge.expires_at > now()
    for update;
  if challenge_user_id is null then return 'invalid'; end if;
  if exists (select 1 from public.telegram_connections as connection
    where connection.chat_hash = p_chat_hash and connection.user_id <> challenge_user_id) then return 'chat_in_use'; end if;
  if exists (select 1 from public.telegram_connections as connection
    where connection.user_id = challenge_user_id and connection.chat_hash <> p_chat_hash) then return 'account_already_linked'; end if;
  insert into public.telegram_connections (user_id, chat_hash, consented_at, consent_version)
    values (challenge_user_id, p_chat_hash, now(), challenge_consent_version)
  on conflict (user_id) do update set chat_hash = excluded.chat_hash, linked_at = now(),
    consented_at = now(), consent_version = excluded.consent_version;
  delete from public.telegram_link_challenges as challenge where challenge.user_id = challenge_user_id;
  delete from public.telegram_link_attempts as attempt where attempt.chat_hash = p_chat_hash;
  return 'linked';
end;
$$;

revoke all on function public.link_telegram_account_by_token(text, text) from public, anon, authenticated;
grant execute on function public.link_telegram_account_by_token(text, text) to service_role;
