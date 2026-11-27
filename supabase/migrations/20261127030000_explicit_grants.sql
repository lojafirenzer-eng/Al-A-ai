-- Explicit Data API grants (Supabase guidance: tables created with SQL may not be
-- exposed to the API automatically on newer projects). Additive and idempotent.
-- Who sees/changes which ROW is still decided by RLS + private.guard_* triggers;
-- these grants only let the "authenticated" role reach the tables at all.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- Visitors (not signed in) only read the public community config.
grant select on public.platform_config to anon;
