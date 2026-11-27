begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a9', 'admin-int@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000c9', 'creator-int@mansory.test', now());
insert into public.admin_users (user_id, level) values ('00000000-0000-0000-0000-0000000000a9', 'super_admin');
insert into public.stores (id, owner_id, name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct)
values ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c9', 'Lemon Caps', 'Beleza', 'https://shop.tiktok.com/lc', 15, 12);

-- The Storage service is not started in CI (see migration note): check the bucket only when it exists
-- (dynamic SQL so the missing table is not resolved at parse time).
create function pg_temp.check_bucket() returns setof text language plpgsql as $f$
begin
  if to_regclass('storage.buckets') is null then
    return next skip('storage não iniciado neste ambiente', 1);
  else
    return query execute $q$ select is((select public from storage.buckets where id = 'intelligence-evidence'), false, 'bucket de evidências é privado') $q$;
  end if;
end;
$f$;
select * from pg_temp.check_bucket();

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9","role":"authenticated"}';
select lives_ok($$ insert into public.store_browser_profiles (store_id, adspower_profile_id, profile_label)
  values ('20000000-0000-0000-0000-0000000000f1', 'k1abc23', 'Lemon 01') $$, 'admin liga perfil AdsPower à loja');
select throws_ok($$ insert into public.store_browser_profiles (store_id, adspower_profile_id)
  values ('20000000-0000-0000-0000-0000000000f1', '../x') $$, '23514', null, 'perfil com formato inválido é recusado');
select lives_ok($$ insert into public.intelligence_captures (id, store_id, adspower_profile_id, page, status, confidence, extracted)
  values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000000f1', 'k1abc23', 'produtos', 'ok', 0.9, '{"tabelas": []}') $$,
  'admin grava captura');
select throws_ok($$ insert into public.intelligence_captures (store_id, adspower_profile_id, page, status)
  values ('20000000-0000-0000-0000-0000000000f1', 'k1abc23', 'pedidos', 'ok') $$, '23514', null, 'página fora da lista é recusada');
select throws_ok($$ update public.intelligence_captures set status = 'erro' where id = '40000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'captura não pode ser alterada');

-- Dono da loja (não admin) não vê perfis nem grava capturas.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c9","role":"authenticated"}';
select is((select count(*) from public.store_browser_profiles)::int, 0, 'não admin não vê perfis AdsPower');
select throws_ok($$ insert into public.intelligence_captures (store_id, adspower_profile_id, page, status)
  values ('20000000-0000-0000-0000-0000000000f1', 'k1abc23', 'produtos', 'ok') $$, '42501', null, 'não admin não grava captura');

select * from finish();
rollback;
