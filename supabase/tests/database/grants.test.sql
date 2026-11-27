begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
select ok(has_table_privilege('authenticated', 'public.creators', 'INSERT'), 'authenticated pode chegar à tabela creators (RLS decide a linha)');
select ok(has_table_privilege('authenticated', 'public.creator_private', 'SELECT'), 'authenticated pode chegar a creator_private (RLS: só dono/admin)');
select ok(has_sequence_privilege('authenticated', 'public.analytics_events_id_seq', 'USAGE'), 'eventos de analytics podem ser gravados');
select ok(has_table_privilege('anon', 'public.platform_config', 'SELECT'), 'visitante lê a configuração pública da comunidade');
select * from finish();
rollback;
