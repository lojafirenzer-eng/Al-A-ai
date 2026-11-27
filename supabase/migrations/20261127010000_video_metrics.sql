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
