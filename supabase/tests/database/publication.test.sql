begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a8', 'admin-pub@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000b8', 'seller-pub@mansory.test', now());
insert into public.admin_users (user_id, level) values ('00000000-0000-0000-0000-0000000000a8', 'super_admin');
insert into public.stores (id, owner_id, name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct)
values ('20000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b8', 'Lemon Caps', 'Beleza', 'https://shop.tiktok.com/lc', 15, 12);
insert into public.store_browser_profiles (store_id, adspower_profile_id) values ('20000000-0000-0000-0000-0000000000e1', 'k1abc23');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
insert into public.external_operations (id, owner_id, store_id, operation_type, reference_title)
values ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b8', '20000000-0000-0000-0000-0000000000e1', 'comissao', 'Black Friday');
insert into public.commission_campaigns (id, operation_id, owner_id, store_id, campaign_name, collaboration_mode, desired_commission_pct)
values ('61000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b8', '20000000-0000-0000-0000-0000000000e1', 'Black Friday', 'Target Collaboration', 20),
       ('61000000-0000-0000-0000-000000000002', null, '00000000-0000-0000-0000-0000000000b8', '20000000-0000-0000-0000-0000000000e1', 'Natal', 'Target Collaboration', 15);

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
  values ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000000e1', 'colaboracao_direcionada', 'commission_campaign', '61000000-0000-0000-0000-000000000001') $$,
  'admin cria tarefa em loja com aceite e perfil');
select throws_ok($$ insert into public.tiktok_publication_jobs (store_id, flow, reference_type, reference_id)
  values ('20000000-0000-0000-0000-0000000000e1', 'colaboracao_direcionada', 'commission_campaign', gen_random_uuid()) $$,
  '42501', null, 'tarefa exige campanha existente da própria loja');
select throws_ok($$ update public.tiktok_publication_jobs set status = 'concluida' where id = '50000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'na_fila não pula para concluida');
update public.tiktok_publication_jobs set status = 'preenchendo', brief = '{"comissao_pct": 20}' where id = '50000000-0000-0000-0000-000000000001';
select ok((select reference_fingerprint <> '' from public.tiktok_publication_jobs where id = '50000000-0000-0000-0000-000000000001'),
  'ao preencher, o banco anota a versão da campanha');
update public.tiktok_publication_jobs set status = 'aguardando_aprovacao' where id = '50000000-0000-0000-0000-000000000001';
select throws_ok($$ update public.tiktok_publication_jobs set brief = '{"comissao_pct": 30}' where id = '50000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'o conteúdo preenchido não muda depois do preenchimento');
select throws_ok($$ update public.tiktok_publication_jobs set status = 'publicando' where id = '50000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'publicar exige aprovação registrada');
select lives_ok($$ update public.tiktok_publication_jobs set status = 'publicando', approved_by = '00000000-0000-0000-0000-0000000000a8' where id = '50000000-0000-0000-0000-000000000001' $$,
  'admin aprova e publica');
update public.tiktok_publication_jobs set status = 'concluida', result_link = 'https://affiliate.tiktok.com/x', result_external_id = 'TC123' where id = '50000000-0000-0000-0000-000000000001';
select is((select confirmation_source from public.commission_campaigns where id = '61000000-0000-0000-0000-000000000001'), 'mansory_agent',
  'campanha do lojista confirmada pelo agente ao concluir');
select is((select official_link || '|' || external_id from public.commission_campaigns where id = '61000000-0000-0000-0000-000000000001'), 'https://affiliate.tiktok.com/x|TC123',
  'link e ID da colaboração vêm do resultado da tarefa');
select is((select confirmation_source || '|' || jsonb_array_length(history) from public.external_operations where id = '60000000-0000-0000-0000-000000000001'), 'mansory_agent|1',
  'operação externa recebe a confirmação e uma linha no histórico');
select throws_ok($$ update public.tiktok_publication_jobs set status = 'preenchendo' where id = '50000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'tarefa concluída não muda');
-- Campanha alterada pelo lojista depois do preenchimento: publicar é recusado.
insert into public.tiktok_publication_jobs (id, store_id, flow, reference_type, reference_id)
  values ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-0000000000e1', 'colaboracao_direcionada', 'commission_campaign', '61000000-0000-0000-0000-000000000002');
update public.tiktok_publication_jobs set status = 'preenchendo', brief = '{"comissao_pct": 15}' where id = '50000000-0000-0000-0000-000000000002';
update public.tiktok_publication_jobs set status = 'aguardando_aprovacao' where id = '50000000-0000-0000-0000-000000000002';
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}';
update public.commission_campaigns set desired_commission_pct = 25 where id = '61000000-0000-0000-0000-000000000002';
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}';
select throws_ok($$ update public.tiktok_publication_jobs set status = 'publicando', approved_by = '00000000-0000-0000-0000-0000000000a8' where id = '50000000-0000-0000-0000-000000000002' $$,
  '42501', null, 'campanha mudou depois do preenchimento: publicação recusada');
select lives_ok($$ update public.tiktok_publication_jobs set status = 'recusada', rejection_reason = 'campanha mudou' where id = '50000000-0000-0000-0000-000000000002' $$,
  'admin pode recusar e começar de novo');
select throws_ok($$ insert into public.tiktok_publication_jobs (store_id, flow, reference_type, reference_id)
  values ('20000000-0000-0000-0000-0000000000e1', 'colaboracao_direcionada', 'commission_campaign', '61000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'campanha já publicada não ganha segunda tarefa');
select lives_ok($$ insert into public.tiktok_publication_jobs (store_id, flow, reference_type, reference_id)
  values ('20000000-0000-0000-0000-0000000000e1', 'colaboracao_direcionada', 'commission_campaign', '61000000-0000-0000-0000-000000000002') $$,
  'depois de recusada, a campanha pode ter nova tarefa');
select throws_ok($$ insert into public.tiktok_publication_steps (job_id, n, phase, action, evidence_path)
  values ('50000000-0000-0000-0000-000000000001', 99, 'publicar', '{"tipo":"clicar"}', '') $$,
  '23514', null, 'passo sem print não é aceito');
select throws_ok($$ update public.external_operations set official_link = 'https://x.test' where id = '60000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'admin continua sem editar a operação do lojista à mão');
select throws_ok($$ update public.tiktok_publication_steps set phase = 'publicar' $$, '42501', null, 'passos não podem ser alterados');

select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'commission_campaigns_confirmation_source_check') like '%mansory_agent%',
  'campanha aceita confirmação pelo agente da Mansory');
select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'external_operations_confirmation_source_check') like '%mansory_agent%',
  'operação externa aceita confirmação pelo agente da Mansory');
select * from finish();
rollback;
