/** Pure rules of the Seller Center publication flow (no Supabase imports → unit-testable). */
import type { CommissionCampaign, OfficialTikTokCoupon, SampleTikTokCampaign } from '../state/types.ts';

export type JobStatus =
  | 'na_fila'
  | 'preenchendo'
  | 'aguardando_aprovacao'
  | 'publicando'
  | 'concluida'
  | 'recusada'
  | 'precisa_humano'
  | 'falhou';

export type ActionType =
  | 'clicar'
  | 'digitar'
  | 'tecla'
  | 'rolar'
  | 'esperar'
  | 'formulario_pronto'
  | 'publicado_confirmado'
  | 'nao_confirmado'
  | 'precisa_humano'
  | 'falhou';

export type Phase = 'preencher' | 'publicar';

export type Brief = Record<string, string | number | string[]>;

/** Campaign data handed to Claude as DATA for the target-collaboration flow. */
export function campaignBrief(c: CommissionCampaign, samples?: SampleTikTokCampaign | null): Brief {
  const b: Brief = {
    produto: c.productName,
    nome_campanha: c.campaignName,
    comissao_pct: c.desiredCommissionPct,
    creators: c.targetCreatorNames || [],
    inicio: c.startDate || '',
    fim: c.endDate || '',
    regras: c.commercialRules || '',
  };
  if (samples && samples.sampleQuantity > 0) b.amostras = samples.sampleQuantity;
  return b;
}

/** Coupon data handed to Claude as DATA for the seller-coupon flow. */
export function couponBrief(c: OfficialTikTokCoupon): Brief {
  return {
    nome_cupom: c.couponName,
    desconto: c.discountType === 'percentual' ? `${c.discountValue}%` : `R$ ${c.discountValue}`,
    compra_minima_brl: c.minPurchaseBrl,
    quantidade: c.availableQuantity,
    validade: c.validUntil || '',
    produtos: c.eligibleProducts || '',
  };
}

/** Job status after Claude's answer; `null` = keep looping (an on-screen action). */
export function nextStatus(current: JobStatus, action: ActionType, phase: Phase): JobStatus | null {
  if (action === 'precisa_humano') return 'precisa_humano';
  if (action === 'falhou') return 'falhou';
  if (phase === 'preencher') {
    if (action === 'formulario_pronto') return 'aguardando_aprovacao';
    if (action === 'publicado_confirmado' || action === 'nao_confirmado') return 'falhou';
    return null;
  }
  if (action === 'publicado_confirmado') return 'concluida';
  if (action === 'nao_confirmado') return 'precisa_humano';
  void current;
  return null;
}
