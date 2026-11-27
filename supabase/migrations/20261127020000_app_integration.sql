-- =============================================================================
-- App integration: what the web app needs on top of the initial schema.
--  1. Bootstrap super admin by confirmed e-mail (no manual SQL needed).
--  2. One creator profile per TikTok @ (duplicate sign-ups are rejected).
--  3. Atomic, idempotent video review (status + score + wallet + ledger + audit).
--  4. Admin store deletion keeps the audit trail.
-- =============================================================================

-- 1. Bootstrap admin -------------------------------------------------------------
-- The e-mail below becomes super admin automatically AFTER it is confirmed
-- (an unconfirmed sign-up with this address never gets admin powers, and
-- private.is_admin() re-checks email_confirmed_at on every request).
create or replace function private.bootstrap_admin_emails()
returns text[] language sql immutable set search_path = '' as $$
  select array['aloacaicolinas@gmail.com']::text[]
$$;

create or replace function private.handle_admin_bootstrap()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null
     and lower(new.email) = any (private.bootstrap_admin_emails()) then
    insert into public.admin_users (user_id, level)
    values (new.id, 'super_admin')
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_admin_bootstrap on auth.users;
create trigger on_auth_user_admin_bootstrap
  after insert or update of email_confirmed_at on auth.users
  for each row execute function private.handle_admin_bootstrap();

-- Accounts that already exist and are confirmed.
insert into public.admin_users (user_id, level)
select u.id, 'super_admin' from auth.users u
where u.email_confirmed_at is not null and lower(u.email) = any (private.bootstrap_admin_emails())
on conflict (user_id) do nothing;

-- 2. Unique TikTok @ ----------------------------------------------------------------
create unique index if not exists creators_tiktok_handle_unique
  on public.creators (lower(tiktok_handle))
  where tiktok_handle <> '' and tiktok_handle <> '@criador';

-- 3. Atomic video review ---------------------------------------------------------------
create or replace function public.admin_review_video(
  p_video_id uuid,
  p_decision text,
  p_quality integer,
  p_credits numeric,
  p_daily_points integer,
  p_feedback text,
  p_indicators jsonb,
  p_overall_score integer,
  p_level_id text,
  p_score_delta integer,
  p_indicator_key text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_video public.video_submissions%rowtype;
  v_creator public.creators%rowtype;
  v_credits numeric := 0;
  v_daily integer := 0;
  v_admin_email text;
begin
  if not private.is_admin() then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  if p_decision not in ('aprovado', 'reprovado', 'strike') then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;

  select * into v_video from public.video_submissions where id = p_video_id for update;
  if not found then
    raise exception 'Vídeo não encontrado.' using errcode = 'P0002';
  end if;
  if v_video.status <> 'revisao_humana' then
    raise exception 'Este vídeo já foi revisado.' using errcode = '22023';
  end if;
  select * into v_creator from public.creators where user_id = v_video.creator_id for update;
  select email into v_admin_email from auth.users where id = (select auth.uid());

  if p_decision = 'aprovado' then
    v_credits := greatest(0, least(coalesce(p_credits, 0), 10000));
    v_daily := greatest(0, least(coalesce(p_daily_points, 0), 10000));
  end if;

  update public.video_submissions
     set status = p_decision,
         quality_score = greatest(0, least(coalesce(p_quality, 0), 100)),
         credits_awarded = v_credits,
         daily_points_awarded = v_daily,
         feedback = left(coalesce(p_feedback, ''), 1000),
         reviewed_by = (select auth.uid()),
         reviewed_at = now()
   where id = p_video_id;

  if p_decision = 'aprovado' then
    update public.creators set valid_videos_total = valid_videos_total + 1 where user_id = v_video.creator_id;
    if v_credits > 0 then
      update public.creator_wallets
         set credit_balance_cc = credit_balance_cc + v_credits
       where creator_id = v_video.creator_id;
      -- idempotency_key makes a second credit for the same video impossible.
      insert into public.wallet_transactions (creator_id, kind, type, amount, description, reference_id, status, idempotency_key, created_by)
      values (v_video.creator_id, 'CC', 'video', v_credits,
              left('Vídeo aprovado · ' || coalesce(nullif(v_video.product_name, ''), 'produto'), 400),
              p_video_id::text, 'creditado', 'video-review:' || p_video_id::text, (select auth.uid()));
    end if;
  elsif p_decision = 'strike' then
    update public.creators set strikes = least(strikes + 1, 100) where user_id = v_video.creator_id;
  end if;

  update public.creator_scores
     set overall_score = greatest(0, least(coalesce(p_overall_score, overall_score), 1000)),
         level_id = coalesce(nullif(p_level_id, ''), level_id),
         video_quality = greatest(0, least(coalesce((p_indicators ->> 'videoQuality')::integer, video_quality), 100)),
         consistency   = greatest(0, least(coalesce((p_indicators ->> 'consistency')::integer, consistency), 100)),
         commercial    = greatest(0, least(coalesce((p_indicators ->> 'commercial')::integer, commercial), 100)),
         compliance    = greatest(0, least(coalesce((p_indicators ->> 'compliance')::integer, compliance), 100)),
         live_quality  = greatest(0, least(coalesce((p_indicators ->> 'liveQuality')::integer, live_quality), 100))
   where creator_id = v_video.creator_id;

  insert into public.score_events (creator_id, creator_name, indicator_key, delta, reason, source)
  values (
    v_video.creator_id,
    coalesce(v_creator.name, ''),
    coalesce(nullif(p_indicator_key, ''), 'videoQuality'),
    greatest(-1000, least(coalesce(p_score_delta, 0), 1000)),
    left(case p_decision
           when 'aprovado' then 'Vídeo aprovado (' || coalesce(p_quality, 0) || '/100) · +' || v_credits || ' CC · ' || coalesce(v_video.product_name, '')
           when 'strike' then 'Strike aplicado na revisão do vídeo · ' || coalesce(p_feedback, '')
           else 'Vídeo reprovado na revisão manual · ' || coalesce(p_feedback, '')
         end, 400),
    case when p_decision = 'strike' then 'strike' else 'video' end
  );

  insert into public.admin_audit_logs (actor_id, actor_email, action, details, target_type, target_id)
  values (
    (select auth.uid()), coalesce(v_admin_email, ''),
    case p_decision when 'aprovado' then 'Vídeo aprovado (revisão manual)'
                    when 'strike' then 'Strike aplicado em vídeo'
                    else 'Vídeo reprovado (revisão manual)' end,
    left(coalesce(v_creator.name, '') || ' · ' || coalesce(v_video.product_name, '') || ' · Nota ' || coalesce(p_quality, 0) || '/100 · +' || v_credits || ' CC', 600),
    'video', p_video_id::text
  );
end;
$$;
revoke all on function public.admin_review_video(uuid, text, integer, numeric, integer, text, jsonb, integer, text, integer, text) from public, anon;
grant execute on function public.admin_review_video(uuid, text, integer, numeric, integer, text, jsonb, integer, text, integer, text) to authenticated;

-- 4. Products: allow removing a product even after videos referenced it --------------
-- (video_submissions.product_id already uses ON DELETE SET NULL.)

-- Helpful indexes for the app's default listings.
create index if not exists score_events_contestation_idx on public.score_events (contestation_status) where contestation_status = 'pendente';
create index if not exists external_operations_visible_idx on public.external_operations (creator_visible) where creator_visible;

-- 5. Products: sellers may set the video target when creating/editing their product
-- (only counters and the 15% upgrade confirmation remain admin-only).
create or replace function private.guard_products()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not private.store_is_public(new.store_id) then
      raise exception 'A loja precisa estar aprovada e ativa para cadastrar produtos.' using errcode = '42501';
    end if;
    if new.valid_videos_count <> 0 or new.upgraded_15_confirmed then
      raise exception 'Contadores de vídeos são definidos pela administração.' using errcode = '42501';
    end if;
  else
    if new.store_id <> old.store_id
       or new.valid_videos_count <> old.valid_videos_count
       or new.upgraded_15_confirmed <> old.upgraded_15_confirmed then
      raise exception 'Contadores de vídeos são definidos pela administração.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
