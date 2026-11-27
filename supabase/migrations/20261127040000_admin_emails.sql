-- Admin e-mails of the platform (decision of 2026-11-27): the owner uses the
-- accounts lojafirenzer@gmail.com and lojafirezer@gmail.com (the previous
-- aloacaicolinas@gmail.com cannot enable 2-step verification). Additive and
-- idempotent: redefines the list and promotes already-confirmed accounts.
create or replace function private.bootstrap_admin_emails()
returns text[] language sql immutable set search_path = '' as $$
  select array['lojafirenzer@gmail.com', 'lojafirezer@gmail.com']::text[]
$$;

insert into public.admin_users (user_id, level)
select u.id, 'super_admin' from auth.users u
where u.email_confirmed_at is not null and lower(u.email) = any (private.bootstrap_admin_emails())
on conflict (user_id) do nothing;
