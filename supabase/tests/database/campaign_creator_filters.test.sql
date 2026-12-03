begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000ab', 'admin-filtro@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000e1', 'lojista-ok@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000e2', 'lojista-pendente@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000f1', 'cria-aprov@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000f2', 'cria-pend@mansory.test', now());
insert into public.admin_users (user_id, level) values ('00000000-0000-0000-0000-0000000000ab', 'super_admin');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000ab","role":"authenticated"}';
insert into public.stores (id, owner_id, name, category, tiktok_shop_url, avg_commission_pct, creator_net_commission_pct, verification_status)
values ('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1', 'Loja Aprovada', 'Beleza', 'https://shop.tiktok.com/a', 15, 12, 'Aprovada'),
       ('30000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000e2', 'Loja Pendente', 'Beleza', 'https://shop.tiktok.com/b', 15, 12, 'Em verificação pela equipe');
insert into public.creators (user_id, name, verification_status) values
  ('00000000-0000-0000-0000-0000000000f1', 'Criadora Aprovada', 'Aprovado'),
  ('00000000-0000-0000-0000-0000000000f2', 'Criador Pendente', 'Em verificação pela equipe');
insert into public.creator_private (user_id, email, whatsapp, cpf, uf, cep, street, street_number, district, city) values
  ('00000000-0000-0000-0000-0000000000f1', 'cria-aprov@mansory.test', '5511999990000', '12345678900', 'MA', '65690000', 'Rua A', '10', 'Centro', 'Colinas'),
  ('00000000-0000-0000-0000-0000000000f2', 'cria-pend@mansory.test', '5511999990001', '', 'SP', '01310100', 'Rua B', '20', 'Bela Vista', 'São Paulo');
insert into public.products (id, store_id, name, tiktok_shop_url, active)
values ('40000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1', 'Sérum Teste', 'https://shop.tiktok.com/p1', false);

set local role authenticated;

-- Lojista com loja aprovada: vê só cidade/UF de criador aprovado.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select results_eq($$ select uf, city, compliance from public.creator_filter_profiles() $$, $$ values ('MA'::text, 'Colinas'::text, 100) $$,
  'lojista aprovado vê cidade/UF e indicadores só de criadores aprovados');
select is((select count(*)::int from information_schema.routines r
            join information_schema.parameters p on p.specific_name = r.specific_name
           where r.routine_schema = 'public' and r.routine_name = 'creator_filter_profiles'
             and p.parameter_mode = 'OUT' and p.parameter_name in ('street', 'street_number', 'cep', 'whatsapp', 'cpf', 'email')), 0,
  'a função não devolve rua, número, CEP, contato nem documento');
select is((select count(*)::int from public.creator_private where user_id = '00000000-0000-0000-0000-0000000000f1'), 0,
  'lojista continua sem ler a área protegida do criador');

-- Regras de filtro gravadas no produto pelo dono.
select lives_ok($$ update public.products set active = true,
    creator_filter_rules = '{"allowedUfs":["MA","PI"],"cityQuery":"colinas","minScore":600,"minVideosPosted":2,"minFollowers":1000}'::jsonb
  where id = '40000000-0000-0000-0000-0000000000a1' $$,
  'lojista libera o produto e salva as regras da campanha');
select is((select creator_filter_rules->>'cityQuery' from public.products where id = '40000000-0000-0000-0000-0000000000a1'), 'colinas',
  'regras ficam salvas no banco');
select throws_ok($$ update public.products set creator_filter_rules = '["MA"]'::jsonb where id = '40000000-0000-0000-0000-0000000000a1' $$,
  '23514', null, 'regras precisam ser um objeto');

-- Quem não tem loja aprovada não filtra por localização.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}';
select throws_ok($$ select * from public.creator_filter_profiles() $$, '42501', null, 'lojista com loja pendente não vê localização');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}';
select throws_ok($$ select * from public.creator_filter_profiles() $$, '42501', null, 'criador não vê localização de outros criadores');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000ab","role":"authenticated"}';
select is((select count(*)::int from public.creator_filter_profiles()), 1, 'admin vê a mesma lista (só aprovados)');

reset role;
set local request.jwt.claims to '{}';
set local role anon;
select throws_ok($$ select * from public.creator_filter_profiles() $$, '42501', null, 'visitante sem conta não vê nada');

select * from finish();
rollback;
