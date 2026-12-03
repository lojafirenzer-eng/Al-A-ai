/**
 * Regras de filtro de criadores por campanha (products.creator_filter_rules) e localização
 * cidade/UF vinda de public.creator_locations(). PURE.
 */
import { BRAZIL_UFS } from './address.ts';
import type { CampaignCreatorFilterRules } from '../state/types.ts';

const n = (v: unknown, max: number) => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(max, Math.max(0, Math.round(x))) : 0;
};

/** Versão limpa para gravar/usar; null se não for um objeto. */
export function sanitizeFilterRules(raw: unknown): CampaignCreatorFilterRules | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const ufs = Array.isArray(r.allowedUfs) ? r.allowedUfs : [];
  const allowedUfs = [...new Set(ufs.map((u) => String(u).toUpperCase()))].filter((u) =>
    (BRAZIL_UFS as readonly string[]).includes(u)
  );
  return {
    allowedUfs,
    cityQuery: String(r.cityQuery ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
    minScore: n(r.minScore, 1000),
    minVideosPosted: n(r.minVideosPosted, 10000),
    minSamplesAccepted: n(r.minSamplesAccepted, 10000),
    requireAvailableForSamples: r.requireAvailableForSamples === true,
    requireLiveHistory: r.requireLiveHistory === true,
    minFollowers: n(r.minFollowers, 100_000_000),
  };
}

export interface CreatorFilterProfile {
  user_id: string;
  uf: string;
  city: string;
  video_quality: number | null;
  consistency: number | null;
  commercial: number | null;
  compliance: number | null;
  live_quality: number | null;
}

type Indicators = { videoQuality: number; consistency: number; commercial: number; compliance: number; liveQuality: number };

/**
 * Junta cidade/UF e indicadores de pontuação (só de criadores aprovados, sem rua/CEP) aos criadores.
 * Quem não informou fica sem UF (antes o app inventava 'SP' e o filtro errava).
 * O próprio perfil não muda: vem da área protegida e da pontuação do dono.
 */
export function mergeCreatorFilterProfiles<T extends { id: string; uf?: string; city?: string; scoreIndicators?: Indicators }>(
  creators: T[],
  profiles: CreatorFilterProfile[],
  myUid: string | null | undefined
): T[] {
  const byId = new Map(profiles.map((l) => [l.user_id, l]));
  return creators.map((c) => {
    if (c.id === myUid) return c;
    const p = byId.get(c.id);
    if (!p) return { ...c, uf: '', city: undefined };
    const has = p.video_quality != null;
    return {
      ...c,
      uf: p.uf || '',
      city: p.city || undefined,
      ...(has && c.scoreIndicators
        ? {
            scoreIndicators: {
              videoQuality: Number(p.video_quality),
              consistency: Number(p.consistency),
              commercial: Number(p.commercial),
              compliance: Number(p.compliance),
              liveQuality: Number(p.live_quality),
            },
          }
        : {}),
    };
  });
}
