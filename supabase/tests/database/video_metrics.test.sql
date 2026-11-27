begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000aa', 'admin@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'seller1@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000b2', 'seller2@mansory.test', now());
insert into public.admin_users (user_id, level) values ('00000000-0000-0000-0000-0000000000aa', 'super_admin');
insert into public.stores (id, owner_id, name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'Loja Um', 'Beleza', 'https://shop.tiktok.com/l1', 15, 12);

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select lives_ok($$ insert into public.video_metrics (store_id, tiktok_video_id, period, collected_on, source, gmv_brl, orders, views, metrics)
  values ('20000000-0000-0000-0000-000000000001', '7300000000000000001', '28d', '2026-11-27', 'tiktok_seller_center_local', 10.5, 2, 900, '{"video_vv": 900}') $$,
  'seller importa métrica da própria loja');
select throws_ok($$ insert into public.video_metrics (store_id, tiktok_video_id, period, collected_on, source)
  values ('20000000-0000-0000-0000-000000000001', '7300000000000000001', '28d', '2026-11-27', 'tiktok_seller_center_local') $$,
  '23505', null, 'mesma leitura não duplica');
select throws_ok($$ insert into public.video_metrics (store_id, tiktok_video_id, period, collected_on, source, metrics)
  values ('20000000-0000-0000-0000-000000000001', '7300000000000000002', '28d', '2026-11-27', 'tiktok_seller_center_local', '{"creator_handle": "@pessoa"}') $$,
  '23514', null, 'metrics só aceita números (sem texto/dado pessoal)');
select throws_ok($$ insert into public.video_metrics (store_id, tiktok_video_id, period, collected_on, source)
  values ('20000000-0000-0000-0000-000000000001', 'abc', '28d', '2026-11-27', 'manual') $$,
  '23514', null, 'ID de vídeo inválido é recusado');
select throws_ok($$ insert into public.video_metrics (store_id, tiktok_video_id, period, collected_on, source)
  values ('20000000-0000-0000-0000-000000000001', '7300000000000000003', '28d', '2026-11-27', 'tiktok_partner_api') $$,
  '42501', null, 'seller NÃO grava como se fosse a API oficial');
select throws_ok($$ insert into public.video_metrics (store_id, tiktok_video_id, period, collected_on, source)
  values (null, '7300000000000000004', '28d', '2026-11-27', 'manual') $$,
  '42501', null, 'seller NÃO importa sem loja');
select is((select count(*) from public.top_videos())::int, 1, 'seller vê o ranking da própria loja');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is((select count(*) from public.video_metrics)::int, 0, 'outro seller NÃO vê métricas alheias');
select throws_ok($$ insert into public.video_metrics (store_id, tiktok_video_id, period, collected_on, source)
  values ('20000000-0000-0000-0000-000000000001', '7300000000000000005', '28d', '2026-11-27', 'manual') $$,
  '42501', null, 'outro seller NÃO importa para loja alheia');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000aa","role":"authenticated"}';
select lives_ok($$ insert into public.video_metrics (store_id, tiktok_video_id, period, collected_on, source, gmv_brl)
  values (null, '7300000000000000009', '28d', '2026-11-27', 'manual', 99) $$, 'admin importa sem loja vinculada');
select is((select count(*) from public.top_videos())::int, 2, 'admin vê o ranking completo');

select * from finish();
rollback;
