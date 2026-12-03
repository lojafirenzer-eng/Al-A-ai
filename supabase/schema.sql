-- =============================================================================
-- Mansory — schema completo do Supabase (GERADO; não edite à mão)
-- Fonte: supabase/migrations/*.sql  ·  Gerar de novo: node scripts/build-schema.mjs
-- Como usar: Supabase → SQL Editor → New query → cole este arquivo inteiro → Run.
-- Rode em um projeto NOVO (vazio). Em um projeto que já tem as tabelas, use as
-- migrações novas, uma por vez, ou o deploy automático (docs/SUPABASE.md).
-- =============================================================================

-- >>>>>>>>>>>>>>>>>>>> 20261127000000_initial_schema.sql
-- =============================================================================
-- Mansory — initial schema (Supabase / PostgreSQL)
-- Replaces the Firestore data model + firestore.rules. See docs/DATABASE.md.
--
-- Security model
--   * RLS is enabled on EVERY table in `public`. Policies target `authenticated`.
--   * Roles are data, never a self-editable column:
--       admin/super admin  -> row in public.admin_users (only super admins write it)
--       creator            -> row in public.creators
--       seller             -> owns >= 1 row in public.stores
--   * Business invariants that RLS cannot express per column are enforced by
--     BEFORE triggers that RAISE (e.g. only admins change the Mansory fee).
--   * Blocked accounts (public.account_status) lose every permission that goes
--     through private.is_active().
--   * Helper functions live in schema `private` (not exposed by the REST API).
-- =============================================================================

create extension if not exists pg_cron;

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Generic helpers
-- -----------------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Mansory fee every new seller starts with. Keep in sync with the frontend
-- constant DEFAULT_AGENCY_FEE_PCT. Only admins can change a store's fee.
create or replace function private.default_agency_fee_pct()
returns numeric language sql immutable set search_path = '' as $$ select 3::numeric $$;

-- -----------------------------------------------------------------------------
-- Access control: admins and account status
-- -----------------------------------------------------------------------------
create table public.admin_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  level      text not null check (level in ('super_admin', 'admin')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
comment on table public.admin_users is 'Platform administrators. Written only by super admins (or the SQL editor for the first one).';

create table public.account_status (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  status     text not null check (status in ('active', 'blocked')),
  reason     text not null default '' check (char_length(reason) <= 400),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- Admin = row in admin_users AND confirmed e-mail (an unconfirmed sign-up that
-- happens to use an admin's address never gets admin powers).
create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.admin_users a
    join auth.users u on u.id = a.user_id
    where a.user_id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$$;

create or replace function private.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.admin_users a
    join auth.users u on u.id = a.user_id
    where a.user_id = (select auth.uid())
      and a.level = 'super_admin'
      and u.email_confirmed_at is not null
  );
$$;

-- Signed in and not blocked. Admins are never locked out.
create or replace function private.is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
    and (
      private.is_admin()
      or not exists (
        select 1 from public.account_status s
        where s.user_id = (select auth.uid()) and s.status = 'blocked'
      )
    );
$$;

-- -----------------------------------------------------------------------------
-- Profiles (one per auth user, created automatically)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 160),
  avatar_url   text not null default '' check (char_length(avatar_url) <= 600),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 160),
    left(coalesce(new.raw_user_meta_data ->> 'avatar_url', ''), 600)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Creators
-- -----------------------------------------------------------------------------
create table public.creators (
  user_id               uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  name                  text not null check (char_length(name) between 2 and 160),
  tiktok_handle         text not null default '' check (char_length(tiktok_handle) <= 80),
  tiktok_url            text not null default '' check (char_length(tiktok_url) <= 600),
  followers             integer not null default 0 check (followers between 0 and 1000000000),
  sample_video_links    text[] not null default '{}' check (cardinality(sample_video_links) <= 10),
  in_tiktok_shop        boolean not null default false,
  has_affiliate_access  boolean not null default false,
  proof_file_name       text not null default '' check (char_length(proof_file_name) <= 200),
  niches                text[] not null default '{}' check (cardinality(niches) <= 20),
  ai_tools              text[] not null default '{}' check (cardinality(ai_tools) <= 20),
  portfolio_url         text not null default '' check (char_length(portfolio_url) <= 600),
  referral_code         text not null unique
                        default ('CR' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  referred_by_code      text not null default '' check (char_length(referred_by_code) <= 32),
  tier                  text not null default 'Produtor IA' check (char_length(tier) <= 40),
  verification_status   text not null default 'Em verificação pela equipe'
                        check (verification_status in ('Em verificação pela equipe', 'Aprovado', 'Recusado')),
  rejection_reason      text not null default '' check (char_length(rejection_reason) <= 400),
  strikes               integer not null default 0 check (strikes between 0 and 100),
  available_for_samples boolean not null default true,
  whatsapp_opt_in       boolean not null default false,
  valid_videos_total    integer not null default 0 check (valid_videos_total >= 0),
  gmv_total_brl         numeric(14, 2) not null default 0 check (gmv_total_brl >= 0),
  onboarding_pending    boolean not null default false,
  onboarding_focus      text not null default '' check (char_length(onboarding_focus) <= 200),
  onboarding_objectives text not null default '' check (char_length(onboarding_objectives) <= 600),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index creators_verification_idx on public.creators (verification_status, created_at desc);

-- Creator-controlled vs team-controlled fields.
create or replace function private.guard_creators()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.verification_status <> 'Em verificação pela equipe'
       or new.tier <> 'Produtor IA' or new.strikes <> 0 or new.valid_videos_total <> 0
       or new.gmv_total_brl <> 0 or new.rejection_reason <> '' then
      raise exception 'Somente a equipe Mansory define status, nível e indicadores do creator.'
        using errcode = '42501';
    end if;
    -- The referral code is always generated by the database.
    new.referral_code := 'CR' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  else
    if new.user_id <> old.user_id
       or new.verification_status <> old.verification_status
       or new.tier <> old.tier or new.strikes <> old.strikes
       or new.valid_videos_total <> old.valid_videos_total
       or new.gmv_total_brl <> old.gmv_total_brl
       or new.referral_code <> old.referral_code
       or new.rejection_reason <> old.rejection_reason then
      raise exception 'Somente a equipe Mansory altera status, nível e indicadores do creator.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger creators_guard before insert or update on public.creators
  for each row execute function private.guard_creators();
create trigger creators_touch before update on public.creators
  for each row execute function private.touch_updated_at();

-- Private contact data (PII): owner + admin only.
create table public.creator_private (
  user_id    uuid primary key references public.creators(user_id) on delete cascade default auth.uid(),
  email      text not null default '' check (char_length(email) <= 160),
  whatsapp   text not null default '' check (char_length(whatsapp) <= 40),
  cpf        text not null default '' check (char_length(cpf) <= 24),
  uf         text not null default '' check (char_length(uf) <= 4),
  pix_type   text not null default '' check (pix_type in ('', 'CPF', 'E-mail', 'Telefone', 'Aleatória')),
  pix_key    text not null default '' check (char_length(pix_key) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger creator_private_touch before update on public.creator_private
  for each row execute function private.touch_updated_at();

create or replace function private.is_approved_creator()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.creators c
    where c.user_id = (select auth.uid()) and c.verification_status = 'Aprovado'
  );
$$;

-- Score + wallet rows are created by the database, never by the client.
create table public.creator_scores (
  creator_id    uuid primary key references public.creators(user_id) on delete cascade,
  overall_score integer not null default 500 check (overall_score between 0 and 1000),
  level_id      text not null default 'prata' check (level_id in ('bronze', 'prata', 'ouro', 'diamante')),
  video_quality integer not null default 50 check (video_quality between 0 and 100),
  consistency   integer not null default 50 check (consistency between 0 and 100),
  commercial    integer not null default 50 check (commercial between 0 and 100),
  compliance    integer not null default 100 check (compliance between 0 and 100),
  live_quality  integer not null default 50 check (live_quality between 0 and 100),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger creator_scores_touch before update on public.creator_scores
  for each row execute function private.touch_updated_at();

create table public.creator_wallets (
  creator_id                 uuid primary key references public.creators(user_id) on delete cascade,
  credit_balance_cc          numeric(14, 2) not null default 0 check (credit_balance_cc >= 0),
  wallet_videos_brl          numeric(14, 2) not null default 0 check (wallet_videos_brl >= 0),
  wallet_referrals_lives_brl numeric(14, 2) not null default 0 check (wallet_referrals_lives_brl >= 0),
  total_withdrawn_brl        numeric(14, 2) not null default 0 check (total_withdrawn_brl >= 0),
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create trigger creator_wallets_touch before update on public.creator_wallets
  for each row execute function private.touch_updated_at();

create or replace function private.handle_new_creator()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.creator_scores (creator_id) values (new.user_id) on conflict do nothing;
  insert into public.creator_wallets (creator_id) values (new.user_id) on conflict do nothing;
  return new;
end;
$$;
create trigger creators_bootstrap after insert on public.creators
  for each row execute function private.handle_new_creator();

-- -----------------------------------------------------------------------------
-- Stores (sellers)
-- -----------------------------------------------------------------------------
create table public.stores (
  id                         uuid primary key default gen_random_uuid(),
  owner_id                   uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name                       text not null check (char_length(name) between 2 and 160),
  tiktok_handle              text not null default '' check (char_length(tiktok_handle) <= 80),
  category                   text not null check (char_length(category) between 2 and 80),
  plan_id                    text not null default 'starter' check (plan_id in ('starter', 'standard', 'pro', 'enterprise')),
  tiktok_shop_url            text not null check (char_length(tiktok_shop_url) between 10 and 600),
  description                text not null default '' check (char_length(description) <= 600),
  banner_image_url           text not null default '' check (char_length(banner_image_url) <= 600),
  avg_commission_pct         numeric(5, 2) not null check (avg_commission_pct between 1 and 60),
  agency_fee_pct             numeric(5, 2) not null default 3 check (agency_fee_pct between 0 and 20),
  creator_net_commission_pct numeric(5, 2) not null check (creator_net_commission_pct between 0 and 60),
  sample_stock_total         integer not null default 0 check (sample_stock_total between 0 and 100000),
  min_score_required         integer not null default 0 check (min_score_required between 0 and 1000),
  accepts_ai_videos          boolean not null default true,
  accepts_lives              boolean not null default true,
  verification_status        text not null default 'Em verificação pela equipe'
                             check (verification_status in ('Em verificação pela equipe', 'Aprovada', 'Recusada', 'Suspensa')),
  rejection_reason           text not null default '' check (char_length(rejection_reason) <= 400),
  operation_focus            text not null default '' check (char_length(operation_focus) <= 200),
  operation_objectives       text not null default '' check (char_length(operation_objectives) <= 600),
  active                     boolean not null default false,
  is_sponsored_highlight     boolean not null default false,
  reviewed_by                uuid references auth.users(id) on delete set null,
  reviewed_at                timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  -- The creator's net share never exceeds (total commission - Mansory fee).
  constraint stores_commission_split check (
    creator_net_commission_pct = 0
    or creator_net_commission_pct <= avg_commission_pct - agency_fee_pct + 0.05
  )
);
create index stores_owner_idx on public.stores (owner_id);
create index stores_public_idx on public.stores (verification_status, active);

create or replace function private.guard_stores()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.plan_id <> 'starter'
       or new.agency_fee_pct <> private.default_agency_fee_pct()
       or new.verification_status <> 'Em verificação pela equipe'
       or new.active or new.is_sponsored_highlight
       or new.reviewed_by is not null or new.reviewed_at is not null
       or new.rejection_reason <> '' then
      raise exception 'Plano, taxa da Mansory e aprovação da loja são definidos pela administração.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE by the owner
  if old.verification_status = 'Suspensa' then
    raise exception 'Loja suspensa: alterações bloqueadas pela administração.' using errcode = '42501';
  end if;
  if new.owner_id <> old.owner_id
     or new.plan_id <> old.plan_id
     or new.agency_fee_pct <> old.agency_fee_pct
     or new.active <> old.active
     or new.is_sponsored_highlight <> old.is_sponsored_highlight
     or new.reviewed_by is distinct from old.reviewed_by
     or new.reviewed_at is distinct from old.reviewed_at then
    raise exception 'Plano, taxa da Mansory e aprovação da loja são definidos pela administração.'
      using errcode = '42501';
  end if;
  if new.verification_status <> old.verification_status
     and not (old.verification_status = 'Recusada' and new.verification_status = 'Em verificação pela equipe') then
    raise exception 'Somente a administração aprova ou suspende lojas.' using errcode = '42501';
  end if;
  if new.rejection_reason <> old.rejection_reason and new.rejection_reason <> '' then
    raise exception 'Somente a administração registra motivo de recusa.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger stores_guard before insert or update on public.stores
  for each row execute function private.guard_stores();
create trigger stores_touch before update on public.stores
  for each row execute function private.touch_updated_at();

create or replace function private.owns_store(p_store_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.stores s where s.id = p_store_id and s.owner_id = (select auth.uid()));
$$;

create or replace function private.store_is_public(p_store_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.stores s
    where s.id = p_store_id and s.verification_status = 'Aprovada' and s.active
  );
$$;

create table public.store_private (
  store_id         uuid primary key references public.stores(id) on delete cascade,
  cnpj             text not null default '' check (char_length(cnpj) <= 24),
  contact_name     text not null default '' check (char_length(contact_name) <= 120),
  contact_email    text not null default '' check (char_length(contact_email) <= 160),
  contact_whatsapp text not null default '' check (char_length(contact_whatsapp) <= 40),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger store_private_touch before update on public.store_private
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Products
-- -----------------------------------------------------------------------------
create table public.products (
  id                      uuid primary key default gen_random_uuid(),
  store_id                uuid not null references public.stores(id) on delete cascade,
  name                    text not null check (char_length(name) between 2 and 180),
  seller_name             text not null default '' check (char_length(seller_name) <= 160),
  category                text not null default '' check (char_length(category) <= 80),
  price_brl               numeric(12, 2) not null default 0 check (price_brl between 0 and 1000000),
  image_url               text not null default '' check (char_length(image_url) <= 600),
  description             text not null default '' check (char_length(description) <= 1200),
  tiktok_shop_url         text not null default '' check (char_length(tiktok_shop_url) <= 600),
  canonical_url           text not null default '' check (char_length(canonical_url) <= 600),
  tiktok_product_id       text not null default '' check (char_length(tiktok_product_id) <= 64),
  affiliate_link          text not null default '' check (char_length(affiliate_link) <= 600),
  base_commission_pct     numeric(5, 2) not null default 0 check (base_commission_pct between 0 and 80),
  elevated_commission_pct numeric(5, 2) not null default 0 check (elevated_commission_pct between 0 and 80),
  daily_limit             integer not null default 0 check (daily_limit between 0 and 10000),
  target_valid_videos     integer not null default 0 check (target_valid_videos between 0 and 100000),
  valid_videos_count      integer not null default 0 check (valid_videos_count >= 0),
  upgraded_15_confirmed   boolean not null default false,
  min_score_required      integer not null default 0 check (min_score_required between 0 and 1000),
  samples_available       integer not null default 0 check (samples_available between 0 and 100000),
  accepts_ai_videos       boolean not null default true,
  accepts_lives           boolean not null default true,
  extraction_status       text not null default 'manual'
                          check (extraction_status in ('extracted', 'partial', 'captcha_protected', 'manual')),
  active                  boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index products_store_idx on public.products (store_id);
create index products_active_idx on public.products (active, created_at desc);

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
    if new.valid_videos_count <> 0 or new.upgraded_15_confirmed or new.target_valid_videos <> 0 then
      raise exception 'Metas e contadores de vídeos são definidos pela administração.' using errcode = '42501';
    end if;
  else
    if new.store_id <> old.store_id
       or new.valid_videos_count <> old.valid_videos_count
       or new.upgraded_15_confirmed <> old.upgraded_15_confirmed
       or new.target_valid_videos <> old.target_valid_videos then
      raise exception 'Metas e contadores de vídeos são definidos pela administração.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger products_guard before insert or update on public.products
  for each row execute function private.guard_products();
create trigger products_touch before update on public.products
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Video submissions (global uniqueness of the TikTok link replaces videoLinkLocks)
-- -----------------------------------------------------------------------------
create table public.video_submissions (
  id                   uuid primary key default gen_random_uuid(),
  creator_id           uuid not null references public.creators(user_id) on delete cascade default auth.uid(),
  creator_name         text not null default '' check (char_length(creator_name) <= 160),
  store_id             uuid references public.stores(id) on delete set null,
  product_id           uuid references public.products(id) on delete set null,
  product_name         text not null default '' check (char_length(product_name) <= 180),
  tiktok_url           text not null check (char_length(tiktok_url) between 10 and 600),
  canonical_url        text not null check (char_length(canonical_url) between 10 and 600),
  file_name            text not null default '' check (char_length(file_name) <= 200),
  notes                text not null default '' check (char_length(notes) <= 1000),
  status               text not null default 'revisao_humana'
                       check (status in ('revisao_humana', 'aprovado', 'reprovado', 'strike')),
  quality_score        integer not null default 0 check (quality_score between 0 and 100),
  credits_awarded      numeric(12, 2) not null default 0 check (credits_awarded >= 0),
  daily_points_awarded integer not null default 0 check (daily_points_awarded >= 0),
  feedback             text not null default '' check (char_length(feedback) <= 1000),
  reviewed_by          uuid references auth.users(id) on delete set null,
  reviewed_at          timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint video_submissions_canonical_unique unique (canonical_url)
);
create index video_submissions_creator_idx on public.video_submissions (creator_id, created_at desc);
create index video_submissions_status_idx on public.video_submissions (status, created_at desc);

create or replace function private.guard_video_submissions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then
    return new;
  end if;
  if new.status <> 'revisao_humana' or new.quality_score <> 0 or new.credits_awarded <> 0
     or new.daily_points_awarded <> 0 or new.feedback <> '' or new.reviewed_by is not null
     or new.reviewed_at is not null then
    raise exception 'A avaliação do vídeo é feita pela equipe Mansory.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger video_submissions_guard before insert on public.video_submissions
  for each row execute function private.guard_video_submissions();
create trigger video_submissions_touch before update on public.video_submissions
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Score events (contestation through an RPC only)
-- -----------------------------------------------------------------------------
create table public.score_events (
  id                   uuid primary key default gen_random_uuid(),
  creator_id           uuid not null references public.creators(user_id) on delete cascade,
  creator_name         text not null default '' check (char_length(creator_name) <= 160),
  indicator_key        text not null check (char_length(indicator_key) between 2 and 40),
  delta                integer not null check (delta between -1000 and 1000),
  reason               text not null check (char_length(reason) between 2 and 400),
  source               text not null check (source in ('video', 'live', 'strike', 'seller_review', 'admin')),
  contestation_status  text not null default 'none' check (contestation_status in ('none', 'pendente', 'deferida', 'mantida')),
  contestation_reason  text not null default '' check (char_length(contestation_reason) <= 600),
  created_by           uuid references auth.users(id) on delete set null default auth.uid(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index score_events_creator_idx on public.score_events (creator_id, created_at desc);
create trigger score_events_touch before update on public.score_events
  for each row execute function private.touch_updated_at();

create or replace function public.contest_score_event(p_event_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_event public.score_events%rowtype;
begin
  if not private.is_active() then
    raise exception 'Faça login para continuar.' using errcode = '42501';
  end if;
  if char_length(coalesce(trim(p_reason), '')) < 5 then
    raise exception 'Explique o motivo da contestação (mínimo 5 caracteres).' using errcode = '22023';
  end if;
  select * into v_event from public.score_events where id = p_event_id for update;
  if not found or v_event.creator_id <> (select auth.uid()) then
    raise exception 'Evento não encontrado.' using errcode = '42501';
  end if;
  if v_event.delta >= 0 or v_event.contestation_status <> 'none' then
    raise exception 'Este evento não pode ser contestado.' using errcode = '22023';
  end if;
  update public.score_events
     set contestation_status = 'pendente', contestation_reason = left(trim(p_reason), 600)
   where id = p_event_id;
end;
$$;
revoke all on function public.contest_score_event(uuid, text) from public, anon;
grant execute on function public.contest_score_event(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Wallet ledger: append-only, idempotent
-- -----------------------------------------------------------------------------
create table public.wallet_transactions (
  id              uuid primary key default gen_random_uuid(),
  creator_id      uuid not null references public.creators(user_id) on delete restrict,
  kind            text not null check (kind in ('CC', 'BRL')),
  type            text not null check (char_length(type) between 2 and 40),
  amount          numeric(14, 2) not null check (amount between -10000000 and 10000000),
  description     text not null check (char_length(description) between 2 and 400),
  reference_id    text not null default '' check (char_length(reference_id) <= 128),
  status          text not null check (status in ('creditado', 'reservado', 'devolvido', 'resgatado', 'estornado', 'solicitado', 'pago')),
  -- Same reward/payout can never be booked twice.
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 160),
  created_by      uuid references auth.users(id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now()
);
create index wallet_transactions_creator_idx on public.wallet_transactions (creator_id, created_at desc);

create or replace function private.forbid_ledger_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'O extrato é imutável: registre um lançamento de estorno em vez de alterar ou apagar.'
    using errcode = '42501';
end;
$$;
create trigger wallet_transactions_immutable before update or delete on public.wallet_transactions
  for each row execute function private.forbid_ledger_mutation();

-- -----------------------------------------------------------------------------
-- TikTok Shop external operations (assisted flow) + campaigns
-- -----------------------------------------------------------------------------
create table public.external_operations (
  id                        uuid primary key default gen_random_uuid(),
  owner_id                  uuid not null references auth.users(id) on delete cascade default auth.uid(),
  store_id                  uuid references public.stores(id) on delete cascade,
  store_name                text not null default '' check (char_length(store_name) <= 160),
  product_id                uuid references public.products(id) on delete set null,
  product_name              text not null default '' check (char_length(product_name) <= 180),
  creator_id                uuid references public.creators(user_id) on delete set null,
  creator_name              text not null default '' check (char_length(creator_name) <= 160),
  operation_type            text not null check (operation_type in ('comissao', 'cupom', 'amostra', 'pedido_amostra')),
  reference_id              text not null default '' check (char_length(reference_id) <= 128),
  reference_title           text not null default '' check (char_length(reference_title) <= 200),
  external_id               text not null default '' check (char_length(external_id) <= 128),
  official_link             text not null default '' check (char_length(official_link) <= 600),
  internal_status           text not null default 'Rascunho' check (char_length(internal_status) <= 80),
  external_status_confirmed text not null default '' check (char_length(external_status_confirmed) <= 80),
  divergence_flag           boolean not null default false,
  divergence_note           text not null default '' check (char_length(divergence_note) <= 600),
  confirmed_by              text not null default '' check (char_length(confirmed_by) <= 160),
  confirmation_evidence     text not null default '' check (char_length(confirmation_evidence) <= 600),
  confirmation_source       text not null default 'pending' check (confirmation_source in ('pending', 'seller_manual', 'tiktok_official_api')),
  creator_visible           boolean not null default false,
  history                   jsonb not null default '[]'::jsonb check (jsonb_typeof(history) = 'array'),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
create index external_operations_owner_idx on public.external_operations (owner_id, created_at desc);

create table public.commission_campaigns (
  id                        uuid primary key default gen_random_uuid(),
  operation_id              uuid references public.external_operations(id) on delete set null,
  owner_id                  uuid not null references auth.users(id) on delete cascade default auth.uid(),
  store_id                  uuid references public.stores(id) on delete cascade,
  store_name                text not null default '' check (char_length(store_name) <= 160),
  product_id                uuid references public.products(id) on delete set null,
  product_name              text not null default '' check (char_length(product_name) <= 180),
  campaign_name             text not null check (char_length(campaign_name) between 2 and 160),
  collaboration_mode        text not null check (collaboration_mode in ('Target Collaboration', 'Open Collaboration')),
  target_scope              text not null default 'eligible_group' check (target_scope in ('specific_creators', 'eligible_group')),
  target_creator_ids        uuid[] not null default '{}' check (cardinality(target_creator_ids) <= 200),
  target_creator_names      text[] not null default '{}' check (cardinality(target_creator_names) <= 200),
  current_commission_pct    numeric(5, 2) not null default 0 check (current_commission_pct between 0 and 80),
  desired_commission_pct    numeric(5, 2) not null default 0 check (desired_commission_pct between 0 and 80),
  start_date                date,
  end_date                  date,
  commercial_rules          text not null default '' check (char_length(commercial_rules) <= 1200),
  official_link             text not null default '' check (char_length(official_link) <= 600),
  external_id               text not null default '' check (char_length(external_id) <= 128),
  internal_status           text not null default 'Rascunho' check (char_length(internal_status) <= 80),
  external_status_confirmed text not null default '' check (char_length(external_status_confirmed) <= 80),
  confirmed_by              text not null default '' check (char_length(confirmed_by) <= 160),
  confirmed_at              timestamptz,
  confirmation_evidence     text not null default '' check (char_length(confirmation_evidence) <= 600),
  confirmation_source       text not null default 'pending' check (confirmation_source in ('pending', 'seller_manual', 'tiktok_official_api')),
  creator_visible           boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint commission_campaigns_dates check (end_date is null or start_date is null or end_date >= start_date)
);
create index commission_campaigns_owner_idx on public.commission_campaigns (owner_id, created_at desc);
create index commission_campaigns_visible_idx on public.commission_campaigns (creator_visible) where creator_visible;

create table public.official_coupons (
  id                        uuid primary key default gen_random_uuid(),
  operation_id              uuid references public.external_operations(id) on delete set null,
  owner_id                  uuid not null references auth.users(id) on delete cascade default auth.uid(),
  store_id                  uuid references public.stores(id) on delete cascade,
  store_name                text not null default '' check (char_length(store_name) <= 160),
  coupon_name               text not null check (char_length(coupon_name) between 2 and 160),
  eligible_products         text[] not null default '{}' check (cardinality(eligible_products) <= 100),
  discount_type             text not null check (discount_type in ('percentual', 'valor_fixo')),
  discount_value            numeric(12, 2) not null check (discount_value >= 0),
  min_purchase_brl          numeric(12, 2) not null default 0 check (min_purchase_brl >= 0),
  available_quantity        integer not null default 0 check (available_quantity between 0 and 10000000),
  valid_until               date,
  official_link             text not null default '' check (char_length(official_link) <= 600),
  coupon_code_ref           text not null default '' check (char_length(coupon_code_ref) <= 64),
  external_id               text not null default '' check (char_length(external_id) <= 128),
  internal_status           text not null default 'Rascunho' check (char_length(internal_status) <= 80),
  external_status_confirmed text not null default '' check (char_length(external_status_confirmed) <= 80),
  confirmed_by              text not null default '' check (char_length(confirmed_by) <= 160),
  confirmed_at              timestamptz,
  confirmation_evidence     text not null default '' check (char_length(confirmation_evidence) <= 600),
  creator_visible           boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
create index official_coupons_owner_idx on public.official_coupons (owner_id, created_at desc);

create table public.sample_campaigns (
  id                        uuid primary key default gen_random_uuid(),
  operation_id              uuid references public.external_operations(id) on delete set null,
  owner_id                  uuid not null references auth.users(id) on delete cascade default auth.uid(),
  store_id                  uuid references public.stores(id) on delete cascade,
  store_name                text not null default '' check (char_length(store_name) <= 160),
  product_id                uuid references public.products(id) on delete set null,
  product_name              text not null default '' check (char_length(product_name) <= 180),
  product_image_url         text not null default '' check (char_length(product_image_url) <= 600),
  product_description       text not null default '' check (char_length(product_description) <= 1200),
  commission_pct            numeric(5, 2) not null default 0 check (commission_pct between 0 and 80),
  sample_quantity           integer not null default 0 check (sample_quantity between 0 and 100000),
  eligible_creators_scope   text not null default '' check (char_length(eligible_creators_scope) <= 80),
  min_score_required        integer not null default 0 check (min_score_required between 0 and 1000),
  deadline                  date,
  rules                     text not null default '' check (char_length(rules) <= 1200),
  collaboration_mode        text not null check (collaboration_mode in ('Open Collaboration', 'Target Collaboration')),
  approval_mode             text not null default 'manual' check (approval_mode in ('manual', 'automatic')),
  official_link             text not null default '' check (char_length(official_link) <= 600),
  external_id               text not null default '' check (char_length(external_id) <= 128),
  internal_status           text not null default 'Rascunho' check (char_length(internal_status) <= 80),
  external_status_confirmed text not null default '' check (char_length(external_status_confirmed) <= 80),
  confirmed_by              text not null default '' check (char_length(confirmed_by) <= 160),
  confirmed_at              timestamptz,
  confirmation_evidence     text not null default '' check (char_length(confirmation_evidence) <= 600),
  requests                  jsonb not null default '[]'::jsonb check (jsonb_typeof(requests) = 'array'),
  creator_visible           boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
create index sample_campaigns_owner_idx on public.sample_campaigns (owner_id, created_at desc);

-- Seller-owned rows: the owner and store never change; the store must be theirs.
create or replace function private.guard_seller_owned()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then
    return new;
  end if;
  if tg_op = 'UPDATE' and (new.owner_id <> old.owner_id or new.store_id is distinct from old.store_id) then
    raise exception 'Dono e loja do registro não podem ser alterados.' using errcode = '42501';
  end if;
  if new.store_id is not null and not private.owns_store(new.store_id) then
    raise exception 'A loja informada não pertence a você.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Admins may only annotate divergence on a seller's external operation.
create or replace function private.guard_external_operations_admin()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() and old.owner_id <> (select auth.uid()) then
    if (to_jsonb(new) - array['divergence_flag', 'divergence_note', 'history', 'updated_at'])
       is distinct from (to_jsonb(old) - array['divergence_flag', 'divergence_note', 'history', 'updated_at']) then
      raise exception 'A administração só registra divergências nas operações do seller.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger external_operations_guard before insert or update on public.external_operations
  for each row execute function private.guard_seller_owned();
create trigger external_operations_admin_guard before update on public.external_operations
  for each row execute function private.guard_external_operations_admin();
create trigger commission_campaigns_guard before insert or update on public.commission_campaigns
  for each row execute function private.guard_seller_owned();
create trigger official_coupons_guard before insert or update on public.official_coupons
  for each row execute function private.guard_seller_owned();
create trigger sample_campaigns_guard before insert or update on public.sample_campaigns
  for each row execute function private.guard_seller_owned();

create trigger external_operations_touch before update on public.external_operations
  for each row execute function private.touch_updated_at();
create trigger commission_campaigns_touch before update on public.commission_campaigns
  for each row execute function private.touch_updated_at();
create trigger official_coupons_touch before update on public.official_coupons
  for each row execute function private.touch_updated_at();
create trigger sample_campaigns_touch before update on public.sample_campaigns
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Audit log (append-only) and platform config
-- -----------------------------------------------------------------------------
create table public.admin_audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references auth.users(id) on delete set null default auth.uid(),
  actor_email text not null default '' check (char_length(actor_email) <= 160),
  action      text not null check (char_length(action) between 2 and 160),
  details     text not null default '' check (char_length(details) <= 600),
  target_type text not null default '' check (char_length(target_type) <= 40),
  target_id   text not null default '' check (char_length(target_id) <= 128),
  created_at  timestamptz not null default now()
);
create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);
create index admin_audit_logs_target_idx on public.admin_audit_logs (target_id);
create or replace function private.forbid_audit_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Registros de auditoria não podem ser alterados nem apagados.' using errcode = '42501';
end;
$$;
create trigger admin_audit_logs_immutable before update or delete on public.admin_audit_logs
  for each row execute function private.forbid_audit_mutation();

create table public.platform_config (
  id         text primary key check (id in ('community')),
  data       jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  updated_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);
create trigger platform_config_touch before update on public.platform_config
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Product analytics (docs/ANALYTICS.md)
-- -----------------------------------------------------------------------------
create table public.user_activity (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  sessions_count integer not null default 1 check (sessions_count >= 1),
  last_surface   text not null default 'institutional'
                 check (last_surface in ('creator', 'seller', 'admin', 'institutional', 'registration'))
);
create index user_activity_last_seen_idx on public.user_activity (last_seen_at desc);
create index user_activity_first_seen_idx on public.user_activity (first_seen_at desc);

create table public.analytics_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  session_id  text not null check (session_id ~ '^[a-f0-9]{24}$'),
  name        text not null check (name in (
                'session_started', 'login_success', 'logout', 'dashboard_viewed', 'product_viewed',
                'video_submitted', 'video_link_clicked', 'tiktok_link_clicked', 'script_copied',
                'search_performed', 'filter_applied')),
  surface     text not null check (surface in ('creator', 'seller', 'admin', 'institutional', 'registration')),
  page        text not null default '' check (page ~ '^[a-zA-Z0-9_-]{0,64}$'),
  entity_type text not null default '' check (entity_type ~ '^[a-zA-Z0-9_-]{0,32}$'),
  entity_id   text not null default '' check (entity_id ~ '^[a-zA-Z0-9_-]{0,120}$'),
  created_at  timestamptz not null default now()
);
create index analytics_events_created_idx on public.analytics_events (created_at desc);
create index analytics_events_name_created_idx on public.analytics_events (name, created_at desc);
-- One session_started per (user, session): duplicates are rejected by the database.
create unique index analytics_events_session_started_once
  on public.analytics_events (user_id, session_id) where name = 'session_started';

create index analytics_events_user_created_idx on public.analytics_events (user_id, created_at desc);

-- Abuse brake: at most 60 events per user per minute.
create or replace function private.limit_analytics_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.analytics_events
      where user_id = new.user_id and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'Limite de eventos excedido.' using errcode = '54000';
  end if;
  return new;
end;
$$;
create trigger analytics_events_rate before insert on public.analytics_events
  for each row execute function private.limit_analytics_rate();

-- Session bump with anti-inflation (at most one new session every 5 minutes).
create or replace function public.touch_user_activity(p_surface text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not private.is_active() then
    return;
  end if;
  if p_surface not in ('creator', 'seller', 'admin', 'institutional', 'registration') then
    p_surface := 'institutional';
  end if;
  insert into public.user_activity as ua (user_id, last_surface)
  values (v_uid, p_surface)
  on conflict (user_id) do update
    set last_seen_at   = now(),
        sessions_count = ua.sessions_count + 1,
        last_surface   = excluded.last_surface
    where ua.last_seen_at < now() - interval '5 minutes';
end;
$$;
revoke all on function public.touch_user_activity(text) from public, anon;
grant execute on function public.touch_user_activity(text) to authenticated;

-- Server-side aggregation for the admin panel (no client-side caps).
create or replace function public.admin_usage_metrics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'total_users',          (select count(*) from public.user_activity),
    'dau',                  (select count(*) from public.user_activity where last_seen_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'),
    'wau',                  (select count(*) from public.user_activity where last_seen_at >= now() - interval '7 days'),
    'mau',                  (select count(*) from public.user_activity where last_seen_at >= now() - interval '30 days'),
    'new_last_7d',          (select count(*) from public.user_activity where first_seen_at >= now() - interval '7 days'),
    'new_last_30d',         (select count(*) from public.user_activity where first_seen_at >= now() - interval '30 days'),
    'single_session_users', (select count(*) from public.user_activity where sessions_count = 1),
    'registered_accounts',  (select count(*) from public.profiles),
    'blocked_accounts',     (select count(*) from public.account_status where status = 'blocked'),
    'creators',             (select count(*) from public.creators),
    'sellers',              (select count(distinct owner_id) from public.stores),
    'computed_at',          now()
  );
end;
$$;
revoke all on function public.admin_usage_metrics() from public, anon;
grant execute on function public.admin_usage_metrics() to authenticated;

create or replace function public.admin_event_ranking(p_event text, p_days integer default 30, p_limit integer default 10)
returns table (entity_id text, unique_users bigint, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return query
    select e.entity_id, count(distinct e.user_id), count(*)
    from public.analytics_events e
    where e.name = p_event
      and e.entity_id <> ''
      and e.created_at >= now() - make_interval(days => greatest(1, least(p_days, 365)))
    group by e.entity_id
    order by 2 desc, 3 desc
    limit greatest(1, least(p_limit, 100));
end;
$$;
revoke all on function public.admin_event_ranking(text, integer, integer) from public, anon;
grant execute on function public.admin_event_ranking(text, integer, integer) to authenticated;

create or replace function public.admin_feature_adoption(p_days integer default 30)
returns table (name text, unique_users bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Acesso restrito à administração.' using errcode = '42501';
  end if;
  return query
    select e.name, count(distinct e.user_id)
    from public.analytics_events e
    where e.created_at >= now() - make_interval(days => greatest(1, least(p_days, 365)))
    group by e.name;
end;
$$;
revoke all on function public.admin_feature_adoption(integer) from public, anon;
grant execute on function public.admin_feature_adoption(integer) to authenticated;

-- Retention: events older than 180 days are deleted nightly (03:17 UTC).
select cron.schedule(
  'purge-analytics-events',
  '17 3 * * *',
  $$delete from public.analytics_events where created_at < now() - interval '180 days'$$
);

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================
alter table public.admin_users          enable row level security;
alter table public.account_status       enable row level security;
alter table public.profiles             enable row level security;
alter table public.creators             enable row level security;
alter table public.creator_private      enable row level security;
alter table public.creator_scores       enable row level security;
alter table public.creator_wallets      enable row level security;
alter table public.stores               enable row level security;
alter table public.store_private        enable row level security;
alter table public.products             enable row level security;
alter table public.video_submissions    enable row level security;
alter table public.score_events         enable row level security;
alter table public.wallet_transactions  enable row level security;
alter table public.external_operations  enable row level security;
alter table public.commission_campaigns enable row level security;
alter table public.official_coupons     enable row level security;
alter table public.sample_campaigns     enable row level security;
alter table public.admin_audit_logs     enable row level security;
alter table public.platform_config      enable row level security;
alter table public.user_activity        enable row level security;
alter table public.analytics_events     enable row level security;

-- admin_users: admins read; only super admins manage.
create policy admin_users_select on public.admin_users for select to authenticated
  using (private.is_admin() or user_id = (select auth.uid()));
create policy admin_users_write on public.admin_users for all to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());

-- account_status: own row readable (to show the blocked screen); admins manage.
create policy account_status_select on public.account_status for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy account_status_admin on public.account_status for all to authenticated
  using (private.is_admin()) with check (private.is_admin() and updated_by = (select auth.uid()));

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using ((id = (select auth.uid()) and private.is_active()) or private.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) and private.is_active())
  with check (id = (select auth.uid()));

-- creators: public business profile is visible to signed-in active users only
-- when approved; PII lives in creator_private.
create policy creators_select on public.creators for select to authenticated
  using (
    private.is_admin()
    or (private.is_active() and (user_id = (select auth.uid()) or verification_status = 'Aprovado'))
  );
create policy creators_insert on public.creators for insert to authenticated
  with check (private.is_active() and user_id = (select auth.uid()));
create policy creators_update on public.creators for update to authenticated
  using (private.is_admin() or (private.is_active() and user_id = (select auth.uid())))
  with check (private.is_admin() or user_id = (select auth.uid()));
create policy creators_delete on public.creators for delete to authenticated
  using (private.is_admin());

create policy creator_private_owner on public.creator_private for all to authenticated
  using (private.is_admin() or (private.is_active() and user_id = (select auth.uid())))
  with check (private.is_admin() or (private.is_active() and user_id = (select auth.uid())));

create policy creator_scores_select on public.creator_scores for select to authenticated
  using (private.is_admin() or (private.is_active() and creator_id = (select auth.uid())));
create policy creator_scores_admin on public.creator_scores for update to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy creator_wallets_select on public.creator_wallets for select to authenticated
  using (private.is_admin() or (private.is_active() and creator_id = (select auth.uid())));
create policy creator_wallets_admin on public.creator_wallets for update to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- stores
create policy stores_select on public.stores for select to authenticated
  using (
    private.is_admin()
    or (private.is_active() and (owner_id = (select auth.uid()) or (verification_status = 'Aprovada' and active)))
  );
create policy stores_insert on public.stores for insert to authenticated
  with check (private.is_admin() or (private.is_active() and owner_id = (select auth.uid())));
create policy stores_update on public.stores for update to authenticated
  using (private.is_admin() or (private.is_active() and owner_id = (select auth.uid())))
  with check (private.is_admin() or owner_id = (select auth.uid()));
create policy stores_delete on public.stores for delete to authenticated
  using (private.is_admin());

create policy store_private_owner on public.store_private for all to authenticated
  using (private.is_admin() or (private.is_active() and private.owns_store(store_id)))
  with check (private.is_admin() or (private.is_active() and private.owns_store(store_id)));

-- products
create policy products_select on public.products for select to authenticated
  using (
    private.is_admin()
    or (private.is_active() and (private.owns_store(store_id) or (active and private.store_is_public(store_id))))
  );
create policy products_insert on public.products for insert to authenticated
  with check (private.is_admin() or (private.is_active() and private.owns_store(store_id)));
create policy products_update on public.products for update to authenticated
  using (private.is_admin() or (private.is_active() and private.owns_store(store_id)))
  with check (private.is_admin() or private.owns_store(store_id));
create policy products_delete on public.products for delete to authenticated
  using (private.is_admin() or (private.is_active() and private.owns_store(store_id)));

-- video submissions: approved creators submit; only admins review.
create policy video_submissions_select on public.video_submissions for select to authenticated
  using (private.is_admin() or (private.is_active() and creator_id = (select auth.uid())));
create policy video_submissions_insert on public.video_submissions for insert to authenticated
  with check (
    private.is_admin()
    or (private.is_active() and creator_id = (select auth.uid()) and private.is_approved_creator())
  );
create policy video_submissions_admin_update on public.video_submissions for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy video_submissions_admin_delete on public.video_submissions for delete to authenticated
  using (private.is_admin());

-- score events: owner reads; admins write; contestation via RPC.
create policy score_events_select on public.score_events for select to authenticated
  using (private.is_admin() or (private.is_active() and creator_id = (select auth.uid())));
create policy score_events_admin on public.score_events for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- wallet ledger: owner reads; only admins append.
create policy wallet_transactions_select on public.wallet_transactions for select to authenticated
  using (private.is_admin() or (private.is_active() and creator_id = (select auth.uid())));
create policy wallet_transactions_insert on public.wallet_transactions for insert to authenticated
  with check (private.is_admin() and created_by = (select auth.uid()));

-- seller-owned TikTok operations and campaigns
create policy external_operations_select on public.external_operations for select to authenticated
  using (private.is_admin() or (private.is_active() and (owner_id = (select auth.uid()) or creator_visible)));
create policy external_operations_insert on public.external_operations for insert to authenticated
  with check (private.is_active() and owner_id = (select auth.uid()));
create policy external_operations_update on public.external_operations for update to authenticated
  using (private.is_admin() or (private.is_active() and owner_id = (select auth.uid())))
  with check (private.is_admin() or owner_id = (select auth.uid()));
create policy external_operations_delete on public.external_operations for delete to authenticated
  using (private.is_active() and owner_id = (select auth.uid()));

create policy commission_campaigns_select on public.commission_campaigns for select to authenticated
  using (private.is_admin() or (private.is_active() and (owner_id = (select auth.uid()) or creator_visible)));
create policy commission_campaigns_insert on public.commission_campaigns for insert to authenticated
  with check (private.is_active() and owner_id = (select auth.uid()));
create policy commission_campaigns_update on public.commission_campaigns for update to authenticated
  using (private.is_active() and owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy commission_campaigns_delete on public.commission_campaigns for delete to authenticated
  using (private.is_active() and owner_id = (select auth.uid()));

create policy official_coupons_select on public.official_coupons for select to authenticated
  using (private.is_admin() or (private.is_active() and (owner_id = (select auth.uid()) or creator_visible)));
create policy official_coupons_insert on public.official_coupons for insert to authenticated
  with check (private.is_active() and owner_id = (select auth.uid()));
create policy official_coupons_update on public.official_coupons for update to authenticated
  using (private.is_active() and owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy official_coupons_delete on public.official_coupons for delete to authenticated
  using (private.is_active() and owner_id = (select auth.uid()));

create policy sample_campaigns_select on public.sample_campaigns for select to authenticated
  using (private.is_admin() or (private.is_active() and (owner_id = (select auth.uid()) or creator_visible)));
create policy sample_campaigns_insert on public.sample_campaigns for insert to authenticated
  with check (private.is_active() and owner_id = (select auth.uid()));
create policy sample_campaigns_update on public.sample_campaigns for update to authenticated
  using (private.is_active() and owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy sample_campaigns_delete on public.sample_campaigns for delete to authenticated
  using (private.is_active() and owner_id = (select auth.uid()));

-- audit log: admins read and append (as themselves).
create policy admin_audit_logs_select on public.admin_audit_logs for select to authenticated
  using (private.is_admin());
create policy admin_audit_logs_insert on public.admin_audit_logs for insert to authenticated
  with check (private.is_admin() and actor_id = (select auth.uid()));

-- platform config: community links are public (even signed out); admins write.
create policy platform_config_public_read on public.platform_config for select to anon, authenticated
  using (id = 'community');
create policy platform_config_admin on public.platform_config for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- analytics: own activity row readable; events are write-only for users.
create policy user_activity_select on public.user_activity for select to authenticated
  using (private.is_admin() or user_id = (select auth.uid()));
create policy analytics_events_insert on public.analytics_events for insert to authenticated
  with check (private.is_active() and user_id = (select auth.uid()));
create policy analytics_events_admin_select on public.analytics_events for select to authenticated
  using (private.is_admin());

-- Signed-out visitors get nothing beyond the community config.
revoke all on all tables in schema public from anon;
grant select on public.platform_config to anon;

-- >>>>>>>>>>>>>>>>>>>> 20261127010000_video_metrics.sql
-- =============================================================================
-- Video performance metrics (external data: TikTok Seller Center, manual, future official API)
-- Kept SEPARATE from internal usage analytics (analytics_events): these are sales/funnel numbers
-- reported by TikTok, imported by the store owner or by an admin, always tagged with the source.
-- =============================================================================

create table public.metric_import_batches (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid references public.stores(id) on delete set null,
  source      text not null check (source in ('tiktok_seller_center_local', 'manual', 'tiktok_partner_api')),
  file_name   text not null default '' check (char_length(file_name) <= 200),
  format      text not null default '' check (char_length(format) <= 80),
  rows_count  integer not null default 0 check (rows_count between 0 and 100000),
  read_at     timestamptz,
  imported_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index metric_import_batches_created_idx on public.metric_import_batches (created_at desc);

-- Only numbers inside `metrics` (no names, handles or free text from TikTok).
create or replace function private.is_numeric_object(j jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(j) = 'object'
     and (select count(*) from jsonb_object_keys(j)) <= 80
     and not exists (
       select 1 from jsonb_each(j) e
       where jsonb_typeof(e.value) <> 'number' or e.key !~ '^[a-zA-Z0-9_]{1,60}$'
     );
$$;

create table public.video_metrics (
  id               uuid primary key default gen_random_uuid(),
  batch_id         uuid references public.metric_import_batches(id) on delete cascade,
  store_id         uuid references public.stores(id) on delete cascade,
  tiktok_video_id  text not null check (tiktok_video_id ~ '^\d{15,22}$'),
  kind             text not null default 'organic' check (kind in ('organic', 'ad')),
  period           text not null check (period in ('1d', '7d', '28d')),
  collected_on     date not null,
  source           text not null check (source in ('tiktok_seller_center_local', 'manual', 'tiktok_partner_api')),
  gmv_brl          numeric(14, 2) check (gmv_brl is null or gmv_brl >= 0),
  orders           integer check (orders is null or orders >= 0),
  items_sold       integer check (items_sold is null or items_sold >= 0),
  views            bigint check (views is null or views >= 0),
  impressions      bigint check (impressions is null or impressions >= 0),
  clicks           bigint check (clicks is null or clicks >= 0),
  ctr              numeric(10, 6) check (ctr is null or ctr >= 0),
  conversion_rate  numeric(10, 6) check (conversion_rate is null or conversion_rate >= 0),
  ad_cost_brl      numeric(14, 2) check (ad_cost_brl is null or ad_cost_brl >= 0),
  ad_roi           numeric(10, 4),
  title            text check (title is null or char_length(title) <= 90),
  posted_on        date,
  metrics          jsonb not null default '{}'::jsonb check (private.is_numeric_object(metrics)),
  imported_by      uuid references auth.users(id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  -- Re-importing the same file never duplicates numbers (last import wins via upsert).
  constraint video_metrics_unique_reading unique nulls not distinct (store_id, tiktok_video_id, kind, period, collected_on, source)
);
create index video_metrics_store_idx on public.video_metrics (store_id, collected_on desc);
create index video_metrics_ranking_idx on public.video_metrics (period, collected_on desc, gmv_brl desc nulls last);

-- Store owners import for their own store; admins import for any store or unassigned.
create or replace function private.guard_video_metrics()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then
    return new;
  end if;
  if new.store_id is null or not private.owns_store(new.store_id) then
    raise exception 'Importe métricas apenas para a sua própria loja.' using errcode = '42501';
  end if;
  if new.source = 'tiktok_partner_api' then
    raise exception 'Métricas da API oficial são gravadas apenas pelo servidor.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger video_metrics_guard before insert or update on public.video_metrics
  for each row execute function private.guard_video_metrics();

create or replace function private.guard_metric_batches()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then return new; end if;
  if new.store_id is null or not private.owns_store(new.store_id) then
    raise exception 'Importe métricas apenas para a sua própria loja.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger metric_import_batches_guard before insert on public.metric_import_batches
  for each row execute function private.guard_metric_batches();

alter table public.metric_import_batches enable row level security;
alter table public.video_metrics enable row level security;

create policy metric_import_batches_select on public.metric_import_batches for select to authenticated
  using (private.is_admin() or (private.is_active() and store_id is not null and private.owns_store(store_id)));
create policy metric_import_batches_insert on public.metric_import_batches for insert to authenticated
  with check (private.is_active() and imported_by = (select auth.uid()));

create policy video_metrics_select on public.video_metrics for select to authenticated
  using (private.is_admin() or (private.is_active() and store_id is not null and private.owns_store(store_id)));
create policy video_metrics_insert on public.video_metrics for insert to authenticated
  with check (private.is_active() and imported_by = (select auth.uid()));
create policy video_metrics_update on public.video_metrics for update to authenticated
  using (private.is_admin() or (private.is_active() and store_id is not null and private.owns_store(store_id)))
  with check (imported_by = (select auth.uid()));
create policy video_metrics_admin_delete on public.video_metrics for delete to authenticated
  using (private.is_admin());

revoke all on public.metric_import_batches, public.video_metrics from anon;

-- Ranking of the best-converting videos from the most recent reading of each video.
create or replace function public.top_videos(p_store_id uuid default null, p_period text default '28d', p_limit integer default 20)
returns table (
  tiktok_video_id text, store_id uuid, kind text, collected_on date, source text,
  gmv_brl numeric, orders integer, views bigint, clicks bigint, ctr numeric, conversion_rate numeric,
  ad_cost_brl numeric, ad_roi numeric, title text
)
language sql stable security invoker set search_path = '' as $$
  select * from (
    select distinct on (m.tiktok_video_id, m.kind)
           m.tiktok_video_id, m.store_id, m.kind, m.collected_on, m.source,
           m.gmv_brl, m.orders, m.views, m.clicks, m.ctr, m.conversion_rate, m.ad_cost_brl, m.ad_roi, m.title
    from public.video_metrics m
    where m.period = p_period and (p_store_id is null or m.store_id = p_store_id)
    order by m.tiktok_video_id, m.kind, m.collected_on desc
  ) latest
  order by latest.gmv_brl desc nulls last, latest.orders desc nulls last
  limit greatest(1, least(p_limit, 200))
$$;
-- security invoker: RLS of video_metrics decides what each caller sees.
revoke all on function public.top_videos(uuid, text, integer) from public, anon;
grant execute on function public.top_videos(uuid, text, integer) to authenticated;

-- >>>>>>>>>>>>>>>>>>>> 20261127020000_app_integration.sql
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

-- >>>>>>>>>>>>>>>>>>>> 20261127030000_explicit_grants.sql
-- Explicit Data API grants (Supabase guidance: tables created with SQL may not be
-- exposed to the API automatically on newer projects). Additive and idempotent.
-- Who sees/changes which ROW is still decided by RLS + private.guard_* triggers;
-- these grants only let the "authenticated" role reach the tables at all.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- Visitors (not signed in) only read the public community config.
grant select on public.platform_config to anon;

-- >>>>>>>>>>>>>>>>>>>> 20261127040000_admin_emails.sql
-- Admin e-mails of the platform (decision of 2026-11-27): the owner uses the
-- accounts lojafirenzer@gmail.com and lojafirezer@gmail.com (the previous
-- aloacaicolinas@gmail.com cannot enable 2-step verification). Additive and
-- idempotent: redefines the list and promotes already-confirmed accounts.
create or replace function private.bootstrap_admin_emails()
returns text[] language sql immutable set search_path = '' as $$
  select array['lojafirenzer@gmail.com', 'lojafirezer@gmail.com']::text[]
$$;

insert into public.admin_users (user_id, level)
select u.id, 'super_admin' from auth.users u
where u.email_confirmed_at is not null and lower(u.email) = any (private.bootstrap_admin_emails())
on conflict (user_id) do nothing;

-- >>>>>>>>>>>>>>>>>>>> 20261127050000_intelligence.sql
-- Mansory Intelligence (first delivery): AdsPower profile per store, screenshot captures read by
-- Claude, and private evidence storage. Admin-only. Additive and idempotent.

-- 1. AdsPower profile linked to a store ------------------------------------------------------------
create table if not exists public.store_browser_profiles (
  store_id            uuid primary key references public.stores(id) on delete cascade,
  adspower_profile_id text not null check (adspower_profile_id ~ '^[A-Za-z0-9]{4,32}$'),
  profile_label       text not null default '' check (char_length(profile_label) <= 120),
  linked_by           uuid references auth.users(id) on delete set null default auth.uid(),
  linked_at           timestamptz not null default now()
);
alter table public.store_browser_profiles enable row level security;

drop policy if exists store_browser_profiles_admin on public.store_browser_profiles;
create policy store_browser_profiles_admin on public.store_browser_profiles
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- 2. Captures (immutable audit trail) -------------------------------------------------------------
create table if not exists public.intelligence_captures (
  id                  uuid primary key default gen_random_uuid(),
  store_id            uuid not null references public.stores(id) on delete cascade,
  adspower_profile_id text not null check (adspower_profile_id ~ '^[A-Za-z0-9]{4,32}$'),
  page                text not null check (page in ('produtos')),
  status              text not null check (status in ('ok', 'precisa_login', 'erro', 'loja_divergente')),
  captured_at         timestamptz not null default now(),
  operator_id         uuid not null default auth.uid() references auth.users(id) on delete restrict,
  evidence_path       text not null default '' check (char_length(evidence_path) <= 300),
  image_sha256        text not null default '' check (image_sha256 ~ '^([0-9a-f]{64})?$'),
  visible_store_name  text not null default '' check (char_length(visible_store_name) <= 160),
  store_matches       boolean,
  confidence          numeric(4,3) check (confidence between 0 and 1),
  extracted           jsonb not null default '{}'::jsonb check (jsonb_typeof(extracted) = 'object'),
  doubtful_fields     text[] not null default '{}',
  model               text not null default '' check (char_length(model) <= 80),
  input_tokens        integer not null default 0 check (input_tokens >= 0),
  output_tokens       integer not null default 0 check (output_tokens >= 0),
  error               text not null default '' check (char_length(error) <= 500)
);
create index if not exists intelligence_captures_store_idx on public.intelligence_captures (store_id, captured_at desc);
alter table public.intelligence_captures enable row level security;

drop policy if exists intelligence_captures_admin_select on public.intelligence_captures;
create policy intelligence_captures_admin_select on public.intelligence_captures
  for select to authenticated using (private.is_admin());
drop policy if exists intelligence_captures_admin_insert on public.intelligence_captures;
create policy intelligence_captures_admin_insert on public.intelligence_captures
  for insert to authenticated with check (private.is_admin() and operator_id = auth.uid());

create or replace function private.guard_intelligence_captures()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Capturas são registros de auditoria e não podem ser alteradas.' using errcode = '42501';
end;
$$;
drop trigger if exists guard_intelligence_captures on public.intelligence_captures;
create trigger guard_intelligence_captures before update on public.intelligence_captures
  for each row execute function private.guard_intelligence_captures();

grant select, insert, update, delete on public.store_browser_profiles to authenticated;
grant select, insert on public.intelligence_captures to authenticated;
-- Default privileges would also grant update/delete: captures are append-only.
revoke update, delete, truncate on public.intelligence_captures from anon, authenticated;
revoke all on public.store_browser_profiles from anon;
revoke all on public.intelligence_captures from anon;

-- 3. Private evidence bucket (screenshots) --------------------------------------------------------
-- The storage schema is created by the Storage service, which starts after migrations in a local
-- `supabase start`. In hosted projects it already exists, so this block applies there.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'storage schema not present: skipping intelligence-evidence bucket';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('intelligence-evidence', 'intelligence-evidence', false, 3145728, array['image/jpeg', 'image/png'])
  on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg', 'image/png'];

  execute 'drop policy if exists intelligence_evidence_admin_read on storage.objects';
  execute $p$create policy intelligence_evidence_admin_read on storage.objects
    for select to authenticated using (bucket_id = 'intelligence-evidence' and private.is_admin())$p$;
  execute 'drop policy if exists intelligence_evidence_admin_insert on storage.objects';
  execute $p$create policy intelligence_evidence_admin_insert on storage.objects
    for insert to authenticated with check (bucket_id = 'intelligence-evidence' and private.is_admin())$p$;
end;
$$;

-- >>>>>>>>>>>>>>>>>>>> 20261127060000_publication.sql
-- Mansory Intelligence (delivery 2): publication jobs in the Seller Center, their steps, and the store
-- owner's consent to automation. Admin-only jobs; consent only by the owner. Additive and idempotent.

-- 1. Owner consent on the store ----------------------------------------------------------------------
alter table public.stores add column if not exists automation_consent_at timestamptz;
alter table public.stores add column if not exists automation_consent_by uuid references auth.users(id) on delete set null;

create or replace function private.guard_store_automation_consent()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.automation_consent_at is distinct from old.automation_consent_at
     or new.automation_consent_by is distinct from old.automation_consent_by then
    if (select auth.uid()) is distinct from old.owner_id then
      raise exception 'Só o dono da loja pode dar ou retirar o aceite da automação.' using errcode = '42501';
    end if;
    if new.automation_consent_at is not null and new.automation_consent_by is distinct from (select auth.uid()) then
      raise exception 'O aceite precisa ser registrado pelo próprio dono.' using errcode = '42501';
    end if;
    if new.automation_consent_at is null then
      new.automation_consent_by := null;
    else
      new.automation_consent_at := now();
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_store_automation_consent on public.stores;
create trigger guard_store_automation_consent before update on public.stores
  for each row execute function private.guard_store_automation_consent();

-- 1b. Confirmation by the Mansory agent (verified on screen after an admin-approved publication) --------
alter table public.commission_campaigns drop constraint if exists commission_campaigns_confirmation_source_check;
alter table public.commission_campaigns add constraint commission_campaigns_confirmation_source_check
  check (confirmation_source in ('pending', 'seller_manual', 'tiktok_official_api', 'mansory_agent'));
alter table public.external_operations drop constraint if exists external_operations_confirmation_source_check;
alter table public.external_operations add constraint external_operations_confirmation_source_check
  check (confirmation_source in ('pending', 'seller_manual', 'tiktok_official_api', 'mansory_agent'));

-- 2. Jobs ---------------------------------------------------------------------------------------------
create table if not exists public.tiktok_publication_jobs (
  id                  uuid primary key default gen_random_uuid(),
  store_id            uuid not null references public.stores(id) on delete cascade,
  flow                text not null check (flow in ('colaboracao_direcionada', 'cupom_vendedor')),
  reference_type      text not null check (reference_type in ('commission_campaign', 'official_coupon')),
  reference_id        uuid not null,
  sample_campaign_id  uuid,
  status              text not null default 'na_fila' check (status in
                        ('na_fila', 'preenchendo', 'aguardando_aprovacao', 'publicando', 'concluida', 'recusada', 'precisa_humano', 'falhou')),
  requested_by        uuid not null default auth.uid() references auth.users(id) on delete restrict,
  approved_by         uuid references auth.users(id) on delete restrict,
  approved_at         timestamptz,
  rejection_reason    text not null default '' check (char_length(rejection_reason) <= 300),
  result_external_id  text not null default '' check (char_length(result_external_id) <= 128),
  result_link         text not null default '' check (result_link = '' or (result_link ~ '^https://' and char_length(result_link) <= 600)),
  summary             text not null default '' check (char_length(summary) <= 1500),
  error               text not null default '' check (char_length(error) <= 500),
  steps_count         integer not null default 0 check (steps_count >= 0),
  input_tokens        integer not null default 0 check (input_tokens >= 0),
  output_tokens       integer not null default 0 check (output_tokens >= 0),
  -- What Claude filled in (snapshot) and a fingerprint of the campaign/coupon at fill time.
  brief               jsonb not null default '{}'::jsonb check (jsonb_typeof(brief) = 'object' and pg_column_size(brief) <= 8000),
  reference_fingerprint text not null default '',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists tiktok_publication_jobs_store_idx on public.tiktok_publication_jobs (store_id, created_at desc);
alter table public.tiktok_publication_jobs enable row level security;

drop policy if exists tiktok_publication_jobs_admin on public.tiktok_publication_jobs;
create policy tiktok_publication_jobs_admin on public.tiktok_publication_jobs
  for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- Fingerprint of what the seller registered (ignores status/link/confirmation fields the result fills in).
create or replace function private.publication_reference_fingerprint(p_type text, p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(case p_type
    when 'commission_campaign' then (
      select md5((to_jsonb(c) - array['id', 'operation_id', 'owner_id', 'created_at', 'updated_at', 'official_link', 'external_id',
        'internal_status', 'external_status_confirmed', 'confirmed_by', 'confirmed_at', 'confirmation_evidence',
        'confirmation_source', 'creator_visible'])::text)
      from public.commission_campaigns c where c.id = p_id)
    when 'official_coupon' then (
      select md5((to_jsonb(c) - array['id', 'operation_id', 'owner_id', 'created_at', 'updated_at', 'official_link', 'external_id',
        'internal_status', 'external_status_confirmed', 'confirmed_by', 'confirmed_at', 'confirmation_evidence',
        'creator_visible'])::text)
      from public.official_coupons c where c.id = p_id)
  end, '');
$$;
revoke all on function private.publication_reference_fingerprint(text, uuid) from public, anon;
-- Called by private.guard_publication_jobs (runs as the caller); schema private is not exposed by the Data API.
grant execute on function private.publication_reference_fingerprint(text, uuid) to authenticated;

create or replace function private.guard_publication_jobs()
returns trigger language plpgsql set search_path = '' as $$
declare
  allowed boolean;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'na_fila' or new.approved_by is not null or new.brief <> '{}'::jsonb or new.reference_fingerprint <> '' then
      raise exception 'Tarefa nova começa na fila, sem aprovação.' using errcode = '42501';
    end if;
    if new.requested_by is distinct from (select auth.uid()) then
      raise exception 'A tarefa é registrada em nome de quem a pediu.' using errcode = '42501';
    end if;
    if not exists (select 1 from public.stores s where s.id = new.store_id and s.automation_consent_at is not null) then
      raise exception 'O dono da loja ainda não deu o aceite da automação.' using errcode = '42501';
    end if;
    if not exists (select 1 from public.store_browser_profiles p where p.store_id = new.store_id) then
      raise exception 'A loja não tem perfil do AdsPower ligado.' using errcode = '42501';
    end if;
    if not (
      (new.flow = 'colaboracao_direcionada' and new.reference_type = 'commission_campaign'
        and exists (select 1 from public.commission_campaigns c where c.id = new.reference_id and c.store_id = new.store_id))
      or (new.flow = 'cupom_vendedor' and new.reference_type = 'official_coupon'
        and exists (select 1 from public.official_coupons c where c.id = new.reference_id and c.store_id = new.store_id))
    ) then
      raise exception 'A campanha ou cupom não existe nesta loja.' using errcode = '42501';
    end if;
    -- One live task per campaign/coupon, and never a second publication of the same one.
    if exists (select 1 from public.tiktok_publication_jobs j
               where j.reference_type = new.reference_type and j.reference_id = new.reference_id
                 and j.status not in ('recusada', 'falhou')) then
      raise exception 'Já existe tarefa em andamento ou publicação concluída para esta campanha/cupom.' using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE
  if old.status in ('concluida', 'recusada', 'falhou') then
    raise exception 'Tarefa encerrada não pode ser alterada.' using errcode = '42501';
  end if;
  if new.store_id <> old.store_id or new.flow <> old.flow or new.reference_type <> old.reference_type
     or new.reference_id <> old.reference_id or new.requested_by <> old.requested_by
     or new.created_at <> old.created_at then
    raise exception 'Dados de origem da tarefa não podem mudar.' using errcode = '42501';
  end if;
  if new.status <> old.status then
    allowed := (old.status, new.status) in (
      ('na_fila', 'preenchendo'),
      ('preenchendo', 'aguardando_aprovacao'), ('preenchendo', 'precisa_humano'), ('preenchendo', 'falhou'),
      ('aguardando_aprovacao', 'publicando'), ('aguardando_aprovacao', 'recusada'),
      ('publicando', 'concluida'), ('publicando', 'precisa_humano'), ('publicando', 'falhou'),
      ('precisa_humano', 'preenchendo'), ('precisa_humano', 'falhou'), ('precisa_humano', 'recusada')
    );
    if not allowed then
      raise exception 'Mudança de status não permitida: % → %', old.status, new.status using errcode = '42501';
    end if;
  end if;
  -- Snapshot: written only when (re)starting the fill; the fingerprint is always computed here.
  if new.status = 'preenchendo' and old.status in ('na_fila', 'precisa_humano') then
    new.reference_fingerprint := private.publication_reference_fingerprint(new.reference_type, new.reference_id);
  elsif new.brief is distinct from old.brief or new.reference_fingerprint is distinct from old.reference_fingerprint then
    raise exception 'O conteúdo preenchido só é registrado ao começar o preenchimento.' using errcode = '42501';
  end if;
  if new.status = 'publicando' and old.status = 'aguardando_aprovacao' then
    if new.approved_by is distinct from (select auth.uid()) then
      raise exception 'A publicação exige a aprovação registrada do admin.' using errcode = '42501';
    end if;
    if new.reference_fingerprint = '' or new.reference_fingerprint
       is distinct from private.publication_reference_fingerprint(new.reference_type, new.reference_id) then
      raise exception 'A campanha ou cupom mudou depois do preenchimento. Recuse e preencha de novo.' using errcode = '42501';
    end if;
    new.approved_at := now();
  elsif new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at then
    raise exception 'A aprovação só é registrada ao publicar.' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists guard_publication_jobs on public.tiktok_publication_jobs;
create trigger guard_publication_jobs before insert or update on public.tiktok_publication_jobs
  for each row execute function private.guard_publication_jobs();

-- 3. Steps (append-only) -------------------------------------------------------------------------------
create table if not exists public.tiktok_publication_steps (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references public.tiktok_publication_jobs(id) on delete cascade,
  n             integer not null check (n between 1 and 200),
  phase         text not null check (phase in ('preencher', 'publicar')),
  action        jsonb not null check (jsonb_typeof(action) = 'object'),
  evidence_path text not null check (char_length(evidence_path) between 1 and 300),
  created_at    timestamptz not null default now(),
  unique (job_id, n)
);
alter table public.tiktok_publication_steps enable row level security;
drop policy if exists tiktok_publication_steps_admin_select on public.tiktok_publication_steps;
create policy tiktok_publication_steps_admin_select on public.tiktok_publication_steps
  for select to authenticated using (private.is_admin());
drop policy if exists tiktok_publication_steps_admin_insert on public.tiktok_publication_steps;
create policy tiktok_publication_steps_admin_insert on public.tiktok_publication_steps
  for insert to authenticated with check (private.is_admin());

grant select, insert, update on public.tiktok_publication_jobs to authenticated;
revoke delete, truncate on public.tiktok_publication_jobs from authenticated;
grant select, insert on public.tiktok_publication_steps to authenticated;
revoke update, delete, truncate on public.tiktok_publication_steps from authenticated;
revoke all on public.tiktok_publication_jobs from anon;
revoke all on public.tiktok_publication_steps from anon;


-- 4. Result of a confirmed publication lands on the seller's own record -------------------------------
-- Admins cannot edit seller campaigns (RLS + guard_external_operations_admin). The only path is this
-- trigger: when a job goes publicando → concluida (verified on screen after admin approval), the
-- referenced campaign/coupon and its external operation get the link, ID and source 'mansory_agent'.
create or replace function private.apply_publication_result()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  op_id uuid;
  evidence text := format('Publicado pelo agente Mansory com aprovação do admin; confirmado na tela (tarefa %s).', new.id);
  to_internal text;
  to_external text;
begin
  if not (old.status = 'publicando' and new.status = 'concluida') then
    return new;
  end if;
  if new.reference_type = 'commission_campaign' then
    to_internal := 'Convite enviado';
    to_external := 'Colaboração ativa e comissão confirmada';
    update public.commission_campaigns c set
      official_link = case when new.result_link <> '' then new.result_link else c.official_link end,
      external_id = case when new.result_external_id <> '' then new.result_external_id else c.external_id end,
      internal_status = to_internal,
      external_status_confirmed = to_external,
      confirmed_by = 'Agente Mansory',
      confirmed_at = now(),
      confirmation_evidence = evidence,
      confirmation_source = 'mansory_agent',
      updated_at = now()
    where c.id = new.reference_id and c.store_id = new.store_id
    returning c.operation_id into op_id;
  else
    to_internal := 'Disponível para Creators';
    to_external := 'Cupom confirmado no TikTok Shop';
    update public.official_coupons c set
      official_link = case when new.result_link <> '' then new.result_link else c.official_link end,
      external_id = case when new.result_external_id <> '' then new.result_external_id else c.external_id end,
      internal_status = to_internal,
      external_status_confirmed = to_external,
      confirmed_by = 'Agente Mansory',
      confirmed_at = now(),
      confirmation_evidence = evidence,
      updated_at = now()
    where c.id = new.reference_id and c.store_id = new.store_id
    returning c.operation_id into op_id;
  end if;
  if op_id is not null then
    perform set_config('mansory.applying_publication', 'on', true);
    update public.external_operations o set
      official_link = case when new.result_link <> '' then new.result_link else o.official_link end,
      external_id = case when new.result_external_id <> '' then new.result_external_id else o.external_id end,
      internal_status = to_internal,
      external_status_confirmed = to_external,
      confirmed_by = 'Agente Mansory',
      confirmation_evidence = evidence,
      confirmation_source = 'mansory_agent',
      history = o.history || jsonb_build_array(jsonb_build_object(
        'timestamp', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
        'actor', 'Agente Mansory', 'actorRole', 'Sistema',
        'action', 'Publicado no TikTok Shop pelo agente (aprovado pelo admin)',
        'fromInternal', o.internal_status, 'toInternal', to_internal,
        'fromExternal', o.external_status_confirmed, 'toExternal', to_external,
        'evidence', evidence)),
      updated_at = now()
    where o.id = op_id;
    perform set_config('mansory.applying_publication', 'off', true);
  end if;
  return new;
end;
$$;
revoke all on function private.apply_publication_result() from public, anon, authenticated;
drop trigger if exists apply_publication_result on public.tiktok_publication_jobs;
create trigger apply_publication_result after update on public.tiktok_publication_jobs
  for each row execute function private.apply_publication_result();

-- The admin guard on external operations lets only the trigger above through (flag set inside it;
-- PostgREST clients cannot run SET).
create or replace function private.guard_external_operations_admin()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('mansory.applying_publication', true), '') = 'on' then
    return new;
  end if;
  if private.is_admin() and old.owner_id <> (select auth.uid()) then
    if (to_jsonb(new) - array['divergence_flag', 'divergence_note', 'history', 'updated_at'])
       is distinct from (to_jsonb(old) - array['divergence_flag', 'divergence_note', 'history', 'updated_at']) then
      raise exception 'A administração só registra divergências nas operações do seller.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- >>>>>>>>>>>>>>>>>>>> 20261202010000_creator_gmv_lives.sql
-- =============================================================================
-- Creators: live area unlocked per creator by the admin; prizes/ranking by GMV.
-- Additive and idempotent.
--   * creators.live_access: false by default; only admins change it (guard trigger).
--   * public.creator_gmv_ranking(period, limit): approved creators ranked by the GMV of their
--     approved videos. The link creator → video is the TikTok video ID inside the link the
--     creator sent (video_submissions.canonical_url) matched to video_metrics (Leitor do Seller).
--   * public.top_selling_videos(period, limit): videos with the highest GMV, for creators to study.
-- Both functions return no PII (only public name/@ and numbers).
-- =============================================================================

alter table public.creators add column if not exists live_access boolean not null default false;

-- Same rules as before + live_access is team-controlled.
create or replace function private.guard_creators()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.verification_status <> 'Em verificação pela equipe'
       or new.tier <> 'Produtor IA' or new.strikes <> 0 or new.valid_videos_total <> 0
       or new.gmv_total_brl <> 0 or new.rejection_reason <> '' or new.live_access then
      raise exception 'Somente a equipe Mansory define status, nível e indicadores do creator.'
        using errcode = '42501';
    end if;
    -- The referral code is always generated by the database.
    new.referral_code := 'CR' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  else
    if new.user_id <> old.user_id
       or new.verification_status <> old.verification_status
       or new.tier <> old.tier or new.strikes <> old.strikes
       or new.valid_videos_total <> old.valid_videos_total
       or new.gmv_total_brl <> old.gmv_total_brl
       or new.referral_code <> old.referral_code
       or new.rejection_reason <> old.rejection_reason
       or new.live_access <> old.live_access then
      raise exception 'Somente a equipe Mansory altera status, nível e indicadores do creator.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- TikTok video ID inside a video link (https://www.tiktok.com/@user/video/<id>), or null.
create or replace function private.tiktok_video_id(url text)
returns text language sql immutable set search_path = '' as $$
  select substring(coalesce(url, '') from '/video/([0-9]{15,22})(?:[/?#]|$)');
$$;

-- Latest reading per video for a period (largest GMV among kinds/stores of that day: no double count).
create or replace function private.latest_video_gmv(p_period text)
returns table (tiktok_video_id text, gmv_brl numeric, orders integer, views bigint, ctr numeric,
               conversion_rate numeric, title text, store_id uuid, collected_on date)
language sql stable security definer set search_path = '' as $$
  select distinct on (m.tiktok_video_id)
         m.tiktok_video_id, m.gmv_brl, m.orders, m.views, m.ctr, m.conversion_rate,
         coalesce(m.title, (select t.title from public.video_metrics t
                             where t.tiktok_video_id = m.tiktok_video_id and t.title is not null
                             order by t.collected_on desc limit 1)),
         m.store_id, m.collected_on
    from public.video_metrics m
   where m.period = p_period and m.gmv_brl is not null
   order by m.tiktok_video_id, m.collected_on desc, m.gmv_brl desc;
$$;

create or replace function public.creator_gmv_ranking(p_period text default '28d', p_limit integer default 20)
returns table (rank integer, creator_id uuid, name text, tiktok_handle text, gmv_brl numeric,
               orders bigint, videos integer, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.is_active() then
    raise exception 'Entre na sua conta para ver o ranking.' using errcode = '42501';
  end if;
  if p_period not in ('7d', '28d') then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;
  return query
  with subs as (
    select distinct on (private.tiktok_video_id(s.canonical_url))
           s.creator_id, private.tiktok_video_id(s.canonical_url) as vid
      from public.video_submissions s
     where s.status = 'aprovado' and private.tiktok_video_id(s.canonical_url) is not null
     order by private.tiktok_video_id(s.canonical_url), s.created_at
  ), agg as (
    select s.creator_id, sum(v.gmv_brl) as gmv, sum(coalesce(v.orders, 0))::bigint as ord, count(*)::integer as n
      from subs s
      join private.latest_video_gmv(p_period) v on v.tiktok_video_id = s.vid
     group by s.creator_id
    having sum(v.gmv_brl) > 0
  )
  select (rank() over (order by a.gmv desc))::integer, c.user_id, c.name, c.tiktok_handle,
         a.gmv, a.ord, a.n, c.user_id = (select auth.uid())
    from agg a
    join public.creators c on c.user_id = a.creator_id
   where c.verification_status = 'Aprovado'
   order by a.gmv desc, c.name
   limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$$;

create or replace function public.top_selling_videos(p_period text default '28d', p_limit integer default 12)
returns table (tiktok_video_id text, title text, gmv_brl numeric, orders integer, views bigint, ctr numeric,
               conversion_rate numeric, store_name text, creator_name text, video_url text, collected_on date)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.is_active() then
    raise exception 'Entre na sua conta para ver os vídeos.' using errcode = '42501';
  end if;
  if p_period not in ('7d', '28d') then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;
  return query
  select v.tiktok_video_id, v.title, v.gmv_brl, v.orders, v.views, v.ctr, v.conversion_rate,
         st.name, c.name, sub.canonical_url, v.collected_on
    from private.latest_video_gmv(p_period) v
    left join public.stores st on st.id = v.store_id
    left join lateral (
      select s.creator_id, s.canonical_url from public.video_submissions s
       where s.status = 'aprovado' and private.tiktok_video_id(s.canonical_url) = v.tiktok_video_id
       order by s.created_at limit 1
    ) sub on true
    left join public.creators c on c.user_id = sub.creator_id and c.verification_status = 'Aprovado'
   where v.gmv_brl > 0
   order by v.gmv_brl desc
   limit least(greatest(coalesce(p_limit, 12), 1), 50);
end;
$$;

revoke all on function private.tiktok_video_id(text) from public, anon;
revoke all on function private.latest_video_gmv(text) from public, anon;
revoke all on function public.creator_gmv_ranking(text, integer) from public, anon;
revoke all on function public.top_selling_videos(text, integer) from public, anon;
grant execute on function private.tiktok_video_id(text) to authenticated;
grant execute on function public.creator_gmv_ranking(text, integer) to authenticated;
grant execute on function public.top_selling_videos(text, integer) to authenticated;

-- >>>>>>>>>>>>>>>>>>>> 20261202020000_creator_address.sql
-- =============================================================================
-- Endereço completo do criador (dado pessoal) em creator_private: só o dono e o admin leem
-- (políticas existentes da tabela). Aditiva e idempotente.
-- O cadastro exige o endereço no formulário; o banco garante formato e tamanho.
-- =============================================================================

alter table public.creator_private
  add column if not exists cep text not null default ''
    check (cep = '' or cep ~ '^[0-9]{8}$'),
  add column if not exists street text not null default ''
    check (char_length(street) <= 160),
  add column if not exists street_number text not null default ''
    check (char_length(street_number) <= 20),
  add column if not exists complement text not null default ''
    check (char_length(complement) <= 80),
  add column if not exists district text not null default ''
    check (char_length(district) <= 100),
  add column if not exists city text not null default ''
    check (char_length(city) <= 100);

-- >>>>>>>>>>>>>>>>>>>> 20261203010000_campaign_creator_filters.sql
-- =============================================================================
-- Filtros de criadores por campanha + localização (cidade/UF) para o lojista. Aditiva e idempotente.
--   * products.creator_filter_rules: regras escolhidas pelo lojista ao publicar a campanha
--     (UF, cidade, pontuação, vídeos, seguidores). O dono do produto grava (RLS + guard existentes).
--   * public.creator_filter_profiles(): para donos de loja aprovada e para o admin, só dos criadores
--     APROVADOS: cidade, UF e os indicadores de pontuação (0-100). Nunca rua, número, CEP, contato
--     ou documento (decisão do dono, 02/12). Os indicadores não são PII; antes só o próprio criador via.
-- =============================================================================

alter table public.products
  add column if not exists creator_filter_rules jsonb
    check (creator_filter_rules is null or jsonb_typeof(creator_filter_rules) = 'object');

create or replace function public.creator_filter_profiles()
returns table (user_id uuid, uf text, city text, video_quality integer, consistency integer,
               commercial integer, compliance integer, live_quality integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.is_active() then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  if not private.is_admin() and not exists (
    select 1 from public.stores s
     where s.owner_id = (select auth.uid()) and s.verification_status = 'Aprovada'
  ) then
    raise exception 'Somente lojistas com loja aprovada filtram criadores por localização.' using errcode = '42501';
  end if;
  return query
  select c.user_id, coalesce(p.uf, ''), coalesce(p.city, ''),
         sc.video_quality, sc.consistency, sc.commercial, sc.compliance, sc.live_quality
    from public.creators c
    left join public.creator_private p on p.user_id = c.user_id
    left join public.creator_scores sc on sc.creator_id = c.user_id
   where c.verification_status = 'Aprovado';
end;
$$;

revoke all on function public.creator_filter_profiles() from public, anon;
grant execute on function public.creator_filter_profiles() to authenticated;
