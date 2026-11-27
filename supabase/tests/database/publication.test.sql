begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a8', 'admin-pub@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000b8', 'seller-pub@mansory.test', now());
insert into public.admin_users (user_id, level) values ('00000000-0000-0000-0000-0000000000a8', 'super_admin');
insert into public.stores (id, owner_id, name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct)
values ('20000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b8', 'Lemon Caps', 'Beleza', 'https://shop.tiktok.com/lc', 15, 12);
insert into public.store_browser_profiles (store_id, adspower_profile_id) values ('20000000-0000-0000-0000-0000000000e1', 'k1abc23');

set local role authenticated;

-- Consent: only the store owner.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}';
select throws_ok($$ update public.stores set automation_consent_at = now(), automation_consent_by = '00000000-0000-0000-0000-0000000000a8' where id = '20000000-0000-0000-0000-0000000000e1' $$,
  '42501', null, 'admin NÃO dá o aceite pelo lojista');
select throws_ok($$ insert into public.tiktok_publication_jobs (store_id, flow, reference_type, reference_id)
  values ('20000000-0000-0000-0000-0000000000e1', 'cupom_vendedor', 'official_coupon', gen_random_uuid()) $$,
  '42501', null, 'sem aceite do lojista a tarefa não é criada');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
select lives_ok($$ update public.stores set automation_consent_at = now(), automation_consent_by = '00000000-0000-0000-0000-0000000000b8' where id = '20000000-0000-0000-0000-0000000000e1' $$,
  'dono da loja dá o aceite');
select is((select count(*) from public.tiktok_publication_jobs)::int, 0, 'lojista não vê tarefas');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}';
select lives_ok($$ insert into public.tiktok_publication_jobs (id, store_id, flow, reference_type, reference_id)
  values ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000000e1', 'colaboracao_direcionada', 'commission_campaign', gen_random_uuid()) $$,
  'admin cria tarefa em loja com aceite e perfil');
select throws_ok($$ update public.tiktok_publication_jobs set status = 'concluida' where id = '50000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'na_fila não pula para concluida');
update public.tiktok_publication_jobs set status = 'preenchendo' where id = '50000000-0000-0000-0000-000000000001';
update public.tiktok_publication_jobs set status = 'aguardando_aprovacao' where id = '50000000-0000-0000-0000-000000000001';
select throws_ok($$ update public.tiktok_publication_jobs set status = 'publicando' where id = '50000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'publicar exige aprovação registrada');
select lives_ok($$ update public.tiktok_publication_jobs set status = 'publicando', approved_by = '00000000-0000-0000-0000-0000000000a8' where id = '50000000-0000-0000-0000-000000000001' $$,
  'admin aprova e publica');
update public.tiktok_publication_jobs set status = 'concluida', result_link = 'https://affiliate.tiktok.com/x' where id = '50000000-0000-0000-0000-000000000001';
select throws_ok($$ update public.tiktok_publication_jobs set status = 'preenchendo' where id = '50000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'tarefa concluída não muda');
select throws_ok($$ update public.tiktok_publication_steps set phase = 'publicar' $$, '42501', null, 'passos não podem ser alterados');

select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'commission_campaigns_confirmation_source_check') like '%mansory_agent%',
  'campanha aceita confirmação pelo agente da Mansory');
select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'external_operations_confirmation_source_check') like '%mansory_agent%',
  'operação externa aceita confirmação pelo agente da Mansory');
select * from finish();
rollback;
