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
