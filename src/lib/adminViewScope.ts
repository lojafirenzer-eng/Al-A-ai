/**
 * Visão do admin nos painéis de Criador e Lojista: ele escolhe qualquer criador/loja para ver
 * o cenário inteiro. Quando o que está na tela é de outra pessoa, as ações que gravam em nome
 * daquele criador/loja ficam bloqueadas (as gravações usam o login do admin, não o da pessoa,
 * e misturariam identidades). Ações de admin (triagem, revisão…) não são afetadas. PURE.
 */

/** Ações que gravam em nome do criador que está na tela. */
export const CREATOR_WRITE_ACTIONS = [
  'updateActiveCreatorProfile',
  'toggleWhatsappGroup',
  'addProductAngle',
  'submitVideo',
  'redeemCoupon',
  'placeSampleBid',
  'redeemSample',
  'submitLiveBoost',
  'submitLiveBroadcast',
  'contestScoreEvent',
  'submitAppeal',
  'completeCreatorOnboarding',
  'recordSampleTikTokRequest',
] as const;

/** Ações que gravam em nome da loja que está na tela. */
export const SELLER_WRITE_ACTIONS = [
  'createVideoCampaign',
  'updateProductMinScore',
  'createCouponOffer',
  'createSampleOpportunity',
  'createLiveCampaign',
  'respondLiveBoost',
  'submitSellerReview',
  'selectSampleAuctionWinners',
  'deleteCoupon',
  'updateSampleStock',
  'changeSellerPlan',
  'rechargeCampaignWallet',
  'allocateCampaignWalletFunds',
  'inviteMatchedCreator',
  'updateRealTikTokStore',
  'deleteRealTikTokStore',
  'importRealTikTokProduct',
  'toggleRealProductActive',
  'deleteRealTikTokProduct',
  'refreshRealTikTokCatalog',
  'createCommissionCampaign',
  'updateCommissionCampaign',
  'createOfficialTikTokCoupon',
  'updateOfficialTikTokCoupon',
  'createSampleTikTokCampaign',
  'updateSampleTikTokCampaign',
  'importProductsBatchFromFile',
  'activateProductWithCampaign',
] as const;

export const VIEW_ONLY_MESSAGE =
  'Você está vendo outra pessoa como admin: aqui é só consulta. Para agir, use as abas do painel Admin.';

/** Qual criador mostrar. Só o admin pode escolher; os demais veem apenas o próprio perfil. */
export function pickActiveCreatorId(p: {
  isAdmin: boolean;
  requestedId: string;
  creators: Array<{ id: string }>;
  myCreatorId: string | null | undefined;
  userUid: string;
}): string {
  if (p.isAdmin && p.requestedId && p.creators.some((c) => c.id === p.requestedId)) return p.requestedId;
  if (p.myCreatorId) return p.myCreatorId;
  if (p.isAdmin && p.creators.length > 0) return p.creators[0].id;
  return p.userUid;
}

/** Troca as ações bloqueadas por um aviso que devolve { ok: false }. Sem bloqueio, devolve o mesmo objeto. */
export function guardAdminView<T extends Record<string, unknown>>(
  actions: T,
  blocked: { creator: boolean; seller: boolean },
  onBlocked: (message: string) => void
): T {
  if (!blocked.creator && !blocked.seller) return actions;
  const names = new Set<string>([
    ...(blocked.creator ? CREATOR_WRITE_ACTIONS : []),
    ...(blocked.seller ? SELLER_WRITE_ACTIONS : []),
  ]);
  const out: Record<string, unknown> = { ...actions };
  for (const name of names) {
    if (typeof out[name] === 'function') {
      out[name] = () => {
        onBlocked(VIEW_ONLY_MESSAGE);
        return { ok: false, message: VIEW_ONLY_MESSAGE, status: 'error' };
      };
    }
  }
  return out as T;
}
