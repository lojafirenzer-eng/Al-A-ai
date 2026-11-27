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
