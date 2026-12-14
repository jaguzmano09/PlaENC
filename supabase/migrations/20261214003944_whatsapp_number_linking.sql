-- Private WhatsApp identity, short-lived conversation, and quota primitives.
-- No member-facing Data API role can access these rows directly.

create table public.whatsapp_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sender_hash text not null unique check (sender_hash ~ '^[a-f0-9]{64}$'),
  linked_at timestamptz not null default now()
);

create table public.whatsapp_link_challenges (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null check (code_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts smallint not null default 0 check (attempts between 0 and 5),
  check (expires_at > created_at)
);

create table public.whatsapp_link_attempts (
  sender_hash text primary key check (sender_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null default now(),
  attempts smallint not null default 0 check (attempts between 0 and 5),
  expires_at timestamptz not null
);

create table public.whatsapp_conversations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 12000),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table public.whatsapp_webhook_events (
  provider_message_id text primary key check (length(provider_message_id) between 1 and 200),
  user_id uuid references auth.users(id) on delete cascade,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create table public.whatsapp_monthly_usage (
  phone_number_id text not null check (phone_number_id ~ '^[0-9]{1,40}$'),
  month_start date not null check (extract(day from month_start) = 1),
  messages_sent smallint not null default 0 check (messages_sent between 0 and 950),
  warning_sent boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (phone_number_id, month_start)
);

create index whatsapp_conversations_expiry_idx on public.whatsapp_conversations(expires_at);
create index whatsapp_webhook_events_expiry_idx on public.whatsapp_webhook_events(expires_at);
create index whatsapp_link_attempts_expiry_idx on public.whatsapp_link_attempts(expires_at);

alter table public.whatsapp_connections enable row level security;
alter table public.whatsapp_link_challenges enable row level security;
alter table public.whatsapp_link_attempts enable row level security;
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_webhook_events enable row level security;
alter table public.whatsapp_monthly_usage enable row level security;

revoke all on public.whatsapp_connections, public.whatsapp_link_challenges,
  public.whatsapp_link_attempts, public.whatsapp_conversations,
  public.whatsapp_webhook_events, public.whatsapp_monthly_usage
from public, anon, authenticated;

grant select, insert, update, delete on public.whatsapp_connections,
  public.whatsapp_link_challenges, public.whatsapp_link_attempts,
  public.whatsapp_conversations, public.whatsapp_webhook_events,
  public.whatsapp_monthly_usage to service_role;

-- Reserve the outbound message slot before sending. The update is atomic, so
-- concurrent webhook jobs cannot exceed 950 messages for a sender/month.
create or replace function public.reserve_whatsapp_outbound_message(
  p_phone_number_id text,
  p_month_start date
)
returns table (allowed boolean, messages_sent integer, warning_due boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  reserved_count integer;
begin
  if p_phone_number_id is null or p_phone_number_id !~ '^[0-9]{1,40}$'
    or p_month_start is null or extract(day from p_month_start) <> 1 then
    raise exception 'Invalid WhatsApp quota key';
  end if;

  insert into public.whatsapp_monthly_usage (phone_number_id, month_start)
  values (p_phone_number_id, p_month_start)
  on conflict (phone_number_id, month_start) do nothing;

  update public.whatsapp_monthly_usage as usage
  set messages_sent = usage.messages_sent + 1,
      warning_sent = usage.warning_sent or usage.messages_sent + 1 = 900,
      updated_at = now()
  where usage.phone_number_id = p_phone_number_id
    and usage.month_start = p_month_start
    and usage.messages_sent < 950
  returning usage.messages_sent into reserved_count;

  if reserved_count is null then
    return query select false, 950, false;
  else
    return query select true, reserved_count, reserved_count = 900;
  end if;
end;
$$;

revoke all on function public.reserve_whatsapp_outbound_message(text, date) from public, anon, authenticated;
grant execute on function public.reserve_whatsapp_outbound_message(text, date) to service_role;
