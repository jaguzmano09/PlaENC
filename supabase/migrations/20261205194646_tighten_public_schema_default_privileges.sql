-- Keep the public Data API opt-in while preserving current application access.
-- RLS continues to enforce row ownership for the existing authenticated tables.
revoke all privileges on all tables in schema public from anon;
grant select on table public.document_versions to anon;

-- These schema-level powers are not needed by application requests and bypass
-- or exceed ordinary row-level access controls.
revoke truncate, references, trigger
  on all tables in schema public
  from authenticated;

-- These tables are read-only through direct client access. Mutations use
-- owner-checked SECURITY DEFINER functions instead.
revoke insert, update, delete, truncate, references, trigger
  on table public.document_versions, public.user_document_acceptances
  from authenticated;
revoke all privileges on table public.product_events from authenticated;

-- New public tables, sequences, and functions created by postgres must receive
-- explicit grants in their migrations to prevent accidental Data API exposure.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated, service_role;
