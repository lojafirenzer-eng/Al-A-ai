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
