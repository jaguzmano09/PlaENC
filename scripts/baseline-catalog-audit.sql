-- Run only against an explicitly selected database. Catalog metadata only.
BEGIN READ ONLY;
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY 1;
SELECT table_name, column_name, ordinal_position, data_type, is_nullable
FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position;
SELECT tablename, policyname, permissive, roles, cmd
FROM pg_policies WHERE schemaname='public' ORDER BY 1,2;
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
 p.prosecdef, has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig,array[]::text[])) s WHERE s LIKE 'search_path=%') AS explicit_search_path
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' ORDER BY 1,2;
SELECT c.relname, t.tgname, pn.nspname AS function_schema, p.proname
FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_proc p ON p.oid=t.tgfoid
JOIN pg_namespace pn ON pn.oid=p.pronamespace
WHERE NOT t.tgisinternal AND (n.nspname='public' OR (n.nspname IN ('auth','storage') AND pn.nspname='public')) ORDER BY 1,2;
SELECT tablename,indexname FROM pg_indexes WHERE schemaname='public' ORDER BY 1,2;
ROLLBACK;
