begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Bootstrap admin only after e-mail confirmation
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000ad01', 'aloacaicolinas@gmail.com', null),
  ('00000000-0000-0000-0000-0000000000c1', 'creator1@mansory.test', now()),
  ('00000000-0000-0000-0000-0000000000c2', 'creator2@mansory.test', now());
select is((select count(*) from public.admin_users where user_id = '00000000-0000-0000-0000-00000000ad01')::int, 0,
  'e-mail de admin NÃO confirmado não vira admin');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000ad01';
select is((select level from public.admin_users where user_id = '00000000-0000-0000-0000-00000000ad01'), 'super_admin',
  'e-mail de admin confirmado vira super admin automaticamente');

-- Unique TikTok @
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select lives_ok($$ insert into public.creators (name, tiktok_handle) values ('Creator Um', '@criadora') $$, 'primeiro cadastro com o @');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select throws_ok($$ insert into public.creators (name, tiktok_handle) values ('Outra', '@CRIADORA') $$, '23505', null,
  '@ já cadastrado é recusado (sem diferenciar maiúsculas)');

-- Video review: only admin, atomic, no double credit
-- Approval is an admin action (guard trigger), so it runs as the admin.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000ad01","role":"authenticated"}';
update public.creators set verification_status = 'Aprovado' where user_id = '00000000-0000-0000-0000-0000000000c1';
reset role;
insert into public.video_submissions (id, creator_id, product_name, tiktok_url, canonical_url)
values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Sérum', 'https://www.tiktok.com/video/123', 'https://www.tiktok.com/video/123');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select throws_ok($$ select public.admin_review_video('30000000-0000-0000-0000-000000000001', 'aprovado', 90, 50, 10, 'ok', '{}'::jsonb, 600, 'ouro', 4, 'videoQuality') $$,
  '42501', null, 'creator NÃO aprova o próprio vídeo');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000ad01","role":"authenticated"}';
select lives_ok($$ select public.admin_review_video('30000000-0000-0000-0000-000000000001', 'aprovado', 90, 50, 10, 'Ótimo', '{"videoQuality":54}'::jsonb, 600, 'ouro', 4, 'videoQuality') $$,
  'admin aprova o vídeo');
select is((select credit_balance_cc from public.creator_wallets where creator_id = '00000000-0000-0000-0000-0000000000c1'), 50::numeric(14,2), 'crédito lançado na carteira');
select is((select count(*) from public.wallet_transactions where reference_id = '30000000-0000-0000-0000-000000000001')::int, 1, 'um lançamento no extrato');
select throws_ok($$ select public.admin_review_video('30000000-0000-0000-0000-000000000001', 'aprovado', 90, 50, 10, 'de novo', '{}'::jsonb, 600, 'ouro', 4, 'videoQuality') $$,
  '22023', null, 'revisar o mesmo vídeo de novo é recusado (sem crédito duplo)');
select is((select video_quality from public.creator_scores where creator_id = '00000000-0000-0000-0000-0000000000c1'), 54, 'pontuação atualizada');

select * from finish();
rollback;
