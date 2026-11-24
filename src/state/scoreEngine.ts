import {
  QualityBreakdown,
  ScoreIndicators,
  ScoreLevelConfig,
  ScoreWeights,
} from './types.ts';

export function computeCreatorScore(
  indicators: ScoreIndicators,
  weights: ScoreWeights
): number {
  const totalWeight =
    weights.videoQuality +
    weights.consistency +
    weights.commercial +
    weights.compliance +
    weights.liveQuality;

  if (totalWeight <= 0) return 0;

  const weighted0to100 =
    (indicators.videoQuality * weights.videoQuality +
      indicators.consistency * weights.consistency +
      indicators.commercial * weights.commercial +
      indicators.compliance * weights.compliance +
      indicators.liveQuality * weights.liveQuality) /
    totalWeight;

  return Math.max(0, Math.min(1000, Math.round(weighted0to100 * 10)));
}

export function getScoreLevel(
  score: number,
  levels: ScoreLevelConfig[]
): ScoreLevelConfig {
  const sorted = [...levels].sort((a, b) => a.minScore - b.minScore);
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (score >= sorted[i].minScore) return sorted[i];
  }
  return (
    sorted[0] || {
      id: 'bronze',
      name: 'Bronze',
      minScore: 0,
      maxScore: 399,
      benefitsSummary: 'Campanhas abertas e acúmulo de Moedas de Criador.',
    }
  );
}

export function getLiveClubTier(validatedLivesCount: number): {
  name: string;
  nextName: string | null;
  nextTarget: number | null;
} {
  if (validatedLivesCount >= 8) {
    return { name: 'Ao Vivo Parceiro', nextName: null, nextTarget: null };
  }
  if (validatedLivesCount >= 4) {
    return { name: 'Ao Vivo Elite', nextName: 'Ao Vivo Parceiro', nextTarget: 8 };
  }
  if (validatedLivesCount >= 2) {
    return { name: 'Ao Vivo Profissional', nextName: 'Ao Vivo Elite', nextTarget: 4 };
  }
  return { name: 'Ao Vivo Inicial', nextName: 'Ao Vivo Profissional', nextTarget: 2 };
}

/**
 * Sample Auction transparent weighted formula:
 * 40% Creator Score + 30% Oferta de Créditos + 20% Histórico de Campanhas + 10% Compatibilidade com Produto
 */
export function computeSampleAuctionScore(params: {
  creatorScore: number; // 0..1000
  bidCC: number;
  maxBidReferenceCC: number;
  campaignHistoryPct: number; // 0..100
  productMatchPct: number; // 0..100
}): number {
  const scorePart = (Math.min(1000, params.creatorScore) / 1000) * 40;
  const bidNorm = Math.min(1, params.bidCC / Math.max(1, params.maxBidReferenceCC));
  const bidPart = bidNorm * 30;
  const historyPart = (Math.min(100, params.campaignHistoryPct) / 100) * 20;
  const matchPart = (Math.min(100, params.productMatchPct) / 100) * 10;
  return Number((scorePart + bidPart + historyPart + matchPart).toFixed(1));
}

export function evaluateVideoQualityDeterministic(params: {
  tiktokUrl: string;
  fileName: string;
  notes?: string;
}): { total: number; breakdown: QualityBreakdown; feedback: string } {
  const seedStr = `${params.tiktokUrl}|${params.fileName}|${params.notes || ''}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }

  const lower = seedStr.toLowerCase();
  const isLowQualityHint =
    lower.includes('static') ||
    lower.includes('foto') ||
    lower.includes('estatica') ||
    lower.includes('curto');
  const isReviewHint = lower.includes('review') || lower.includes('teste') || lower.includes('rascunho');

  let originality = 19 + (hash % 6);
  let visual = 15 + ((hash >> 3) % 5);
  let productPresentation = 15 + ((hash >> 5) % 5);
  let script = 11 + ((hash >> 7) % 4);
  let audioCaptions = 7 + ((hash >> 9) % 3);
  let commercialStructure = 7 + ((hash >> 11) % 3);

  if (isLowQualityHint) {
    originality = 10;
    visual = 11;
    productPresentation = 10;
    script = 8;
    audioCaptions = 5;
    commercialStructure = 5;
  } else if (isReviewHint) {
    originality = 16;
    visual = 13;
    productPresentation = 14;
    script = 10;
    audioCaptions = 7;
    commercialStructure = 7;
  }

  const total =
    originality + visual + productPresentation + script + audioCaptions + commercialStructure;

  let feedback =
    'Estrutura comercial sólida, gancho nítido nos 3s iniciais e produto em destaque no formato 9:16.';
  if (total < 60) {
    feedback =
      'Reprovado automaticamente: baixa variação visual ou ausência de demonstração ativa e chamada comercial.';
  } else if (total < 75) {
    feedback =
      'Encaminhado para Revisão Humana: critérios parciais atingidos; equipe verificará áudio, iluminação e aderência ao roteiro.';
  }

  return {
    total,
    breakdown: {
      originality,
      visual,
      productPresentation,
      script,
      audioCaptions,
      commercialStructure,
    },
    feedback,
  };
}

export function computeCreatorMatchScore(params: {
  creatorScore: number;
  niches: string[];
  productCategory: string;
  gmvTotalBrl: number;
  hasLiveHistory: boolean;
  aiToolsCount: number;
  compliancePct: number;
  availableForSamples: boolean;
}): { matchPct: number; badgeLabel: 'Excelente' | 'Bom perfil' | 'Compatível' } {
  const nicheScore = params.niches.includes(params.productCategory) ? 28 : 12;
  const scoreWeight = (Math.min(1000, params.creatorScore) / 1000) * 30;
  const gmvWeight = Math.min(15, (params.gmvTotalBrl / 15000) * 15);
  const aiWeight = Math.min(10, params.aiToolsCount * 2.5);
  const liveWeight = params.hasLiveHistory ? 7 : 2;
  const complianceWeight = (Math.min(100, params.compliancePct) / 100) * 6;
  const sampleWeight = params.availableForSamples ? 4 : 0;

  const matchPct = Math.min(
    99,
    Math.max(
      45,
      Math.round(
        nicheScore +
          scoreWeight +
          gmvWeight +
          aiWeight +
          liveWeight +
          complianceWeight +
          sampleWeight
      )
    )
  );

  const badgeLabel =
    matchPct >= 85 ? 'Excelente' : matchPct >= 70 ? 'Bom perfil' : 'Compatível';

  return { matchPct, badgeLabel };
}

