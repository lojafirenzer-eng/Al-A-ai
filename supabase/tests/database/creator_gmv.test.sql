begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Fixtures: admin, seller with a store, two approved creators and one pending creator.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a9', 'admin-gmv@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000b9', 'seller-gmv@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000c1', 'ana-gmv@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000c2', 'bia-gmv@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000c3', 'caio-gmv@mansory.test', now());
insert into public.admin_users (user_id, level) values ('00000000-0000-0000-0000-0000000000a9', 'super_admin');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9","role":"authenticated"}';
insert into public.stores (id, owner_id, name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct)
values ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b9', 'Loja Teste GMV', 'Beleza', 'https://shop.tiktok.com/gmv', 15, 12);
insert into public.creators (user_id, name, tiktok_handle, verification_status) values
  ('00000000-0000-0000-0000-0000000000c1', 'Ana Teste', '@anateste', 'Aprovado'),
  ('00000000-0000-0000-0000-0000000000c2', 'Bia Teste', '@biateste', 'Aprovado');
insert into public.video_submissions (creator_id, tiktok_url, canonical_url, status) values
  ('00000000-0000-0000-0000-0000000000c1', 'https://www.tiktok.com/@anateste/video/7300000000000000001', 'https://www.tiktok.com/@anateste/video/7300000000000000001', 'aprovado'),
  ('00000000-0000-0000-0000-0000000000c1', 'https://www.tiktok.com/@anateste/video/7300000000000000002', 'https://www.tiktok.com/@anateste/video/7300000000000000002', 'aprovado'),
  ('00000000-0000-0000-0000-0000000000c2', 'https://www.tiktok.com/@biateste/video/7300000000000000003', 'https://www.tiktok.com/@biateste/video/7300000000000000003', 'aprovado'),
  ('00000000-0000-0000-0000-0000000000c2', 'https://www.tiktok.com/@biateste/video/7300000000000000004', 'https://www.tiktok.com/@biateste/video/7300000000000000004', 'revisao_humana');
-- Two readings of video 1 (the latest counts), organic + ad of video 3 the same day (no double count).
insert into public.video_metrics (store_id, tiktok_video_id, kind, period, collected_on, source, gmv_brl, orders) values
  ('20000000-0000-0000-0000-0000000000f1', '7300000000000000001', 'organic', '28d', current_date - 2, 'tiktok_seller_center_local', 100, 2),
  ('20000000-0000-0000-0000-0000000000f1', '7300000000000000001', 'organic', '28d', current_date,     'tiktok_seller_center_local', 300, 6),
  ('20000000-0000-0000-0000-0000000000f1', '7300000000000000002', 'organic', '28d', current_date,     'tiktok_seller_center_local', 200, 4),
  ('20000000-0000-0000-0000-0000000000f1', '7300000000000000003', 'organic', '28d', current_date,     'tiktok_seller_center_local', 900, 9),
  ('20000000-0000-0000-0000-0000000000f1', '7300000000000000003', 'ad',      '28d', current_date,     'tiktok_seller_center_local', 400, 4),
  ('20000000-0000-0000-0000-0000000000f1', '7300000000000000004', 'organic', '28d', current_date,     'tiktok_seller_center_local', 5000, 50),
  ('20000000-0000-0000-0000-0000000000f1', '7300000000000000009', 'organic', '28d', current_date,     'tiktok_seller_center_local', 700, 7);

set local role authenticated;

-- Live access: off by default, only the admin unlocks.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is((select live_access from public.creators where user_id = '00000000-0000-0000-0000-0000000000c1'), false,
  'transmissões ao vivo começam bloqueadas');
select throws_ok($$ update public.creators set live_access = true where user_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '42501', null, 'criador não libera a própria transmissão');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}';
select throws_ok($$ insert into public.creators (user_id, name, live_access) values ('00000000-0000-0000-0000-0000000000c3', 'Caio Teste', true) $$,
  '42501', null, 'criador não nasce com transmissão liberada');
select lives_ok($$ insert into public.creators (user_id, name) values ('00000000-0000-0000-0000-0000000000c3', 'Caio Teste') $$,
  'cadastro normal continua funcionando');
select lives_ok($$ update public.creators set niches = '{beleza}' where user_id = '00000000-0000-0000-0000-0000000000c3' $$,
  'criador ainda edita o próprio perfil');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9","role":"authenticated"}';
select lives_ok($$ update public.creators set live_access = true where user_id = '00000000-0000-0000-0000-0000000000c2' $$,
  'admin libera para um criador específico');
select is((select live_access from public.creators where user_id = '00000000-0000-0000-0000-0000000000c2'), true,
  'liberação gravada');

-- Ranking by GMV.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select results_eq($$ select name, gmv_brl::numeric, orders::bigint, videos from public.creator_gmv_ranking('28d', 10) $$,
  $$ values ('Bia Teste'::text, 900::numeric, 9::bigint, 1), ('Ana Teste'::text, 500::numeric, 8::bigint, 2) $$,
  'ranking soma o GMV mais recente dos vídeos aprovados de cada criador, sem dobrar orgânico+anúncio');
select is((select is_me from public.creator_gmv_ranking('28d', 10) where name = 'Ana Teste'), true,
  'ranking marca o próprio criador');
select is((select count(*)::int from public.creator_gmv_ranking('7d', 10)), 0,
  'sem leitura do período, ranking vazio (nada inventado)');
select throws_ok($$ select * from public.creator_gmv_ranking('1d', 10) $$, '22023', null, 'período inválido é recusado');

-- Top-selling videos.
select is((select tiktok_video_id from public.top_selling_videos('28d', 3) limit 1), '7300000000000000004',
  'vitrine ordena pelo GMV do vídeo');
select is((select creator_name from public.top_selling_videos('28d', 10) where tiktok_video_id = '7300000000000000004'), null,
  'vídeo ainda em revisão não mostra autor');
select is((select creator_name || '|' || video_url from public.top_selling_videos('28d', 10) where tiktok_video_id = '7300000000000000003'),
  'Bia Teste|https://www.tiktok.com/@biateste/video/7300000000000000003',
  'vídeo aprovado mostra autor e link enviado');

reset role;
set local request.jwt.claims to '{}';
set local role anon;
select throws_ok($$ select * from public.creator_gmv_ranking('28d', 10) $$, '42501', null, 'visitante sem conta não vê ranking');

select * from finish();
rollback;
