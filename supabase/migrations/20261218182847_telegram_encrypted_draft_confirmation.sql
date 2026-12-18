-- Verify the application-encrypted draft's exact plaintext before confirmation.
-- This helper does not decrypt data and must only be called by trusted services.
create function public.verify_telegram_draft_reveal(
  p_state jsonb, p_owner uuid, p_plaintext text
)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare payload jsonb;
begin
  if p_owner is null or p_plaintext is null or octet_length(p_plaintext) > 8400
    or jsonb_typeof(p_state) is distinct from 'object'
    or p_state->>'version' is distinct from '3'
    or coalesce(p_state->>'commitment', '') !~ '^[a-f0-9]{64}$'
    or p_state->>'commitment' is distinct from encode(sha256(convert_to(p_plaintext, 'UTF8')), 'hex') then
    raise exception 'Invalid Telegram draft commitment';
  end if;
  begin
    payload := p_plaintext::jsonb;
  exception when invalid_text_representation then
    raise exception 'Invalid Telegram draft payload';
  end;
  if jsonb_typeof(payload) is distinct from 'object'
    or payload->>'owner' is distinct from p_owner::text
    or coalesce(payload->>'nonce', '') !~ '^[a-f0-9]{64}$'
    or jsonb_typeof(payload->'draft') is distinct from 'object' then
    raise exception 'Invalid Telegram draft payload';
  end if;
  return payload->'draft';
end;
$$;

revoke all on function public.verify_telegram_draft_reveal(jsonb, uuid, text) from public, anon, authenticated;
grant execute on function public.verify_telegram_draft_reveal(jsonb, uuid, text) to service_role;
