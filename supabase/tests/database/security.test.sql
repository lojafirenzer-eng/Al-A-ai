-- RLS + business-rule tests. Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@mansory.test',   now(), '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'creator1@mansory.test', now(), '{"full_name":"Creator Um"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'creator2@mansory.test', now(), '{}'),
  ('00000000-0000-0000-0000-0000000000s1', 'seller1@mansory.test',  now(), '{}'),
  ('00000000-0000-0000-0000-0000000000s2', 'seller2@mansory.test',  now(), '{}'),
  ('00000000-0000-0000-0000-0000000000f0', 'fake-admin@mansory.test', null, '{}');
insert into public.admin_users (user_id, level) values
  ('00000000-0000-0000-0000-00000000000a', 'super_admin'),
  ('00000000-0000-0000-0000-0000000000f0', 'admin');  -- unconfirmed e-mail: must NOT be admin

select is((select count(*) from public.profiles)::int, 6, 'perfil criado automaticamente para cada usuário');

-- ---------------------------------------------------------------- creators
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';

select lives_ok($$ insert into public.creators (name) values ('Creator Um') $$, 'creator cria o próprio perfil');
select throws_ok(
  $$ insert into public.creators (user_id, name) values ('00000000-0000-0000-0000-0000000000c2', 'Falso') $$,
  '42501', null, 'NÃO cria perfil em nome de outro');
select throws_ok(
  $$ update public.creators set verification_status = 'Aprovado' $$,
  '42501', null, 'creator NÃO se autoaprova');
select throws_ok(
  $$ update public.creators set gmv_total_brl = 999999 $$,
  '42501', null, 'creator NÃO altera o próprio GMV');
select lives_ok($$ update public.creators set followers = 1200 $$, 'creator edita dados permitidos');
select is((select count(*) from public.creator_wallets)::int, 1, 'carteira criada pelo banco');
update public.creator_wallets set credit_balance_cc = 99999;  -- no UPDATE policy for owners: 0 rows
select is((select credit_balance_cc from public.creator_wallets), 0::numeric(14,2), 'creator NÃO altera o próprio saldo');
select throws_ok(
  $$ insert into public.video_submissions (tiktok_url, canonical_url) values ('https://www.tiktok.com/video/1', 'https://www.tiktok.com/video/1') $$,
  '42501', null, 'creator não aprovado NÃO envia vídeo');

-- ---------------------------------------------------------------- stores
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000s1","role":"authenticated"}';
select lives_ok($$
  insert into public.stores (id, name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct)
  values ('10000000-0000-0000-0000-000000000001', 'Loja Um', 'Beleza', 'https://shop.tiktok.com/loja1', 15, 12) $$,
  'seller cria loja com padrão (3% / starter)');
select throws_ok($$
  insert into public.stores (name, category, tiktok_shop_url, avg_commission_pct, agency_fee_pct, creator_net_commission_pct)
  values ('Loja Hack', 'Beleza', 'https://shop.tiktok.com/x', 15, 0, 15) $$,
  '42501', null, 'seller NÃO cria loja com taxa 0%');
select throws_ok($$
  insert into public.stores (name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct, plan_id)
  values ('Loja Pro', 'Beleza', 'https://shop.tiktok.com/y', 15, 12, 'pro') $$,
  '42501', null, 'seller NÃO cria loja já no plano pro');
select throws_ok($$
  insert into public.stores (name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct)
  values ('Loja Split', 'Beleza', 'https://shop.tiktok.com/z', 15, 14) $$,
  '23514', null, 'creator NÃO recebe mais que (comissão - taxa)');
select throws_ok($$ update public.stores set agency_fee_pct = 0, creator_net_commission_pct = 15 $$,
  '42501', null, 'seller NÃO altera a taxa da Mansory');
select throws_ok($$ update public.stores set verification_status = 'Aprovada', active = true $$,
  '42501', null, 'seller NÃO aprova a própria loja');
select lives_ok($$ update public.stores set avg_commission_pct = 20, creator_net_commission_pct = 17 $$,
  'seller ajusta comissão mantendo a divisão');
select lives_ok($$ insert into public.store_private (store_id, cnpj) values ('10000000-0000-0000-0000-000000000001', '12345678000199') $$,
  'seller grava CNPJ da própria loja');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000s2","role":"authenticated"}';
select is((select count(*) from public.stores)::int, 0, 'outro seller NÃO vê loja em triagem');
select is((select count(*) from public.store_private)::int, 0, 'outro seller NÃO vê CNPJ alheio');
update public.stores set name = 'Invadida' where id = '10000000-0000-0000-0000-000000000001';
reset role;
select is((select name from public.stores where id = '10000000-0000-0000-0000-000000000001'), 'Loja Um', 'outro seller NÃO altera loja alheia');

-- ---------------------------------------------------------------- admin
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f0","role":"authenticated"}';
select is((select count(*) from public.store_private)::int, 0, 'admin com e-mail não confirmado NÃO tem poder de admin');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select lives_ok($$ update public.stores set agency_fee_pct = 5, creator_net_commission_pct = 10, plan_id = 'pro',
  verification_status = 'Aprovada', active = true $$, 'admin define taxa, plano e aprovação');
select lives_ok($$ insert into public.wallet_transactions (creator_id, kind, type, amount, description, status, idempotency_key)
  values ('00000000-0000-0000-0000-0000000000c1', 'CC', 'video', 10, 'Bônus de teste', 'creditado', 'reward:video:abc123') $$,
  'admin lança crédito');
select throws_ok($$ insert into public.wallet_transactions (creator_id, kind, type, amount, description, status, idempotency_key)
  values ('00000000-0000-0000-0000-0000000000c1', 'CC', 'video', 10, 'Bônus de teste', 'creditado', 'reward:video:abc123') $$,
  '23505', null, 'premiação duplicada é recusada (idempotência)');
select lives_ok($$ insert into public.admin_audit_logs (actor_email, action, details)
  values ('admin@mansory.test', 'Teste', 'Registro de teste') $$, 'admin registra auditoria');
reset role;
-- Even the database owner cannot rewrite history (triggers, not only RLS).
select throws_ok($$ update public.wallet_transactions set amount = 1000 $$, '42501', null, 'extrato é imutável');
select throws_ok($$ delete from public.admin_audit_logs $$, '42501', null, 'auditoria não pode ser apagada');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

-- ---------------------------------------------------------------- blocking
select lives_ok($$ insert into public.account_status (user_id, status, reason, updated_by)
  values ('00000000-0000-0000-0000-0000000000s1', 'blocked', 'Teste de bloqueio', '00000000-0000-0000-0000-00000000000a') $$,
  'admin bloqueia conta');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000s1","role":"authenticated"}';
select is((select count(*) from public.stores)::int, 0, 'conta bloqueada não lê lojas');
select is((select count(*) from public.store_private)::int, 0, 'conta bloqueada perde acesso aos próprios dados privados');
select is((select status from public.account_status), 'blocked', 'bloqueado vê o próprio status (tela de bloqueio)');
update public.account_status set status = 'active';  -- no policy: 0 rows

-- ---------------------------------------------------------------- analytics
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select lives_ok($$ insert into public.analytics_events (session_id, name, surface, entity_type, entity_id)
  values ('aaaaaaaaaaaaaaaaaaaaaaaa', 'session_started', 'creator', '', '') $$, 'usuário registra evento válido');
select throws_ok($$ insert into public.analytics_events (session_id, name, surface)
  values ('aaaaaaaaaaaaaaaaaaaaaaaa', 'session_started', 'creator') $$, '23505', null, 'session_started duplicado é recusado');
select throws_ok($$ insert into public.analytics_events (user_id, session_id, name, surface)
  values ('00000000-0000-0000-0000-0000000000c2', 'bbbbbbbbbbbbbbbbbbbbbbbb', 'logout', 'creator') $$, '42501', null, 'NÃO registra evento em nome de outro');
select throws_ok($$ insert into public.analytics_events (session_id, name, surface, page)
  values ('bbbbbbbbbbbbbbbbbbbbbbbb', 'dashboard_viewed', 'creator', 'texto livre com espaço') $$, '23514', null, 'NÃO aceita texto livre');
select is((select count(*) from public.analytics_events)::int, 0, 'usuário não lê eventos');
select lives_ok($$ select public.touch_user_activity('creator') $$, 'registra atividade');
select lives_ok($$ select public.touch_user_activity('creator') $$, 'segunda chamada imediata não infla');
select is((select sessions_count from public.user_activity), 1, 'contagem de sessões continua 1');
select throws_ok($$ select public.admin_usage_metrics() $$, '42501', null, 'métricas só para admin');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select is((select (public.admin_usage_metrics() ->> 'creators')::int), 1, 'admin vê métricas reais');
reset role;
select is((select status from public.account_status where user_id = '00000000-0000-0000-0000-0000000000s1'), 'blocked', 'bloqueado NÃO se desbloqueia');

select * from finish();
rollback;
