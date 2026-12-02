begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000aa', 'admin-end@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000d1', 'cria-end@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000d2', 'outra-end@mansory.test', now());
insert into public.admin_users (user_id, level) values ('00000000-0000-0000-0000-0000000000aa', 'super_admin');

set local role authenticated;

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
insert into public.creators (user_id, name) values ('00000000-0000-0000-0000-0000000000d1', 'Criadora Endereço');
select lives_ok($$ insert into public.creator_private (user_id, email, uf, cep, street, street_number, complement, district, city)
  values ('00000000-0000-0000-0000-0000000000d1', 'cria-end@mansory.test', 'SP', '01310100', 'Avenida Paulista', '1578', 'Apto 12', 'Bela Vista', 'São Paulo') $$,
  'criador grava o próprio endereço completo');
select throws_ok($$ update public.creator_private set cep = '0131-01' where user_id = '00000000-0000-0000-0000-0000000000d1' $$,
  '23514', null, 'CEP fora do formato é recusado pelo banco');
select throws_ok($$ update public.creator_private set street = repeat('x', 161) where user_id = '00000000-0000-0000-0000-0000000000d1' $$,
  '23514', null, 'rua longa demais é recusada');
select is((select city from public.creator_private where user_id = '00000000-0000-0000-0000-0000000000d1'), 'São Paulo',
  'criador lê o próprio endereço');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}';
select is((select count(*)::int from public.creator_private where user_id = '00000000-0000-0000-0000-0000000000d1'), 0,
  'outro usuário não vê o endereço (PII)');
select is((select count(*)::int from public.creator_private where cep = '01310100'), 0,
  'nem buscando pelo CEP');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000aa","role":"authenticated"}';
select is((select street || ', ' || street_number from public.creator_private where user_id = '00000000-0000-0000-0000-0000000000d1'),
  'Avenida Paulista, 1578', 'admin vê o endereço para envio de amostras');

select * from finish();
rollback;
