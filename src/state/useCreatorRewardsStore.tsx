import { authedFetch } from '../lib/api.ts';
import { guardAdminView, pickActiveCreatorId } from '../lib/adminViewScope.ts';
import { trackEvent } from '../lib/analytics.ts';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  computeCreatorScore,
  computeSampleAuctionScore,
  evaluateVideoQualityDeterministic,
  getScoreLevel,
} from './scoreEngine.ts';
import { createInitialState } from './seedState.ts';
import { useAuth } from './AuthContext.tsx';
import { normalizeTikTokVideoUrl } from '../lib/tiktokLinks.ts';
import { ImportedProductDraft } from '../lib/productFileImport.ts';
import { DASHBOARD_MEDIA, resolveDashboardMediaUrl } from '../lib/dashboardMedia.ts';
import {
  adminAdjustCreatorScore,
  adminDeleteStore,
  adminFlagExternalOperationDivergence,
  adminResolveRealContestation,
  adminReviewVideo,
  adminToggleProductActive,
  adminTriageCreator,
  adminTriageStore,
  adminUpdateStoreCommercial,
  contestRealScoreEvent,
  createCommissionCampaign as createCommissionCampaignDb,
  createOfficialCoupon,
  createRealProduct,
  createSampleCampaign,
  DEFAULT_COMMUNITY_CONFIG,
  adminSetStorePlan,
  deleteRealProduct,
  getExistingCreatorSummary,
  getExistingOwnedStoreSummary,
  recordSampleRequestTrack,
  registerRealCreator,
  registerRealStore,
  saveCommunityConfig as saveCommunityConfigDb,
  submitRealVideo,
  updateCommissionCampaign as updateCommissionCampaignDb,
  updateOfficialCoupon,
  updateRealCreatorProfile,
  updateRealProduct,
  updateRealStore,
  updateSampleCampaign,
} from '../lib/platformService.ts';
import {
  extractExternalRefFromUrl,
  validateOfficialTikTokLink,
} from '../lib/tiktokExternal.ts';
import {
  AppMode,
  AppState,
  CampaignCreatorFilterRules,
  CommissionCampaign,
  CommissionExternalStatusConfirmed,
  CommissionInternalStatus,
  CommunityConfig,
  CommunityGroupConfig,
  CouponOffer,
  CreativeAngle,
  CreatorChallenge,
  CreatorRecord,
  CreatorTier,
  CreditTransaction,
  DailyTop3Config,
  EconomyConfig,
  ExternalConfirmationSource,
  ExternalTikTokOperation,
  LiveBoostRequest,
  LiveCampaign,
  ModalityBudgets,
  MrrCohortCounts,
  OfficialCouponExternalStatusConfirmed,
  OfficialCouponInternalStatus,
  OfficialTikTokCoupon,
  ProductItem,
  ReferralItem,
  ReferralMission,
  SampleCampaignExternalStatusConfirmed,
  SampleCampaignInternalStatus,
  SampleOpportunity,
  SampleRequestTrackingStatus,
  SampleTikTokCampaign,
  SampleTikTokRequestTrack,
  ScoreIndicators,
  ScoreLevelConfig,
  ScoreWeights,
  SellerPlanDefinition,
  SellerPlanId,
  StoreProfile,
} from './types.ts';

const STORAGE_KEY = 'mansary_creator_rewards_v7';

export function getProgressiveVideoTier(
  validVideosCountBeforeThis: number,
  economyConfig: EconomyConfig
): { tierLabel: string; baseCC: number } {
  const nextNumber = validVideosCountBeforeThis + 1;
  if (nextNumber <= 9) {
    return { tierLabel: 'Faixa 1 (1–9 vídeos)', baseCC: economyConfig.ccTier1Video ?? 2 };
  }
  if (nextNumber <= 19) {
    return { tierLabel: 'Faixa 2 (10–19 vídeos)', baseCC: economyConfig.ccTier2Video ?? 3 };
  }
  return { tierLabel: 'Faixa 3 (20+ vídeos)', baseCC: economyConfig.ccTier3Video ?? 4 };
}

export interface ActionResult {
  ok: boolean;
  message: string;
  data?: unknown;
}

export interface NewCreatorInput {
  name: string;
  email: string;
  whatsapp: string;
  cpf: string;
  uf: string;
  pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
  pixKey?: string;
  tiktokHandle: string;
  tiktokUrl: string;
  followers: number;
  sampleVideoLinks: string[];
  inTiktokShop: boolean;
  hasAffiliateAccess: boolean;
  proofFileName: string;
  aiTools: string[];
  niches: string[];
  portfolioUrl: string;
  referredByCode?: string;
  whatsappOptIn: boolean;
}

export interface QuickCreatorInput {
  name: string;
  tiktokHandle: string;
  email: string;
  whatsapp: string;
  focus: string;
  objectives: string;
}

export interface CompleteCreatorOnboardingInput {
  cpf?: string;
  address?: import('../lib/address.ts').PostalAddress;
  uf: string;
  tiktokHandle: string;
  tiktokUrl: string;
  followers: number;
  sampleVideoLinks: string[];
  inTiktokShop: boolean;
  hasAffiliateAccess: boolean;
  proofFileName?: string;
  aiTools?: string[];
  niches: string[];
  portfolioUrl?: string;
  referredByCode?: string;
  whatsappOptIn: boolean;
}

export interface QuickBrandInput {
  contactName: string;
  brandName: string;
  email: string;
  whatsapp: string;
  focus: string;
  objectives: string;
}

export interface CompleteBrandOnboardingInput {
  cnpj: string;
  category: string;
  tiktokShopUrl: string;
  description: string;
  avgCommissionPct: number;
  acceptsAiVideos: boolean;
  acceptsLives: boolean;
  sampleStockTotal: number;
}

export interface RealTikTokStoreInput {
  name: string;
  tiktokShopUrl: string;
  tiktokHandle?: string;
  cnpj?: string;
  category: string;
  contactName?: string;
  contactEmail?: string;
  contactWhatsapp?: string;
  description?: string;
  avgCommissionPct: number;
  agencyFeePct: number;
  sampleStockTotal: number;
  minScoreRequired: number;
  acceptsAiVideos: boolean;
  acceptsLives: boolean;
  bannerImageUrl?: string;
  planId?: SellerPlanId;
}

export interface RealTikTokProductInput {
  storeId: string;
  tiktokUrl: string;
  canonicalUrl?: string;
  tiktokProductId?: string;
  name: string;
  category: string;
  priceBrl: number;
  imageUrl?: string;
  description?: string;
  baseCommissionPct: number;
  elevatedCommissionPct: number;
  dailyLimit: number;
  targetValidVideos: number;
  minScoreRequired: number;
  samplesAvailable: number;
  acceptsAiVideos: boolean;
  acceptsLives: boolean;
  extractionStatus?: 'extracted' | 'partial' | 'captcha_protected' | 'manual';
  generateAiAngle?: boolean;
  active?: boolean;
  creatorFilterRules?: CampaignCreatorFilterRules;
}

interface CreatorRewardsContextValue {
  state: AppState;
  isProductionLive: boolean;
  hasRealCreatorProfile: boolean;
  hasRealSellerStore: boolean;
  myRealStores: StoreProfile[];
  brandOnboardingDraft: QuickBrandInput | null;
  clearBrandOnboardingDraft: () => void;
  activeCreator: CreatorRecord;
  activeCreatorScore: number;
  activeCreatorLevel: ScoreLevelConfig;
  activeSellerStore: StoreProfile;
  activeSellerPlan: SellerPlanDefinition;
  totalCashAvailableBrl: number;
  toast: { id: string; text: string; tone: 'success' | 'error' | 'info' } | null;
  clearToast: () => void;
  setMode: (mode: AppMode) => void;
  setActiveCreatorId: (creatorId: string) => void;
  resetDemo: () => void;
  registerNewCreator: (input: NewCreatorInput) => ActionResult;
  quickRegisterCreator: (input: QuickCreatorInput) => ActionResult;
  submitOfficialCreatorRegistration: (params: {
    step1: QuickCreatorInput;
    step2?: CompleteCreatorOnboardingInput & {
      pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
      pixKey?: string;
    };
    authenticatedUser?: {
      uid: string;
      email?: string | null;
      emailVerified?: boolean;
      displayName?: string | null;
    } | null;
  }) => Promise<{
    status: 'created' | 'already_exists' | 'error';
    message: string;
    existingSummary?: {
      name: string;
      tiktokHandle: string;
      onboardingPending: boolean;
    };
  }>;
  completeCreatorOnboarding: (
    creatorId: string,
    input: CompleteCreatorOnboardingInput
  ) => ActionResult;
  quickRegisterBrand: (input: QuickBrandInput) => ActionResult;
  submitOfficialBrandRegistration: (params: {
    step1: QuickBrandInput;
    authenticatedUser?: {
      uid: string;
      email?: string | null;
      emailVerified?: boolean;
    } | null;
  }) => Promise<{
    status: 'created' | 'already_exists' | 'error';
    message: string;
    existingStoreName?: string;
  }>;
  completeBrandOnboarding: (
    storeId: string,
    input: CompleteBrandOnboardingInput
  ) => ActionResult;
  updateActiveCreatorProfile: (patch: Partial<CreatorRecord>) => ActionResult;
  toggleWhatsappGroup: (groupId: string) => void;
  addProductAngle: (productId: string, angle: CreativeAngle) => void;
  submitVideo: (input: {
    productId: string;
    tiktokUrl: string;
    fileName: string;
    notes?: string;
  }) => ActionResult;
  redeemCoupon: (couponId: string) => ActionResult;
  placeSampleBid: (opportunityId: string, bidCC: number) => ActionResult;
  selectSampleAuctionWinners: (opportunityId: string) => ActionResult;
  redeemSample: (opportunityId: string, ccToUse: number) => ActionResult;
  submitLiveBoost: (input: {
    format: LiveBoostRequest['format'];
    plannedLives: 2 | 4 | 8 | 12;
    durationMinutes: number;
    scheduleText: string;
    estimatedAudience: number;
    pastLiveLinks: string;
    portfolioUrl: string;
  }) => ActionResult;
  submitLiveBroadcast: (input: {
    campaignId: string;
    liveUrl: string;
    durationMinutes: number;
    peakViewers: number;
    estimatedGmvBrl: number;
    notes: string;
  }) => ActionResult;
  contestScoreEvent: (eventId: string, reason: string) => ActionResult;
  submitAppeal: (input: { type: 'Clawback' | 'Strike'; reason: string; argument: string }) => ActionResult;
  // Seller actions
  createVideoCampaign: (input: {
    existingProductId?: string;
    name: string;
    category: string;
    storeId?: string;
    sellerName: string;
    priceBrl: number;
    affiliateLink: string;
    dailyLimit: number;
    targetValidVideos: number;
    minScoreRequired: number;
    imageUrl: string;
    creatorFilterRules?: CampaignCreatorFilterRules;
  }) => ActionResult;
  confirmProduct15Upgrade: (productId: string) => ActionResult;
  updateProductMinScore: (productId: string, minScoreRequired: number) => ActionResult;
  createCouponOffer: (input: Omit<CouponOffer, 'id'>) => ActionResult;
  createSampleOpportunity: (input: Omit<SampleOpportunity, 'id' | 'status' | 'bids' | 'unitsRemaining'>) => ActionResult;
  createLiveCampaign: (input: Omit<LiveCampaign, 'id' | 'active'>) => ActionResult;
  respondLiveBoost: (
    boostId: string,
    decision: 'aprovada' | 'contraproposta' | 'recusada',
    sponsor: LiveBoostRequest['sponsor'],
    budgetBrl: number,
    counterNote?: string
  ) => ActionResult;
  submitSellerReview: (input: {
    creatorId: string;
    sellerName: string;
    stars: 1 | 2 | 3 | 4 | 5;
    campaignTitle: string;
    comment: string;
  }) => ActionResult;
  // Admin actions
  triageCreator: (
    creatorId: string,
    approve: boolean,
    tier: CreatorTier,
    rejectionReason?: string
  ) => ActionResult;
  reviewHumanVideo: (
    videoId: string,
    decision: 'aprovar' | 'reprovar' | 'strike'
  ) => ActionResult;
  reviewVideoDetailed: (input: {
    videoId: string;
    decision: 'aprovar' | 'reprovar' | 'strike';
    qualityScore?: number;
    creditsAwarded?: number;
    dailyPointsAwarded?: number;
    feedback?: string;
  }) => Promise<ActionResult>;
  validateLiveBroadcast: (broadcastId: string, approve: boolean) => ActionResult;
  updateScoreWeights: (weights: ScoreWeights) => ActionResult;
  updateScoreLevels: (levels: ScoreLevelConfig[]) => ActionResult;
  addAdminScoreEvent: (input: {
    creatorId: string;
    indicatorKey: keyof ScoreIndicators;
    delta: number;
    reason: string;
  }) => ActionResult;
  resolveScoreContestation: (eventId: string, deferir: boolean) => ActionResult;
  resolveClawbackAppeal: (appealId: string, deferir: boolean) => ActionResult;
  resolveIpCluster: (clusterId: string, status: 'bloqueado' | 'descartado') => ActionResult;
  updateDailyTop3Config: (config: DailyTop3Config) => ActionResult;
  closeDailyTop3: () => ActionResult;
  updateEconomyConfig: (config: EconomyConfig) => ActionResult;
  updateModalityBudgets: (budgets: ModalityBudgets) => ActionResult;
  deleteCoupon: (couponId: string) => ActionResult;
  updateSampleStock: (opportunityId: string, unitsRemaining: number) => ActionResult;
  createCreatorChallenge: (
    input: Omit<CreatorChallenge, 'id' | 'currentProgress' | 'status'>
  ) => ActionResult;
  advanceReferralProgress: (referralId: string, addVideos: number) => ActionResult;
  togglePayoutHold: (creatorId: string) => ActionResult;
  undoAuditAction: (logId: string) => ActionResult;
  // Mansary Agency & Seller SaaS Actions
  setActiveSellerStoreId: (storeId: string) => void;
  changeSellerPlan: (storeId: string, planId: SellerPlanId) => ActionResult;
  rechargeCampaignWallet: (grossAmountBrl: number, purpose: string) => ActionResult;
  allocateCampaignWalletFunds: (
    amountBrl: number,
    purpose: string,
    isSponsoredHighlight?: boolean
  ) => ActionResult;
  inviteMatchedCreator: (input: {
    creatorId: string;
    productId: string;
    matchScorePct: number;
  }) => ActionResult;
  updateStoreAgencySplit: (
    storeId: string,
    creatorNetPct: number,
    agencyFeePct: number,
    isSponsoredHighlight: boolean
  ) => ActionResult;
  updateMrrCohort: (cohort: MrrCohortCounts) => ActionResult;
  recordGrowthServiceFee: (amountBrl: number, description: string) => ActionResult;
  // Real TikTok Shop database-backed Store & Product Registration + Admin Triage
  registerRealTikTokStore: (input: RealTikTokStoreInput) => Promise<ActionResult>;
  updateRealTikTokStore: (
    storeId: string,
    input: Partial<RealTikTokStoreInput>,
    resubmitRejected?: boolean
  ) => Promise<ActionResult>;
  deleteRealTikTokStore: (storeId: string) => Promise<ActionResult>;
  triageStore: (
    storeId: string,
    decision: 'Aprovada' | 'Recusada' | 'Suspensa',
    rejectionReason?: string
  ) => Promise<ActionResult>;
  importRealTikTokProduct: (input: RealTikTokProductInput) => Promise<ActionResult>;
  importProductsBatchFromFile: (storeId: string, items: ImportedProductDraft[]) => Promise<ActionResult>;
  activateProductWithCampaign: (productId: string, rules?: CampaignCreatorFilterRules) => Promise<ActionResult>;
  toggleRealProductActive: (productId: string, active: boolean) => Promise<ActionResult>;
  deleteRealTikTokProduct: (productId: string) => Promise<ActionResult>;
  refreshRealTikTokCatalog: () => Promise<void>;
  // Real Assisted External TikTok Shop Operations (Commissions, Official Coupons, Free Samples, Audit)
  createCommissionCampaign: (input: {
    storeId: string;
    productId: string;
    campaignName: string;
    collaborationMode: 'Target Collaboration' | 'Open Collaboration';
    targetScope: 'specific_creators' | 'eligible_group';
    targetCreatorIds: string[];
    targetCreatorNames: string[];
    currentCommissionPct: number;
    desiredCommissionPct: number;
    startDate: string;
    endDate: string;
    commercialRules: string;
    officialLink?: string;
    initialStatus?: 'Rascunho' | 'Aguardando configuração no TikTok';
    creatorFilterRules?: CampaignCreatorFilterRules;
  }) => Promise<ActionResult>;
  updateCommissionCampaign: (
    campaignId: string,
    patch: {
      officialLink?: string;
      externalId?: string;
      internalStatus?: CommissionInternalStatus;
      externalStatusConfirmed?: CommissionExternalStatusConfirmed;
      confirmedBy?: string;
      confirmationEvidence?: string;
      confirmationSource?: ExternalConfirmationSource;
      creatorVisible?: boolean;
    },
    actionLabel: string
  ) => Promise<ActionResult>;
  createOfficialTikTokCoupon: (input: {
    storeId: string;
    couponName: string;
    eligibleProducts: string;
    discountType: 'percentual' | 'valor_fixo';
    discountValue: number;
    minPurchaseBrl: number;
    availableQuantity: number;
    validUntil: string;
    officialLink?: string;
    couponCodeRef?: string;
    externalId?: string;
    confirmedInTikTok?: boolean;
    confirmationEvidence?: string;
  }) => Promise<ActionResult>;
  updateOfficialTikTokCoupon: (
    couponId: string,
    patch: {
      officialLink?: string;
      externalId?: string;
      internalStatus?: OfficialCouponInternalStatus;
      externalStatusConfirmed?: OfficialCouponExternalStatusConfirmed;
      confirmedBy?: string;
      confirmationEvidence?: string;
      creatorVisible?: boolean;
    },
    actionLabel: string
  ) => Promise<ActionResult>;
  createSampleTikTokCampaign: (input: {
    storeId: string;
    productId: string;
    sampleQuantity: number;
    eligibleCreatorsScope: string;
    minScoreRequired: number;
    deadline: string;
    rules: string;
    collaborationMode: 'Open Collaboration' | 'Target Collaboration';
    approvalMode: 'manual' | 'automatic';
    officialLink?: string;
    confirmedInTikTok?: boolean;
    confirmationEvidence?: string;
    creatorFilterRules?: CampaignCreatorFilterRules;
  }) => Promise<ActionResult>;
  updateSampleTikTokCampaign: (
    campaignId: string,
    patch: {
      officialLink?: string;
      externalId?: string;
      internalStatus?: SampleCampaignInternalStatus;
      externalStatusConfirmed?: SampleCampaignExternalStatusConfirmed;
      confirmedBy?: string;
      confirmationEvidence?: string;
      creatorVisible?: boolean;
    },
    actionLabel: string
  ) => Promise<ActionResult>;
  recordSampleTikTokRequest: (
    campaignId: string,
    input: {
      requestId?: string;
      creatorId: string;
      creatorName: string;
      externalOrderId: string;
      status: SampleRequestTrackingStatus;
      trackingRef?: string;
      confirmedBy: string;
      evidence: string;
    }
  ) => Promise<ActionResult>;
  adminFlagOperationDivergence: (
    operationId: string,
    divergenceFlag: boolean,
    divergenceNote: string
  ) => Promise<ActionResult>;
  communityConfig: CommunityConfig;
  saveCommunityConfig: (input: {
    supportWhatsappUrl: string;
    supportLabel: string;
    groups: CommunityGroupConfig[];
  }) => Promise<ActionResult>;
}

const CreatorRewardsContext = createContext<CreatorRewardsContextValue | null>(null);

function loadPersistedState(): AppState {
  const fallback = createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || !Array.isArray(parsed.creators) || !Array.isArray(parsed.products)) {
      return fallback;
    }
    const fallbackStoreMap = new Map(fallback.stores.map((s) => [s.id, s.bannerImageUrl]));
    const fallbackProductMap = new Map(fallback.products.map((p) => [p.id, p.imageUrl]));
    const fallbackSampleOppMap = new Map(
      fallback.sampleOpportunities.map((o) => [o.id, o.imageUrl])
    );
    const fallbackSampleCampMap = new Map(
      fallback.sampleCampaigns.map((c) => [c.id, c.productImageUrl])
    );

    return {
      ...fallback,
      ...parsed,
      stores: (Array.isArray(parsed.stores) ? parsed.stores : fallback.stores).map((s) => ({
        ...s,
        bannerImageUrl: resolveDashboardMediaUrl(
          s.bannerImageUrl,
          fallbackStoreMap.get(s.id) || DASHBOARD_MEDIA.storeBeauty
        ),
      })),
      products: parsed.products.map((p) => ({
        ...p,
        imageUrl: resolveDashboardMediaUrl(
          p.imageUrl,
          fallbackProductMap.get(p.id) || DASHBOARD_MEDIA.productSerum
        ),
      })),
      creators: parsed.creators.map((c) => ({
        ...c,
        dailyVideosToday: c.dailyVideosToday ?? 0,
        avatarUrl: c.avatarUrl
          ? resolveDashboardMediaUrl(c.avatarUrl, DASHBOARD_MEDIA.creatorUgc)
          : c.avatarUrl,
      })),
      sampleOpportunities: (Array.isArray(parsed.sampleOpportunities)
        ? parsed.sampleOpportunities
        : fallback.sampleOpportunities
      ).map((o) => ({
        ...o,
        imageUrl: resolveDashboardMediaUrl(
          o.imageUrl,
          fallbackSampleOppMap.get(o.id) || DASHBOARD_MEDIA.storeRoutine
        ),
      })),
      economyConfig: {
        ...fallback.economyConfig,
        ...(parsed.economyConfig || {}),
        referralMinValidVideos: parsed.economyConfig?.referralMinValidVideos ?? 30,
        ccPerReferralInvitedBonus: parsed.economyConfig?.ccPerReferralInvitedBonus ?? 30,
        allowOptionalCashConversion: false,
      },
      modalityBudgets: {
        ...fallback.modalityBudgets,
        ...(parsed.modalityBudgets || {}),
      },
      commissionCampaigns: Array.isArray(parsed.commissionCampaigns)
        ? parsed.commissionCampaigns
        : fallback.commissionCampaigns,
      officialCoupons: Array.isArray(parsed.officialCoupons)
        ? parsed.officialCoupons
        : fallback.officialCoupons,
      sampleCampaigns: (Array.isArray(parsed.sampleCampaigns)
        ? parsed.sampleCampaigns
        : fallback.sampleCampaigns
      ).map((c) => ({
        ...c,
        productImageUrl: resolveDashboardMediaUrl(
          c.productImageUrl,
          fallbackSampleCampMap.get(c.id) || DASHBOARD_MEDIA.productBbCream
        ),
      })),
      externalOperations: Array.isArray(parsed.externalOperations)
        ? parsed.externalOperations
        : fallback.externalOperations,
    };
  } catch {
    return fallback;
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function clampIndicator(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function generateReferralCode(name: string): string {
  const first = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 6);
  const suffix = Math.floor(10 + Math.random() * 89);
  return `${first || 'CREATOR'}${suffix}`;
}

export function CreatorRewardsProvider({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, demoMode, production } = useAuth();
  const isProductionLive = Boolean(user && user.emailVerified && !demoMode);
  const hasRealCreatorProfile = Boolean(production.myCreatorProfile);

  const [state, setState] = useState<AppState>(() => loadPersistedState());
  const [brandOnboardingDraft, setBrandOnboardingDraft] = useState<QuickBrandInput | null>(null);
  const [toast, setToast] = useState<{ id: string; text: string; tone: 'success' | 'error' | 'info' } | null>(
    null
  );

  function clearBrandOnboardingDraft() {
    setBrandOnboardingDraft(null);
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted iframe modes
    }
  }, [state]);

  async function refreshRealTikTokCatalog(selectFirstRealIfNeeded = false) {
    try {
      const resp = await authedFetch('/api/tiktok-shop/stores');
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        stores?: StoreProfile[];
        products?: ProductItem[];
      };
      const realStores = Array.isArray(data.stores) ? data.stores : [];
      const realProducts = Array.isArray(data.products) ? data.products : [];

      setState((prev) => {
        const nonRealStores = prev.stores.filter((s) => !s.isRealRegistered);
        const nonRealProducts = prev.products.filter((p) => !p.isRealImported);
        const mergedStores = [...realStores, ...nonRealStores];
        const mergedProducts = [...realProducts, ...nonRealProducts];
        const activeStillExists = mergedStores.some((s) => s.id === prev.activeSellerStoreId);
        const nextActiveStoreId =
          selectFirstRealIfNeeded && realStores.length > 0
            ? realStores[0].id
            : activeStillExists
            ? prev.activeSellerStoreId
            : mergedStores[0]?.id || prev.activeSellerStoreId;

        return {
          ...prev,
          stores: mergedStores,
          products: mergedProducts,
          activeSellerStoreId: nextActiveStoreId,
        };
      });
    } catch {
      // Backend temporarily unavailable — keep local state intact
    }
  }

  useEffect(() => {
    void refreshRealTikTokCatalog(false);
  }, []);

  function notify(text: string, tone: 'success' | 'error' | 'info' = 'success') {
    const id = makeId('tst');
    setToast({ id, text, tone });
  }

  function clearToast() {
    setToast(null);
  }

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const hasRealSellerStore = production.myStores.length > 0;
  const myRealStores = production.myStores;

  const effectiveState = useMemo<AppState>(() => {
    if (!isProductionLive || !user) return state;

    const fallbackUserCreator: CreatorRecord = {
      id: user.uid,
      name: user.displayName || user.email?.split('@')[0] || 'Criador Mansory',
      email: user.email || '',
      whatsapp: '',
      cpf: '',
      uf: 'SP',
      tiktokHandle: `@${(user.email?.split('@')[0] || 'criador').replace(/[^a-zA-Z0-9._]/g, '')}`,
      tiktokUrl: '',
      followers: 0,
      sampleVideoLinks: [],
      inTiktokShop: true,
      hasAffiliateAccess: true,
      proofFileName: '',
      aiTools: [],
      niches: [],
      portfolioUrl: '',
      whatsappOptIn: true,
      referralCode: `CR${user.uid.slice(0, 5).toUpperCase()}`,
      tier: 'Produtor IA',
      verificationStatus: 'Em verificação pela equipe',
      strikes: 0,
      deviceFingerprint: 'supabase-auth',
      availableForSamples: true,
      hasLiveHistory: false,
      liveCount: 0,
      validVideosTotal: 0,
      gmvTotalBrl: 0,
      campaignCompliancePct: 100,
      dailyVideosToday: 0,
      dailyPointsToday: 0,
      scoreIndicators: {
        videoQuality: 50,
        consistency: 50,
        commercial: 50,
        compliance: 100,
        liveQuality: 50,
      },
      sellerReviews: [],
      onboardingPending: true,
      createdAt: nowIso(),
    };

    const creatorsList =
      production.creators.length > 0 ? production.creators : [fallbackUserCreator];

    // O admin escolhe qualquer criador (seletor no painel do criador); os demais veem só o próprio.
    const effectiveActiveCreatorId = pickActiveCreatorId({
      isAdmin,
      requestedId: state.activeCreatorId,
      creators: production.creators,
      myCreatorId: production.myCreatorProfile?.id,
      userUid: user.uid,
    });

    // Strictly real stores scoped by current role/mode (ZERO demo data)
    const approvedActiveStores = production.stores.filter(
      (s) => s.verificationStatus === 'Aprovada' && s.active !== false
    );
    const approvedStoreIds = new Set(approvedActiveStores.map((s) => s.id));

    const scopedStores =
      state.mode === 'admin'
        ? production.stores
        : state.mode === 'seller'
        ? isAdmin
          ? production.stores
          : production.myStores
        : approvedActiveStores;

    const scopedProducts =
      state.mode === 'admin'
        ? production.products
        : state.mode === 'seller'
        ? isAdmin
          ? production.products
          : production.products.filter((p) => p.ownerUid === user.uid)
        : production.products.filter(
            (p) => p.active === true && !p.awaitingCampaign && (!p.storeId || approvedStoreIds.has(p.storeId))
          );

    const activeStoreValid = scopedStores.some((s) => s.id === state.activeSellerStoreId);
    const effectiveActiveSellerStoreId = activeStoreValid
      ? state.activeSellerStoreId
      : scopedStores[0]?.id || '';

    const activeWallet = production.walletsByUid[effectiveActiveCreatorId];
    const myTxs = production.walletTransactions.filter(
      (tx) => tx.creatorUid === effectiveActiveCreatorId
    );

    const creditTransactions: CreditTransaction[] = myTxs
      .filter((tx) => tx.kind === 'CC')
      .map((tx) => ({
        id: tx.id,
        type: (tx.type as CreditTransaction['type']) || 'video',
        amountCC: tx.amount,
        description: tx.description,
        originSource: tx.referenceId ? `Ref. ${tx.referenceId}` : 'Produção',
        budgetSponsor: 'Mansory Produção',
        status:
          tx.status === 'solicitado' || tx.status === 'pago'
            ? 'resgatado'
            : (tx.status as CreditTransaction['status']),
        createdAt: tx.createdAt,
      }));

    const cashTransactions = myTxs
      .filter((tx) => tx.kind === 'BRL')
      .map((tx) => ({
        id: tx.id,
        origin: 'Desafio / Bônus' as const,
        amountBrl: tx.amount,
        description: tx.description,
        status:
          tx.status === 'creditado' ||
          tx.status === 'solicitado' ||
          tx.status === 'pago' ||
          tx.status === 'estornado'
            ? tx.status
            : ('creditado' as const),
        createdAt: tx.createdAt,
      }));

    const auditLogs = production.auditLogs.map((l) => ({
      id: l.id,
      actor: 'Admin' as const,
      action: l.action,
      details: `${l.details} (${l.actorEmail})`,
      createdAt: l.createdAt,
    }));

    return {
      ...state,
      creators: creatorsList,
      activeCreatorId: effectiveActiveCreatorId,
      stores: scopedStores,
      activeSellerStoreId: effectiveActiveSellerStoreId,
      products: scopedProducts,
      videos: production.videos,
      scoreEvents: production.scoreEvents,
      // Zero seed/demo records in Real Production Mode
      coupons: [],
      redeemedCoupons: [],
      sampleOpportunities: [],
      sampleOrders: [],
      liveBoosts: [],
      liveCampaigns: [],
      liveBroadcasts: [],
      challenges: [],
      dailyClosures: [],
      referrals: [],
      ipClusters: [],
      clawbackAppeals: [],
      creatorInvites: [],
      campaignWalletBalanceBrl: 0,
      campaignWalletReservedBrl: 0,
      campaignWalletTransactions: [],
      agencyRevenueLedger: [],
      walletEstimatedCommissionsBrl: 0,
      creditBalanceCC: activeWallet?.creditBalanceCC ?? 0,
      walletVideosBrl: activeWallet?.walletVideosBrl ?? 0,
      walletReferralsLivesBrl: activeWallet?.walletReferralsLivesBrl ?? 0,
      creditTransactions,
      cashTransactions,
      auditLogs,
      commissionCampaigns:
        state.mode === 'admin'
          ? production.commissionCampaigns
          : state.mode === 'seller'
          ? isAdmin
            ? production.commissionCampaigns
            : production.commissionCampaigns.filter((c) => c.ownerUid === user.uid)
          : production.commissionCampaigns.filter((c) => c.creatorVisible),
      officialCoupons:
        state.mode === 'admin'
          ? production.officialCoupons
          : state.mode === 'seller'
          ? isAdmin
            ? production.officialCoupons
            : production.officialCoupons.filter((c) => c.ownerUid === user.uid)
          : production.officialCoupons.filter((c) => c.creatorVisible),
      sampleCampaigns:
        state.mode === 'admin'
          ? production.sampleCampaigns
          : state.mode === 'seller'
          ? isAdmin
            ? production.sampleCampaigns
            : production.sampleCampaigns.filter((c) => c.ownerUid === user.uid)
          : production.sampleCampaigns.filter((c) => c.creatorVisible),
      externalOperations:
        state.mode === 'admin'
          ? production.externalOperations
          : state.mode === 'seller'
          ? isAdmin
            ? production.externalOperations
            : production.externalOperations.filter((op) => op.ownerUid === user.uid)
          : production.externalOperations.filter((op) => op.creatorVisible),
    };
  }, [isProductionLive, user, state, production, isAdmin]);

  const activeCreator = useMemo(() => {
    return (
      effectiveState.creators.find((c) => c.id === effectiveState.activeCreatorId) ||
      effectiveState.creators[0]
    );
  }, [effectiveState.creators, effectiveState.activeCreatorId]);

  const activeCreatorScore = useMemo(
    () => computeCreatorScore(activeCreator.scoreIndicators, effectiveState.scoreWeights),
    [activeCreator.scoreIndicators, effectiveState.scoreWeights]
  );

  const activeCreatorLevel = useMemo(
    () => getScoreLevel(activeCreatorScore, effectiveState.scoreLevels),
    [activeCreatorScore, effectiveState.scoreLevels]
  );

  const activeSellerStore = useMemo<StoreProfile>(() => {
    const found =
      effectiveState.stores.find((s) => s.id === effectiveState.activeSellerStoreId) ||
      effectiveState.stores[0];
    if (found) return found;
    return {
      id: 'no-store',
      name: 'Nenhuma loja cadastrada',
      category: 'Beleza & Skincare',
      planId: 'starter',
      bannerImageUrl: DASHBOARD_MEDIA.storeBeauty,
      description: 'Cadastre sua loja oficial do TikTok Shop para iniciar a triagem.',
      productsCount: 0,
      activeCampaignsCount: 0,
      organicScore: 0,
      avgCommissionPct: 15,
      agencyFeePct: 3,
      creatorNetCommissionPct: 12,
      sampleStockTotal: 0,
      conversionRatePct: 0,
      creatorSatisfaction: 5,
      acceptsAiVideos: true,
      acceptsLives: true,
      minScoreRequired: 0,
      extraRewardsNote: '',
      isSponsoredHighlight: false,
      verificationStatus: 'Em verificação pela equipe',
      active: false,
      isRealRegistered: false,
    };
  }, [effectiveState.stores, effectiveState.activeSellerStoreId]);

  const activeSellerPlan = useMemo(() => {
    return (
      state.sellerPlans.find((p) => p.id === activeSellerStore.planId) || state.sellerPlans[0]
    );
  }, [state.sellerPlans, activeSellerStore.planId]);

  const totalCashAvailableBrl = useMemo(
    () => Number((effectiveState.walletVideosBrl + effectiveState.walletReferralsLivesBrl).toFixed(2)),
    [effectiveState.walletVideosBrl, effectiveState.walletReferralsLivesBrl]
  );

  function appendCreditTxSafe(
    currentBalanceCC: number,
    existingTxs: CreditTransaction[],
    entry: {
      type: CreditTransaction['type'];
      amountCC: number;
      description: string;
      originSource: string;
      budgetSponsor: string;
      idempotencyKey: string;
      status: CreditTransaction['status'];
    }
  ): { nextBalanceCC: number; nextTxs: CreditTransaction[]; applied: boolean } {
    if (!entry.originSource.trim() || !entry.budgetSponsor.trim()) {
      return { nextBalanceCC: currentBalanceCC, nextTxs: existingTxs, applied: false };
    }
    if (existingTxs.some((t) => t.idempotencyKey && t.idempotencyKey === entry.idempotencyKey)) {
      return { nextBalanceCC: currentBalanceCC, nextTxs: existingTxs, applied: false };
    }
    const nextBalanceCC = Math.max(0, currentBalanceCC + entry.amountCC);
    const tx: CreditTransaction = {
      id: makeId('ctx'),
      type: entry.type,
      amountCC: entry.amountCC,
      description: entry.description,
      originSource: entry.originSource,
      budgetSponsor: entry.budgetSponsor,
      balanceAfterCC: nextBalanceCC,
      idempotencyKey: entry.idempotencyKey,
      status: entry.status,
      createdAt: nowIso(),
    };
    return {
      nextBalanceCC,
      nextTxs: [tx, ...existingTxs],
      applied: true,
    };
  }

  function buildReferralMissions(creator: CreatorRecord, targetVideos: number): ReferralMission[] {
    const triageOk = creator.verificationStatus === 'Aprovado';
    const onboardingOk =
      triageOk && creator.strikes < 3 && (creator.inTiktokShop || creator.validVideosTotal >= 1);
    const videosOk = creator.validVideosTotal >= targetVideos;
    return [
      {
        id: 'm-triage',
        title: 'Passar pela triagem cadastral (Admin)',
        completed: triageOk,
        progressLabel: triageOk
          ? 'Aprovado'
          : creator.verificationStatus === 'Recusado'
          ? 'Recusado'
          : 'Em verificação',
      },
      {
        id: 'm-onboarding',
        title: 'Perfil TikTok Shop ativo & diretrizes em dia',
        completed: onboardingOk,
        progressLabel: onboardingOk
          ? 'Concluída'
          : triageOk
          ? 'Pendente ativação'
          : 'Aguardando triagem',
      },
      {
        id: 'm-videos',
        title: `Postar no mínimo ${targetVideos} vídeos válidos aprovados`,
        completed: videosOk,
        progressLabel: `${Math.min(creator.validVideosTotal, targetVideos)}/${targetVideos} vídeos`,
      },
    ];
  }

  function syncAndEvaluateReferrals(
    prev: AppState,
    updatedCreators: CreatorRecord[],
    balCC: number,
    txs: CreditTransaction[]
  ): {
    nextReferrals: ReferralItem[];
    nextBalanceCC: number;
    nextCreditTxs: CreditTransaction[];
    releasedNames: string[];
  } {
    let nextBalanceCC = balCC;
    let nextCreditTxs = txs;
    const releasedNames: string[] = [];
    const minTarget = prev.economyConfig.referralMinValidVideos || 30;

    const nextReferrals = prev.referrals.map((r) => {
      const creator = updatedCreators.find(
        (c) =>
          (r.referredCreatorId && c.id === r.referredCreatorId) ||
          c.tiktokHandle.toLowerCase() === r.referredHandle.toLowerCase()
      );
      if (!creator) return r;

      const targetVideos = r.targetVideosCount || minTarget;
      const triagePassed = creator.verificationStatus === 'Aprovado';
      const missions = buildReferralMissions(creator, targetVideos);
      const allMissionsDone = missions.every((m) => m.completed);
      const notHeld = !prev.payoutHoldCreatorIds.includes(creator.id);

      let released = r.released;
      if (!released && triagePassed && allMissionsDone && notHeld) {
        released = true;
        releasedNames.push(creator.name);
        const referrerIsActive =
          !r.referrerCreatorId || r.referrerCreatorId === prev.activeCreatorId;
        const invitedIsActive = creator.id === prev.activeCreatorId;

        if (referrerIsActive && r.rewardCC > 0) {
          const res = appendCreditTxSafe(nextBalanceCC, nextCreditTxs, {
            type: 'indicacao',
            amountCC: r.rewardCC,
            description: `Indicação elegível concluída: ${creator.name} (triagem + missões + ${targetVideos} vídeos · +${r.rewardCC} CC para ambos)`,
            originSource: `Programa Indique e Ganhe · ${r.id}`,
            budgetSponsor: 'Orçamento de Aquisição Mansory',
            idempotencyKey: `ref-release-${r.id}`,
            status: 'creditado',
          });
          nextBalanceCC = res.nextBalanceCC;
          nextCreditTxs = res.nextTxs;
        }
        if (invitedIsActive && (r.invitedRewardCC ?? 30) > 0) {
          const invCC = r.invitedRewardCC ?? 30;
          const res = appendCreditTxSafe(nextBalanceCC, nextCreditTxs, {
            type: 'indicacao',
            amountCC: invCC,
            description: `Bônus de indicado elegível concluído (${targetVideos} vídeos válidos + missões · +${invCC} CC)`,
            originSource: `Programa Indique e Ganhe (Indicado) · ${r.id}`,
            budgetSponsor: 'Orçamento de Aquisição Mansory',
            idempotencyKey: `ref-invited-${r.id}`,
            status: 'creditado',
          });
          nextBalanceCC = res.nextBalanceCC;
          nextCreditTxs = res.nextTxs;
        }
      }

      return {
        ...r,
        referredCreatorId: creator.id,
        verificationStatus: creator.verificationStatus,
        triagePassed,
        validVideosCount: creator.validVideosTotal,
        targetVideosCount: targetVideos,
        missions,
        released,
      };
    });

    return { nextReferrals, nextBalanceCC, nextCreditTxs, releasedNames };
  }

  function pushAudit(
    prev: AppState,
    actor: 'Admin' | 'Seller',
    action: string,
    details: string,
    includeUndo = true
  ) {
    return {
      id: makeId('aud'),
      actor,
      action,
      details,
      createdAt: nowIso(),
      undoPayload: includeUndo
        ? {
            kind: 'full_snapshot',
            snapshot: JSON.stringify({
              ...prev,
              auditLogs: prev.auditLogs.slice(0, 12),
            }),
          }
        : undefined,
    };
  }

  function setMode(mode: AppMode) {
    setState((prev) => ({ ...prev, mode }));
  }

  function setActiveCreatorId(creatorId: string) {
    setState((prev) => ({ ...prev, activeCreatorId: creatorId }));
  }

  function resetDemo() {
    const fresh = createInitialState();
    setState(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    void refreshRealTikTokCatalog(false);
    notify('Dados da demonstração restaurados. Lojas reais salvas foram preservadas.', 'info');
  }

  function registerNewCreator(input: NewCreatorInput): ActionResult {
    if (isProductionLive && user) {
      void registerRealCreator({
        uid: user.uid,
        email: input.email.trim() || user.email || '',
        name: input.name.trim(),
        tiktokHandle: input.tiktokHandle.trim(),
        tiktokUrl: input.tiktokUrl.trim(),
        whatsapp: input.whatsapp.trim(),
        cpf: input.cpf.trim(),
        uf: input.uf,
        pixType: input.pixType,
        pixKey: input.pixKey,
        followers: Number(input.followers || 0),
        niches: input.niches,
        aiTools: input.aiTools,
        portfolioUrl: input.portfolioUrl.trim(),
        whatsappOptIn: input.whatsappOptIn,
        onboardingPending: false,
      })
        .then(({ referralCode }) => {
          notify(
            `Cadastro salvo no banco real! Código ${referralCode}. Você já pode enviar vídeos enquanto passa por triagem.`
          );
        })
        .catch(() => {
          notify('Não foi possível salvar seu cadastro. Tente novamente.', 'error');
        });
      const fallbackCode = `CR${user.uid.slice(0, 5).toUpperCase()}`;
      return {
        ok: true,
        message: 'Cadastro salvo em nuvem com acesso imediato enquanto passa por triagem.',
        data: { referralCode: fallbackCode, creatorId: user.uid },
      };
    }

    const cleanCpf = input.cpf.trim();
    const duplicateCpf = state.creators.some((c) => c.cpf.trim() === cleanCpf);
    if (duplicateCpf) {
      const msg = 'CPF já cadastrado na plataforma. Contate o suporte para revisão.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    const referralCode = generateReferralCode(input.name);
    const newId = makeId('cr');
    const newCreator: CreatorRecord = {
      id: newId,
      name: input.name.trim(),
      email: input.email.trim(),
      whatsapp: input.whatsapp.trim(),
      cpf: cleanCpf,
      uf: input.uf,
      pixType: input.pixType || 'CPF',
      pixKey: (input.pixKey || '').trim(),
      tiktokHandle: input.tiktokHandle.startsWith('@')
        ? input.tiktokHandle.trim()
        : `@${input.tiktokHandle.trim()}`,
      tiktokUrl: input.tiktokUrl.trim(),
      followers: Number(input.followers || 0),
      sampleVideoLinks: input.sampleVideoLinks.filter((l) => l.trim().length > 0),
      inTiktokShop: input.inTiktokShop,
      hasAffiliateAccess: input.hasAffiliateAccess,
      proofFileName: input.proofFileName || 'comprovante_enviado.png',
      aiTools: input.aiTools,
      niches: input.niches,
      portfolioUrl: input.portfolioUrl.trim(),
      whatsappOptIn: input.whatsappOptIn,
      referralCode,
      referredByCode: input.referredByCode?.trim().toUpperCase() || undefined,
      tier: input.inTiktokShop && input.hasAffiliateAccess ? 'Creator Afiliado' : 'Produtor IA',
      verificationStatus: 'Em verificação pela equipe',
      strikes: 0,
      deviceFingerprint: `FP-${Math.floor(1000 + Math.random() * 8999)}-${input.uf}`,
      availableForSamples: true,
      hasLiveHistory: false,
      liveCount: 0,
      validVideosTotal: 0,
      gmvTotalBrl: 0,
      campaignCompliancePct: 100,
      dailyVideosToday: 0,
      dailyPointsToday: 0,
      scoreIndicators: {
        videoQuality: 60,
        consistency: 50,
        commercial: 50,
        compliance: 92,
        liveQuality: 50,
      },
      sellerReviews: [],
      createdAt: nowIso(),
    };

    setState((prev) => {
      const matchedReferrer = newCreator.referredByCode
        ? prev.creators.find((c) => c.referralCode === newCreator.referredByCode)
        : undefined;
      const targetVideos = prev.economyConfig.referralMinValidVideos || 30;

      const updatedReferrals = matchedReferrer
        ? [
            {
              id: makeId('ref'),
              referrerCreatorId: matchedReferrer.id,
              referredCreatorId: newId,
              referredName: newCreator.name,
              referredHandle: newCreator.tiktokHandle,
              verificationStatus: 'Em verificação pela equipe' as const,
              triagePassed: false,
              validVideosCount: 0,
              targetVideosCount: targetVideos,
              missions: buildReferralMissions(newCreator, targetVideos),
              rewardCC: prev.economyConfig.ccPerReferralCompleted,
              invitedRewardCC: prev.economyConfig.ccPerReferralInvitedBonus ?? 30,
              cashBonusBrl: 0,
              released: false,
              createdAt: nowIso(),
            },
            ...prev.referrals,
          ]
        : prev.referrals;

      return {
        ...prev,
        creators: [newCreator, ...prev.creators],
        referrals: updatedReferrals,
      };
    });

    notify(`Cadastro enviado! Código gerado: ${referralCode}. Já disponível na triagem Admin.`);
    return { ok: true, message: 'Cadastro enviado com sucesso.', data: { referralCode, creatorId: newId } };
  }

  function quickRegisterCreator(input: QuickCreatorInput): ActionResult {
    const cleanName = input.name.trim();
    const cleanEmail = input.email.trim();
    const cleanWhatsapp = input.whatsapp.trim();
    const rawHandle = input.tiktokHandle.trim();
    const cleanHandle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;

    if (!cleanName || !cleanEmail || !cleanWhatsapp || rawHandle.length < 2) {
      const msg = 'Preencha nome, @ do TikTok, e-mail e WhatsApp para entrar na plataforma.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    if (isProductionLive && user) {
      void registerRealCreator({
        uid: user.uid,
        email: cleanEmail || user.email || '',
        name: cleanName,
        tiktokHandle: cleanHandle,
        whatsapp: cleanWhatsapp,
        uf: 'SP',
        onboardingPending: true,
        onboardingFocus: input.focus.trim(),
        onboardingObjectives: input.objectives.trim(),
      })
        .then(() => {
          notify(
            'Cadastro inicial salvo! Você já tem acesso imediato para enviar vídeos enquanto passa por triagem.'
          );
        })
        .catch(() => {
          notify('Erro ao salvar seu cadastro na nuvem. Tente novamente.', 'error');
        });
      setState((prev) => ({ ...prev, mode: 'creator' }));
      return { ok: true, message: 'Cadastro salvo com acesso imediato.' };
    }

    const referralCode = generateReferralCode(cleanName);
    const newId = makeId('cr');
    const slugHandle = cleanHandle.replace(/^@/, '');

    const newCreator: CreatorRecord = {
      id: newId,
      name: cleanName,
      email: cleanEmail,
      whatsapp: cleanWhatsapp,
      cpf: '',
      uf: 'SP',
      tiktokHandle: cleanHandle,
      tiktokUrl: `https://www.tiktok.com/@${slugHandle}`,
      followers: 0,
      sampleVideoLinks: [],
      inTiktokShop: true,
      hasAffiliateAccess: false,
      proofFileName: '',
      aiTools: [],
      niches: [],
      portfolioUrl: '',
      whatsappOptIn: true,
      referralCode,
      tier: 'Produtor IA',
      verificationStatus: 'Em verificação pela equipe',
      strikes: 0,
      deviceFingerprint: `FP-${Math.floor(1000 + Math.random() * 8999)}-PRE`,
      availableForSamples: false,
      hasLiveHistory: input.focus.toLowerCase().includes('live'),
      liveCount: 0,
      validVideosTotal: 0,
      gmvTotalBrl: 0,
      campaignCompliancePct: 100,
      dailyVideosToday: 0,
      dailyPointsToday: 0,
      scoreIndicators: {
        videoQuality: 60,
        consistency: 50,
        commercial: 50,
        compliance: 92,
        liveQuality: 50,
      },
      sellerReviews: [],
      onboardingPending: true,
      onboardingFocus: input.focus.trim(),
      onboardingObjectives: input.objectives.trim(),
      createdAt: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      mode: 'creator',
      activeCreatorId: newId,
      creators: [newCreator, ...prev.creators],
    }));

    notify(
      `Bem-vindo(a), ${cleanName}! Acesso liberado ao Portal do Creator. Conclua o restante do cadastro no painel.`
    );
    return { ok: true, message: 'Acesso liberado.', data: { creatorId: newId, referralCode } };
  }

  async function submitOfficialCreatorRegistration(params: {
    step1: QuickCreatorInput;
    step2?: CompleteCreatorOnboardingInput & {
      pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
      pixKey?: string;
    };
    authenticatedUser?: {
      uid: string;
      email?: string | null;
      emailVerified?: boolean;
      displayName?: string | null;
    } | null;
  }): Promise<{
    status: 'created' | 'already_exists' | 'error';
    message: string;
    existingSummary?: {
      name: string;
      tiktokHandle: string;
      onboardingPending: boolean;
    };
  }> {
    const cleanName = params.step1.name.trim();
    const cleanEmail = params.step1.email.trim();
    const cleanWhatsapp = params.step1.whatsapp.trim();
    const rawHandle = (params.step2?.tiktokHandle || params.step1.tiktokHandle).trim();
    const cleanHandle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;

    if (cleanName.length < 2 || !cleanEmail || !cleanWhatsapp || rawHandle.length < 2) {
      const msg = 'Preencha nome, @ do TikTok, e-mail e WhatsApp para continuar.';
      notify(msg, 'error');
      return { status: 'error', message: msg };
    }

    const effectiveUser = params.authenticatedUser ?? user;
    const useLiveDb = Boolean(effectiveUser && effectiveUser.emailVerified && !demoMode);

    if (useLiveDb && effectiveUser) {
      try {
        const existing = await getExistingCreatorSummary(effectiveUser.uid);
        if (existing.exists) {
          const msg = 'Esta conta Google já possui um cadastro de Criador na Mansory.';
          notify(msg, 'info');
          return {
            status: 'already_exists',
            message: msg,
            existingSummary: {
              name: existing.name || cleanName,
              tiktokHandle: existing.tiktokHandle || cleanHandle,
              onboardingPending: Boolean(existing.onboardingPending),
            },
          };
        }

        const step2 = params.step2;
        const cleanSampleLinks = (step2?.sampleVideoLinks || [])
          .map((l) => l.trim())
          .filter(Boolean);

        await registerRealCreator({
          uid: effectiveUser.uid,
          email: cleanEmail || effectiveUser.email || '',
          name: cleanName,
          tiktokHandle: cleanHandle,
          tiktokUrl:
            step2?.tiktokUrl?.trim() ||
            `https://www.tiktok.com/${cleanHandle}`,
          whatsapp: cleanWhatsapp,
          cpf: step2?.cpf?.trim() || '',
          uf: step2?.uf || 'SP',
          address: step2?.address,
          pixType: step2?.pixType || undefined,
          pixKey: step2?.pixKey?.trim() || '',
          followers: step2 ? Number(step2.followers || 0) : 0,
          sampleVideoLinks: cleanSampleLinks,
          inTiktokShop: step2 ? step2.inTiktokShop : true,
          hasAffiliateAccess: step2 ? step2.hasAffiliateAccess : false,
          proofFileName: step2?.proofFileName?.trim() || '',
          referredByCode: step2?.referredByCode?.trim().toUpperCase() || '',
          niches: step2?.niches && step2.niches.length > 0 ? step2.niches : [],
          aiTools: step2?.aiTools && step2.aiTools.length > 0 ? step2.aiTools : [],
          portfolioUrl: step2?.portfolioUrl?.trim() || '',
          whatsappOptIn: step2 ? step2.whatsappOptIn : true,
          onboardingPending: !step2,
          onboardingFocus: params.step1.focus.trim(),
          onboardingObjectives: params.step1.objectives.trim(),
        });

        setState((prev) => ({ ...prev, mode: 'creator' }));
        notify(
          step2
            ? `Cadastro completo enviado, ${cleanName}! Você será notificado no WhatsApp assim que o Admin aprovar seu perfil.`
            : `Etapa 1 salva, ${cleanName}! Conclua a Etapa 2 para enviar seu cadastro à triagem do Admin.`
        );
        return {
          status: 'created',
          message: step2
            ? 'Cadastro completo enviado para análise do Admin.'
            : 'Etapa 1 salva. Conclua a Etapa 2 para iniciar a triagem.',
        };
      } catch {
        const msg = 'Não foi possível salvar seu cadastro na nuvem. Tente novamente.';
        notify(msg, 'error');
        return { status: 'error', message: msg };
      }
    }

    if (!demoMode) {
      const msg = 'Conecte sua conta Google verificada para criar seu acesso oficial.';
      notify(msg, 'error');
      return { status: 'error', message: msg };
    }

    // Isolated Admin Demo Mode duplicate check & creation
    const existingDemo = state.creators.find(
      (c) =>
        c.email.trim().toLowerCase() === cleanEmail.toLowerCase() ||
        c.tiktokHandle.trim().toLowerCase() === cleanHandle.toLowerCase()
    );
    if (existingDemo) {
      const msg = 'Já existe um Criador cadastrado com este e-mail ou @ do TikTok.';
      notify(msg, 'info');
      return {
        status: 'already_exists',
        message: msg,
        existingSummary: {
          name: existingDemo.name,
          tiktokHandle: existingDemo.tiktokHandle,
          onboardingPending: Boolean(existingDemo.onboardingPending),
        },
      };
    }

    const step2 = params.step2;
    const referralCode = generateReferralCode(cleanName);
    const newId = makeId('cr');
    const slugHandle = cleanHandle.replace(/^@/, '');

    const newCreator: CreatorRecord = {
      id: newId,
      name: cleanName,
      email: cleanEmail,
      whatsapp: cleanWhatsapp,
      cpf: step2?.cpf?.trim() || '',
      uf: step2?.uf || 'SP',
      pixType: step2?.pixType,
      pixKey: step2?.pixKey?.trim() || '',
      tiktokHandle: cleanHandle,
      tiktokUrl: step2?.tiktokUrl?.trim() || `https://www.tiktok.com/@${slugHandle}`,
      followers: step2 ? Number(step2.followers || 0) : 0,
      sampleVideoLinks: (step2?.sampleVideoLinks || []).map((l) => l.trim()).filter(Boolean),
      inTiktokShop: step2 ? step2.inTiktokShop : true,
      hasAffiliateAccess: step2 ? step2.hasAffiliateAccess : false,
      proofFileName: step2?.proofFileName?.trim() || '',
      aiTools: step2?.aiTools || [],
      niches: step2?.niches || [],
      portfolioUrl: step2?.portfolioUrl?.trim() || '',
      whatsappOptIn: step2 ? step2.whatsappOptIn : true,
      referralCode,
      referredByCode: step2?.referredByCode?.trim().toUpperCase() || undefined,
      tier: step2 && step2.inTiktokShop && step2.hasAffiliateAccess ? 'Creator Afiliado' : 'Produtor IA',
      verificationStatus: 'Em verificação pela equipe',
      strikes: 0,
      deviceFingerprint: `FP-${Math.floor(1000 + Math.random() * 8999)}-PRE`,
      availableForSamples: Boolean(step2),
      hasLiveHistory: params.step1.focus.toLowerCase().includes('live') || params.step1.focus.toLowerCase().includes('ao vivo'),
      liveCount: 0,
      validVideosTotal: 0,
      gmvTotalBrl: 0,
      campaignCompliancePct: 100,
      dailyVideosToday: 0,
      dailyPointsToday: 0,
      scoreIndicators: {
        videoQuality: 60,
        consistency: 50,
        commercial: 50,
        compliance: 92,
        liveQuality: 50,
      },
      sellerReviews: [],
      onboardingPending: !step2,
      onboardingFocus: params.step1.focus.trim(),
      onboardingObjectives: params.step1.objectives.trim(),
      createdAt: nowIso(),
    };

    setState((prev) => ({
      ...prev,
      mode: 'creator',
      activeCreatorId: newId,
      creators: [newCreator, ...prev.creators],
    }));

    notify(
      step2
        ? `Cadastro completo concluído, ${cleanName}! Bem-vindo(a) ao Portal do Criador.`
        : `Etapa 1 salva, ${cleanName}! Conclua a Etapa 2 para enviar seu perfil à análise do Admin.`
    );
    return { status: 'created', message: 'Cadastro enviado para análise do Admin.' };
  }

  function completeCreatorOnboarding(
    creatorId: string,
    input: CompleteCreatorOnboardingInput
  ): ActionResult {
    const cleanCpf = (input.cpf || '').trim();
    const cleanAiTools = input.aiTools ?? [];
    const cleanPortfolio = (input.portfolioUrl || '').trim();
    const cleanProof = (input.proofFileName || '').trim();

    const cleanHandle = input.tiktokHandle.startsWith('@')
      ? input.tiktokHandle.trim()
      : `@${input.tiktokHandle.trim()}`;
    const refCode = input.referredByCode?.trim().toUpperCase() || undefined;

    if (isProductionLive && user) {
      const targetReal = production.myCreatorProfile;
      const sampleLinks = input.sampleVideoLinks.filter((l) => l.trim().length > 0);
      const promise = targetReal
        ? updateRealCreatorProfile(user.uid, {
            cpf: cleanCpf,
            uf: input.uf,
            address: input.address,
            tiktokHandle: cleanHandle,
            tiktokUrl: input.tiktokUrl.trim(),
            followers: Number(input.followers || 0),
            sampleVideoLinks: sampleLinks,
            inTiktokShop: input.inTiktokShop,
            hasAffiliateAccess: input.hasAffiliateAccess,
            proofFileName: cleanProof,
            aiTools: cleanAiTools,
            niches: input.niches,
            portfolioUrl: cleanPortfolio,
            referredByCode: refCode,
            whatsappOptIn: input.whatsappOptIn,
            availableForSamples: true,
            onboardingPending: false,
          })
        : registerRealCreator({
            uid: user.uid,
            email: user.email || '',
            name: user.displayName || user.email?.split('@')[0] || 'Criador Mansory',
            tiktokHandle: cleanHandle,
            tiktokUrl: input.tiktokUrl.trim(),
            whatsapp: activeCreator.whatsapp || '',
            cpf: cleanCpf,
            uf: input.uf,
            address: input.address,
            followers: Number(input.followers || 0),
            sampleVideoLinks: sampleLinks,
            inTiktokShop: input.inTiktokShop,
            hasAffiliateAccess: input.hasAffiliateAccess,
            proofFileName: cleanProof,
            referredByCode: refCode,
            aiTools: cleanAiTools,
            niches: input.niches,
            portfolioUrl: cleanPortfolio,
            whatsappOptIn: input.whatsappOptIn,
            onboardingPending: false,
          });

      void promise
        .then(() => {
          notify('Cadastro completo salvo! Seus dados já estão na fila de triagem do Admin.');
        })
        .catch(() => {
          notify('Não foi possível salvar os dados complementares.', 'error');
        });

      return {
        ok: true,
        message: 'Cadastro completo enviado.',
        data: { referralCode: activeCreator.referralCode, creatorId: user.uid },
      };
    }

    if (cleanCpf) {
      const duplicateCpf = state.creators.some(
        (c) => c.id !== creatorId && c.cpf.trim() !== '' && c.cpf.trim() === cleanCpf
      );
      if (duplicateCpf) {
        const msg = 'CPF já cadastrado na plataforma. Contate o suporte para revisão.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const targetCreator = state.creators.find((c) => c.id === creatorId);
    if (!targetCreator) {
      return { ok: false, message: 'Creator não encontrado.' };
    }

    setState((prev) => {
      const updatedCreator: CreatorRecord = {
        ...targetCreator,
        cpf: cleanCpf,
        uf: input.uf,
        tiktokHandle: cleanHandle,
        tiktokUrl: input.tiktokUrl.trim(),
        followers: Number(input.followers || 0),
        sampleVideoLinks: input.sampleVideoLinks.filter((l) => l.trim().length > 0),
        inTiktokShop: input.inTiktokShop,
        hasAffiliateAccess: input.hasAffiliateAccess,
        proofFileName: cleanProof,
        aiTools: cleanAiTools,
        niches: input.niches,
        portfolioUrl: cleanPortfolio,
        referredByCode: refCode,
        whatsappOptIn: input.whatsappOptIn,
        tier: input.inTiktokShop && input.hasAffiliateAccess ? 'Creator Afiliado' : 'Produtor IA',
        availableForSamples: true,
        onboardingPending: false,
      };

      const matchedReferrer = refCode
        ? prev.creators.find((c) => c.referralCode === refCode && c.id !== creatorId)
        : undefined;
      const alreadyHasReferral = prev.referrals.some((r) => r.referredCreatorId === creatorId);
      const targetVideos = prev.economyConfig.referralMinValidVideos || 30;

      const updatedReferrals =
        matchedReferrer && !alreadyHasReferral
          ? [
              {
                id: makeId('ref'),
                referrerCreatorId: matchedReferrer.id,
                referredCreatorId: creatorId,
                referredName: updatedCreator.name,
                referredHandle: updatedCreator.tiktokHandle,
                verificationStatus: updatedCreator.verificationStatus,
                triagePassed: updatedCreator.verificationStatus === 'Aprovado',
                validVideosCount: updatedCreator.validVideosTotal,
                targetVideosCount: targetVideos,
                missions: buildReferralMissions(updatedCreator, targetVideos),
                rewardCC: prev.economyConfig.ccPerReferralCompleted,
                invitedRewardCC: prev.economyConfig.ccPerReferralInvitedBonus ?? 30,
                cashBonusBrl: 0,
                released: false,
                createdAt: nowIso(),
              },
              ...prev.referrals,
            ]
          : prev.referrals;

      return {
        ...prev,
        creators: prev.creators.map((c) => (c.id === creatorId ? updatedCreator : c)),
        referrals: updatedReferrals,
      };
    });

    notify('Cadastro completo! Seus dados foram enviados para a triagem da equipe Mansory.');
    return {
      ok: true,
      message: 'Cadastro concluído com sucesso.',
      data: { referralCode: targetCreator.referralCode, creatorId },
    };
  }

  function quickRegisterBrand(input: QuickBrandInput): ActionResult {
    const cleanBrand = input.brandName.trim();
    const cleanContact = input.contactName.trim();
    const cleanEmail = input.email.trim();
    const cleanWhatsapp = input.whatsapp.trim();

    if (!cleanBrand || !cleanContact || !cleanEmail || !cleanWhatsapp) {
      const msg = 'Preencha nome, marca/loja, e-mail e WhatsApp para entrar na plataforma.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    if (isProductionLive) {
      setState((prev) => ({ ...prev, mode: 'seller' }));
      notify(
        'Direcionando para o cadastro real da loja TikTok Shop (CNPJ e link oficial obrigatórios para triagem).',
        'info'
      );
      return { ok: true, message: 'Direcionado para o cadastro real da loja.' };
    }

    const newStoreId = makeId('store');
    const newStore: StoreProfile = {
      id: newStoreId,
      name: cleanBrand,
      category: 'Em definição',
      planId: 'starter',
      bannerImageUrl: DASHBOARD_MEDIA.storeBeauty,
      description:
        input.objectives.trim() ||
        'Operação recém-iniciada na Mansory. Conclua o restante do cadastro da marca.',
      productsCount: 0,
      activeCampaignsCount: 0,
      organicScore: 70,
      avgCommissionPct: 12,
      agencyFeePct: 2,
      creatorNetCommissionPct: 10,
      sampleStockTotal: 0,
      conversionRatePct: 0,
      creatorSatisfaction: 5,
      acceptsAiVideos: true,
      acceptsLives: input.focus.toLowerCase().includes('live'),
      minScoreRequired: 400,
      extraRewardsNote: 'Cadastro inicial concluído — finalize os dados operacionais da marca.',
      isSponsoredHighlight: false,
      onboardingPending: true,
      contactName: cleanContact,
      contactEmail: cleanEmail,
      contactWhatsapp: cleanWhatsapp,
      operationFocus: input.focus.trim(),
      operationObjectives: input.objectives.trim(),
    };

    setState((prev) => ({
      ...prev,
      mode: 'seller',
      activeSellerStoreId: newStoreId,
      stores: [newStore, ...prev.stores],
    }));

    notify(
      `Bem-vinda, ${cleanBrand}! Acesso liberado ao Portal do Seller. Conclua o restante do cadastro da marca no painel.`
    );
    return { ok: true, message: 'Acesso liberado para a marca.', data: { storeId: newStoreId } };
  }

  async function submitOfficialBrandRegistration(params: {
    step1: QuickBrandInput;
    authenticatedUser?: {
      uid: string;
      email?: string | null;
      emailVerified?: boolean;
    } | null;
  }): Promise<{
    status: 'created' | 'already_exists' | 'error';
    message: string;
    existingStoreName?: string;
  }> {
    const cleanBrand = params.step1.brandName.trim();
    const cleanContact = params.step1.contactName.trim();
    const cleanEmail = params.step1.email.trim();
    const cleanWhatsapp = params.step1.whatsapp.trim();

    if (!cleanBrand || !cleanContact || !cleanEmail || !cleanWhatsapp) {
      const msg = 'Preencha nome, marca/loja, e-mail e WhatsApp para entrar na plataforma.';
      notify(msg, 'error');
      return { status: 'error', message: msg };
    }

    const effectiveUser = params.authenticatedUser ?? user;
    const useLiveDb = Boolean(effectiveUser && effectiveUser.emailVerified && !demoMode);

    if (useLiveDb && effectiveUser) {
      try {
        const existingStore = await getExistingOwnedStoreSummary(effectiveUser.uid);
        if (existingStore.exists) {
          const msg = `Esta conta Google já possui a loja "${existingStore.storeName}" cadastrada na Mansory.`;
          notify(msg, 'info');
          return {
            status: 'already_exists',
            message: msg,
            existingStoreName: existingStore.storeName,
          };
        }

        setBrandOnboardingDraft({
          contactName: cleanContact,
          brandName: cleanBrand,
          email: cleanEmail,
          whatsapp: cleanWhatsapp,
          focus: params.step1.focus.trim(),
          objectives: params.step1.objectives.trim(),
        });
        setState((prev) => ({ ...prev, mode: 'seller' }));
        notify(
          `Acesso liberado para ${cleanBrand}! Complete os dados oficiais da loja TikTok Shop (CNPJ e link) no Portal do Lojista.`
        );
        return {
          status: 'created',
          message: 'Direcionado para concluir o cadastro da marca no Portal do Lojista.',
        };
      } catch {
        const msg = 'Não foi possível verificar o cadastro da marca. Tente novamente.';
        notify(msg, 'error');
        return { status: 'error', message: msg };
      }
    }

    if (!demoMode) {
      const msg = 'Conecte sua conta Google verificada para acessar o Portal do Lojista.';
      notify(msg, 'error');
      return { status: 'error', message: msg };
    }

    const existingDemoStore = state.stores.find(
      (s) =>
        (s.contactEmail && s.contactEmail.trim().toLowerCase() === cleanEmail.toLowerCase()) ||
        s.name.trim().toLowerCase() === cleanBrand.toLowerCase()
    );
    if (existingDemoStore) {
      const msg = `Já existe uma marca cadastrada (${existingDemoStore.name}) com estes dados.`;
      notify(msg, 'info');
      return {
        status: 'already_exists',
        message: msg,
        existingStoreName: existingDemoStore.name,
      };
    }

    const res = quickRegisterBrand(params.step1);
    return res.ok
      ? { status: 'created', message: res.message }
      : { status: 'error', message: res.message };
  }

  function completeBrandOnboarding(
    storeId: string,
    input: CompleteBrandOnboardingInput
  ): ActionResult {
    const cleanCnpj = input.cnpj.trim();
    if (!cleanCnpj || !input.category.trim()) {
      const msg = 'Informe o CNPJ e a categoria principal da marca.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    const avgPct = Math.max(5, Math.min(40, Number(input.avgCommissionPct || 12)));
    const agencyPct = 2;
    const creatorNetPct = Math.max(3, avgPct - agencyPct);

    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId
          ? {
              ...s,
              cnpj: cleanCnpj,
              category: input.category.trim(),
              tiktokShopUrl: input.tiktokShopUrl.trim(),
              description: input.description.trim() || s.description,
              avgCommissionPct: avgPct,
              agencyFeePct: agencyPct,
              creatorNetCommissionPct: creatorNetPct,
              acceptsAiVideos: input.acceptsAiVideos,
              acceptsLives: input.acceptsLives,
              sampleStockTotal: Math.max(0, Number(input.sampleStockTotal || 0)),
              extraRewardsNote: 'Loja verificada e ativa para campanhas na rede Mansory.',
              onboardingPending: false,
            }
          : s
      ),
    }));

    notify('Cadastro da marca concluído! Sua loja está pronta para criar campanhas.');
    return { ok: true, message: 'Cadastro da marca concluído.' };
  }

  function updateActiveCreatorProfile(patch: Partial<CreatorRecord>): ActionResult {
    if (isProductionLive && user) {
      void updateRealCreatorProfile(user.uid, patch)
        .then(() => notify('Dados cadastrais salvos.'))
        .catch(() => notify('Não foi possível atualizar seu perfil.', 'error'));
      return { ok: true, message: 'Atualização enviada.' };
    }

    setState((prev) => ({
      ...prev,
      creators: prev.creators.map((c) => (c.id === prev.activeCreatorId ? { ...c, ...patch } : c)),
    }));
    notify('Dados cadastrais atualizados.');
    return { ok: true, message: 'Perfil atualizado.' };
  }

  function toggleWhatsappGroup(groupId: string) {
    setState((prev) => {
      const exists = prev.whatsappGroupsJoined.includes(groupId);
      const next = exists
        ? prev.whatsappGroupsJoined.filter((g) => g !== groupId)
        : [...prev.whatsappGroupsJoined, groupId];
      return { ...prev, whatsappGroupsJoined: next };
    });
    notify('Preferência de comunidade atualizada.', 'info');
  }

  function addProductAngle(productId: string, angle: CreativeAngle) {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId ? { ...p, angles: [angle, ...p.angles] } : p
      ),
    }));
    notify(`Novo ângulo "${angle.angleTitle}" adicionado ao produto.`);
  }

  function submitVideo(input: {
    productId: string;
    tiktokUrl: string;
    fileName: string;
    notes?: string;
  }): ActionResult {
    const product = effectiveState.products.find((p) => p.id === input.productId);
    if (!product) return { ok: false, message: 'Produto não encontrado.' };

    const normCheck = normalizeTikTokVideoUrl(input.tiktokUrl);
    if (!normCheck.valid) {
      const msg = normCheck.reason || 'Informe uma URL válida do vídeo publicado no TikTok.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    if (activeCreatorScore < product.minScoreRequired) {
      const msg = `Este produto exige Pontuação do Criador mínima de ${product.minScoreRequired} pts (sua atual: ${activeCreatorScore} pts).`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    if (product.todayCount >= product.dailyLimit) {
      const msg = `Limite diário atingido neste produto (${product.dailyLimit}/${product.dailyLimit} vídeos hoje).`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    const duplicated = effectiveState.videos.some((v) => {
      const existingNorm = normalizeTikTokVideoUrl(v.tiktokUrl);
      return (
        v.tiktokUrl.trim().toLowerCase() === input.tiktokUrl.trim().toLowerCase() ||
        (existingNorm.valid && existingNorm.linkLockId === normCheck.linkLockId)
      );
    });
    if (duplicated) {
      const msg = 'URL duplicada: este link do TikTok já foi enviado anteriormente.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    // Real production mode: atomic write with global anti-duplicate link lock
    // and mandatory manual Admin review (0 CC / 0 pts until approved)
    if (isProductionLive && user) {
      if (!hasRealCreatorProfile) {
        const msg = 'Conclua seu cadastro completo de criador antes de enviar vídeos.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }

      if (!isAdmin && activeCreator.verificationStatus !== 'Aprovado') {
        const msg =
          'Seu cadastro ainda está em triagem. O envio de vídeos é liberado somente após a aprovação do Admin.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }

      void submitRealVideo({
        creatorUid: user.uid,
        creatorName: activeCreator.name,
        storeId: product.storeId,
        productId: product.id,
        productName: product.name,
        tiktokUrl: input.tiktokUrl.trim(),
        fileName: input.fileName || 'video_tiktok.mp4',
        notes: input.notes,
      }).then((res) => {
        notify(res.message, res.ok ? 'success' : 'error');
        if (res.ok) {
          trackEvent(user.uid, 'video_submitted', {
            surface: 'creator',
            entityType: 'product',
            entityId: product.id,
          });
        }
      });

      return {
        ok: true,
        message:
          'Link registrado com trava anti-duplicidade e enviado para a fila de revisão manual do Admin.',
      };
    }

    // Demo Mode also enforces manual Admin review so behavior is 100% consistent
    const evaluation = evaluateVideoQualityDeterministic({
      tiktokUrl: input.tiktokUrl,
      fileName: input.fileName,
      notes: input.notes,
    });

    const isAutoApproved = false;
    const isHumanReview = true;
    const status = 'revisao_humana' as const;
    const tierInfo = getProgressiveVideoTier(activeCreator.validVideosTotal, state.economyConfig);
    const creditsAwarded = 0;
    const dailyPointsAwarded = 0;

    const newVideoId = makeId('vid');

    setState((prev) => {
      const updatedProducts = prev.products.map((p) =>
        p.id === product.id && isAutoApproved
          ? {
              ...p,
              todayCount: p.todayCount + 1,
              validVideosCount: p.validVideosCount + 1,
            }
          : p
      );

      const updatedCreators = prev.creators.map((c) => {
        if (c.id !== prev.activeCreatorId) return c;
        if (!isAutoApproved) return c;
        return {
          ...c,
          validVideosTotal: c.validVideosTotal + 1,
          dailyVideosToday: (c.dailyVideosToday || 0) + 1,
          dailyPointsToday: c.dailyPointsToday + dailyPointsAwarded,
          scoreIndicators: {
            ...c.scoreIndicators,
            videoQuality: clampIndicator(
              c.scoreIndicators.videoQuality + (evaluation.total >= 90 ? 3 : 2)
            ),
            consistency: clampIndicator(c.scoreIndicators.consistency + 1),
          },
        };
      });

      const newlyCompletedChallenges: CreatorChallenge[] = [];
      const nextChallenges = prev.challenges.map((chg) => {
        if (!isAutoApproved || chg.status === 'concluido') return chg;
        const shouldAdvance =
          (chg.id === 'chg-1' && evaluation.total >= 85) ||
          chg.id === 'chg-3' ||
          (chg.metricLabel.toLowerCase().includes('vídeo') &&
            chg.id !== 'chg-1' &&
            chg.id !== 'chg-3');
        if (!shouldAdvance) return chg;

        const nextProg = Math.min(chg.targetProgress, chg.currentProgress + 1);
        const completed = nextProg >= chg.targetProgress;
        const updatedChg: CreatorChallenge = {
          ...chg,
          currentProgress: nextProg,
          status: completed ? 'concluido' : 'em_andamento',
        };
        if (completed) newlyCompletedChallenges.push(updatedChg);
        return updatedChg;
      });

      const nextScoreEvents = isAutoApproved
        ? [
            {
              id: makeId('sev'),
              creatorId: prev.activeCreatorId,
              creatorName: activeCreator.name,
              indicatorKey: 'videoQuality' as const,
              delta: evaluation.total >= 90 ? 3 : 2,
              reason: `Vídeo aprovado com Nota de Qualidade ${evaluation.total} em ${product.name}.`,
              source: 'video' as const,
              createdAt: nowIso(),
              contestationStatus: 'none' as const,
            },
            ...prev.scoreEvents,
          ]
        : prev.scoreEvents;

      let nextBalCC = prev.creditBalanceCC;
      let nextCreditTxs = prev.creditTransactions;

      if (isAutoApproved && creditsAwarded > 0) {
        const res = appendCreditTxSafe(nextBalCC, nextCreditTxs, {
          type: 'video',
          amountCC: creditsAwarded,
          description: `Vídeo aprovado (Nota ${evaluation.total} · ${tierInfo.tierLabel}) — ${product.name}`,
          originSource: `Vídeo Aprovado · ${tierInfo.tierLabel}`,
          budgetSponsor: `Carteira de Campanhas · ${product.sellerName}`,
          idempotencyKey: `vid-${newVideoId}`,
          status: 'creditado',
        });
        nextBalCC = res.nextBalanceCC;
        nextCreditTxs = res.nextTxs;
      }

      let nextWalletVideosBrl = prev.walletVideosBrl;
      let nextCashTxs = prev.cashTransactions;

      for (const chg of newlyCompletedChallenges) {
        if (chg.rewardType === 'CC') {
          const res = appendCreditTxSafe(nextBalCC, nextCreditTxs, {
            type: 'missao',
            amountCC: chg.rewardAmount,
            description: `Desafio concluído: ${chg.title}`,
            originSource: `Desafio de Criadores · ${chg.id}`,
            budgetSponsor: chg.sponsor,
            idempotencyKey: `challenge-${chg.id}`,
            status: 'creditado',
          });
          nextBalCC = res.nextBalanceCC;
          nextCreditTxs = res.nextTxs;
        } else {
          nextWalletVideosBrl = Number((nextWalletVideosBrl + chg.rewardAmount).toFixed(2));
          nextCashTxs = [
            {
              id: makeId('btx'),
              origin: 'Desafio / Bônus',
              amountBrl: chg.rewardAmount,
              description: `Desafio concluído: ${chg.title} (${chg.sponsor})`,
              status: 'creditado',
              createdAt: nowIso(),
            },
            ...nextCashTxs,
          ];
        }
      }

      const refEval = syncAndEvaluateReferrals(prev, updatedCreators, nextBalCC, nextCreditTxs);
      nextBalCC = refEval.nextBalanceCC;
      nextCreditTxs = refEval.nextCreditTxs;

      return {
        ...prev,
        products: updatedProducts,
        creators: updatedCreators,
        referrals: refEval.nextReferrals,
        challenges: nextChallenges,
        scoreEvents: nextScoreEvents,
        creditBalanceCC: nextBalCC,
        creditTransactions: nextCreditTxs,
        walletVideosBrl: nextWalletVideosBrl,
        cashTransactions: nextCashTxs,
        videos: [
          {
            id: newVideoId,
            creatorId: prev.activeCreatorId,
            creatorName: activeCreator.name,
            productId: product.id,
            productName: product.name,
            tiktokUrl: input.tiktokUrl.trim(),
            fileName: input.fileName || 'video_9_16.mp4',
            qualityScore: evaluation.total,
            breakdown: evaluation.breakdown,
            status,
            creditsAwarded,
            dailyPointsAwarded,
            pHashAlert: isHumanReview,
            feedback: evaluation.feedback,
            createdAt: nowIso(),
          },
          ...prev.videos,
        ],
      };
    });

    const msg = isAutoApproved
      ? `Vídeo aprovado automaticamente (Nota ${evaluation.total}/100 · ${tierInfo.tierLabel})! +${creditsAwarded} CC e +${dailyPointsAwarded} pts diários.`
      : isHumanReview
      ? `Nota de Qualidade ${evaluation.total}/100: vídeo encaminhado para Revisão Humana no Painel Administrativo.`
      : `Nota de Qualidade ${evaluation.total}/100: vídeo reprovado automaticamente. Confira o feedback por critério.`;

    notify(msg, isAutoApproved ? 'success' : isHumanReview ? 'info' : 'error');
    return {
      ok: true,
      message: msg,
      data: { videoId: newVideoId, status, evaluation, creditsAwarded, dailyPointsAwarded },
    };
  }

  function redeemCoupon(couponId: string): ActionResult {
    const coupon = state.coupons.find((c) => c.id === couponId);
    if (!coupon) return { ok: false, message: 'Cupom não encontrado.' };
    if (coupon.quotaRemaining <= 0) {
      notify('Cota deste cupom esgotada.', 'error');
      return { ok: false, message: 'Cota esgotada.' };
    }
    if (state.creditBalanceCC < coupon.costCC) {
      notify(`Saldo insuficiente: você precisa de ${coupon.costCC} CC.`, 'error');
      return { ok: false, message: 'Saldo insuficiente de Moedas de Criador.' };
    }

    const code = `COINS-${coupon.discountBrl}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const redeemedId = makeId('rcp');
    setState((prev) => {
      const res = appendCreditTxSafe(prev.creditBalanceCC, prev.creditTransactions, {
        type: 'cupom',
        amountCC: -coupon.costCC,
        description: `Resgate ${coupon.title} (${code})`,
        originSource: `Cupons de Criadores · ${coupon.id}`,
        budgetSponsor: coupon.sellerName,
        idempotencyKey: `coupon-${redeemedId}`,
        status: 'resgatado',
      });
      return {
        ...prev,
        creditBalanceCC: res.nextBalanceCC,
        coupons: prev.coupons.map((c) =>
          c.id === couponId ? { ...c, quotaRemaining: Math.max(0, c.quotaRemaining - 1) } : c
        ),
        redeemedCoupons: [
          {
            id: redeemedId,
            couponId: coupon.id,
            title: `${coupon.title} — ${coupon.sellerName}`,
            code,
            discountBrl: coupon.discountBrl,
            costCC: coupon.costCC,
            redeemedAt: nowIso(),
          },
          ...prev.redeemedCoupons,
        ],
        creditTransactions: res.nextTxs,
      };
    });

    notify(`Cupom ${code} resgatado com ${coupon.costCC} CC!`);
    return { ok: true, message: `Cupom ${code} gerado.`, data: { code } };
  }

  function placeSampleBid(opportunityId: string, bidCC: number): ActionResult {
    const opp = state.sampleOpportunities.find((o) => o.id === opportunityId);
    if (!opp || opp.mode !== 'auction' || opp.status !== 'aberta') {
      return { ok: false, message: 'Leilão indisponível ou já encerrado.' };
    }
    if (activeCreatorScore < opp.minScoreRequired) {
      const msg = `Score mínimo para este leilão é ${opp.minScoreRequired} pts.`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
    if (bidCC < opp.costOrMinBidCC) {
      const msg = `Lance mínimo é ${opp.costOrMinBidCC} CC.`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
    if (bidCC > state.creditBalanceCC) {
      const msg = 'Saldo de Moedas de Criador insuficiente para este lance.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
    if (opp.bids.some((b) => b.creatorId === activeCreator.id && b.status === 'ativa')) {
      const msg = 'Você já possui uma oferta ativa neste leilão.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    const productMatchPct = activeCreator.niches.includes(opp.category) ? 95 : 74;
    const maxBidRef = Math.max(opp.costOrMinBidCC * 2.5, bidCC, 80);
    const totalWeightedScore = computeSampleAuctionScore({
      creatorScore: activeCreatorScore,
      bidCC,
      maxBidReferenceCC: maxBidRef,
      campaignHistoryPct: activeCreator.campaignCompliancePct,
      productMatchPct,
    });

    const bidId = makeId('bid');
    setState((prev) => {
      const res = appendCreditTxSafe(prev.creditBalanceCC, prev.creditTransactions, {
        type: 'leilao_reserva',
        amountCC: -bidCC,
        description: `Reserva de lance no Leilão de Amostra: ${opp.productName}`,
        originSource: `Leilão de Amostras · ${opp.id}`,
        budgetSponsor: opp.sellerName,
        idempotencyKey: `bid-${opp.id}-${activeCreator.id}`,
        status: 'reservado',
      });
      return {
        ...prev,
        creditBalanceCC: res.nextBalanceCC,
        creditTransactions: res.nextTxs,
        sampleOpportunities: prev.sampleOpportunities.map((o) =>
          o.id === opportunityId
            ? {
                ...o,
                bids: [
                  ...o.bids,
                  {
                    id: bidId,
                    creatorId: activeCreator.id,
                    creatorName: activeCreator.name,
                    creatorScore: activeCreatorScore,
                    campaignHistoryPct: activeCreator.campaignCompliancePct,
                    productMatchPct,
                    bidCC,
                    totalWeightedScore,
                    status: 'ativa',
                    createdAt: nowIso(),
                  },
                ],
              }
            : o
        ),
      };
    });

    notify(
      `Oferta de ${bidCC} CC registrada (Pontuação ponderada: ${totalWeightedScore} pts). Se não selecionado, 100% volta ao seu saldo.`
    );
    return { ok: true, message: 'Lance registrado.' };
  }

  function selectSampleAuctionWinners(opportunityId: string): ActionResult {
    const opp = state.sampleOpportunities.find((o) => o.id === opportunityId);
    if (!opp || opp.mode !== 'auction' || opp.status === 'encerrada') {
      return { ok: false, message: 'Leilão inválido ou já encerrado.' };
    }
    if (opp.bids.length === 0) {
      return { ok: false, message: 'Não há ofertas registradas neste leilão.' };
    }

    const sorted = [...opp.bids].sort((a, b) => b.totalWeightedScore - a.totalWeightedScore);
    const winnerIds = new Set(sorted.slice(0, opp.unitsRemaining).map((b) => b.id));

    setState((prev) => {
      const activeBid = opp.bids.find((b) => b.creatorId === prev.activeCreatorId);
      const activeWon = activeBid ? winnerIds.has(activeBid.id) : false;
      const refundToActive =
        activeBid && !activeWon && activeBid.status === 'ativa' ? activeBid.bidCC : 0;

      const updatedOpps = prev.sampleOpportunities.map((o) => {
        if (o.id !== opportunityId) return o;
        const selectedCount = Math.min(o.unitsRemaining, sorted.length);
        return {
          ...o,
          status: 'encerrada' as const,
          unitsRemaining: Math.max(0, o.unitsRemaining - selectedCount),
          bids: o.bids.map((b) => ({
            ...b,
            status: winnerIds.has(b.id) ? ('selecionada' as const) : ('devolvida' as const),
          })),
        };
      });

      const nextOrders =
        activeWon && activeBid
          ? [
              {
                id: makeId('ord'),
                opportunityId: opp.id,
                productName: opp.productName,
                mode: 'auction' as const,
                ccSpent: activeBid.bidCC,
                discountAppliedBrl: opp.referenceValueBrl,
                cashPaidBrl: 0,
                shippingBrl: opp.shippingBrl,
                status: 'aguardando_envio' as const,
                createdAt: nowIso(),
              },
              ...prev.sampleOrders,
            ]
          : prev.sampleOrders;

      let nextBalCC = prev.creditBalanceCC;
      let nextCreditTx = prev.creditTransactions;
      if (refundToActive > 0 && activeBid) {
        const res = appendCreditTxSafe(nextBalCC, nextCreditTx, {
          type: 'leilao_devolucao',
          amountCC: refundToActive,
          description: `Devolução integral do leilão (${opp.productName}) — oferta não selecionada`,
          originSource: `Estorno de Leilão de Amostras · ${opp.id}`,
          budgetSponsor: opp.sellerName,
          idempotencyKey: `refund-${opp.id}-${activeBid.id}`,
          status: 'devolvido',
        });
        nextBalCC = res.nextBalanceCC;
        nextCreditTx = res.nextTxs;
      }

      const auditEntry = pushAudit(
        prev,
        prev.mode === 'admin' ? 'Admin' : 'Seller',
        `Encerramento de Leilão de Amostra: ${opp.productName}`,
        `${winnerIds.size} criador(es) selecionado(s); 100% dos créditos devolvidos aos não selecionados.`
      );

      return {
        ...prev,
        creditBalanceCC: nextBalCC,
        creditTransactions: nextCreditTx,
        sampleOpportunities: updatedOpps,
        sampleOrders: nextOrders,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    notify('Vencedores selecionados pela fórmula 40/30/20/10 e créditos devolvidos aos não selecionados.');
    return { ok: true, message: 'Seleção concluída.' };
  }

  function redeemSample(opportunityId: string, ccToUse: number): ActionResult {
    const opp = state.sampleOpportunities.find((o) => o.id === opportunityId);
    if (!opp || opp.status !== 'aberta' || opp.unitsRemaining <= 0) {
      notify('Amostra sem estoque disponível.', 'error');
      return { ok: false, message: 'Sem estoque.' };
    }
    const alreadyRedeemedCount = state.sampleOrders.filter(
      (o) => o.opportunityId === opp.id
    ).length;
    if (alreadyRedeemedCount >= (opp.maxPerCreator ?? 1)) {
      const msg = `Limite máximo por criador atingido (${opp.maxPerCreator ?? 1} resgate(s) nesta oportunidade).`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
    if (activeCreatorScore < opp.minScoreRequired) {
      const msg = `Pontuação mínima exigida: ${opp.minScoreRequired} pts.`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
    if (ccToUse <= 0 || ccToUse > state.creditBalanceCC) {
      notify('Quantidade de Moedas de Criador inválida ou saldo insuficiente.', 'error');
      return { ok: false, message: 'Saldo insuficiente.' };
    }

    const maxCc = opp.costOrMinBidCC;
    const boundedCC = Math.min(maxCc, ccToUse);
    const isFull = boundedCC >= maxCc;
    const discountRatio = boundedCC / Math.max(1, maxCc);
    const discountAppliedBrl = Number((opp.referenceValueBrl * discountRatio).toFixed(2));
    const cashPaidBrl = isFull
      ? 0
      : Number(Math.max(0, opp.referenceValueBrl - discountAppliedBrl).toFixed(2));
    const orderId = makeId('ord');

    setState((prev) => {
      const res = appendCreditTxSafe(prev.creditBalanceCC, prev.creditTransactions, {
        type: 'resgate_amostra',
        amountCC: -boundedCC,
        description: `${
          isFull ? 'Resgate Integral (100% CC)' : 'Resgate com Desconto Flexível'
        } — ${opp.productName}`,
        originSource: `${
          isFull ? 'Resgate Integral de Amostra' : 'Desconto Flexível de Amostra'
        } · ${opp.id}`,
        budgetSponsor: opp.sellerName,
        idempotencyKey: `sample-${orderId}`,
        status: 'resgatado',
      });
      return {
        ...prev,
        creditBalanceCC: res.nextBalanceCC,
        sampleOpportunities: prev.sampleOpportunities.map((o) =>
          o.id === opportunityId ? { ...o, unitsRemaining: Math.max(0, o.unitsRemaining - 1) } : o
        ),
        sampleOrders: [
          {
            id: orderId,
            opportunityId: opp.id,
            productName: opp.productName,
            mode: isFull ? 'full_redemption' : 'flexible_slider',
            ccSpent: boundedCC,
            discountAppliedBrl: isFull ? opp.referenceValueBrl : discountAppliedBrl,
            cashPaidBrl,
            shippingBrl: opp.shippingBrl,
            status: 'aguardando_envio',
            createdAt: nowIso(),
          },
          ...prev.sampleOrders,
        ],
        creditTransactions: res.nextTxs,
      };
    });

    notify(
      isFull
        ? `Resgate integral confirmado com ${boundedCC} CC! Produto R$ 0,00 · Envio em até ${opp.shippingSlaDays} dias úteis.`
        : `Desconto de R$ ${discountAppliedBrl.toFixed(2)} aplicado (${boundedCC} CC). Restante produto: R$ ${cashPaidBrl.toFixed(2)}.`
    );
    return { ok: true, message: 'Resgate registrado.' };
  }

  function submitLiveBoost(input: {
    format: LiveBoostRequest['format'];
    plannedLives: 2 | 4 | 8 | 12;
    durationMinutes: number;
    scheduleText: string;
    estimatedAudience: number;
    pastLiveLinks: string;
    portfolioUrl: string;
  }): ActionResult {
    setState((prev) => ({
      ...prev,
      liveBoosts: [
        {
          id: makeId('lb'),
          creatorId: activeCreator.id,
          creatorName: activeCreator.name,
          format: input.format,
          plannedLives: input.plannedLives,
          durationMinutes: input.durationMinutes,
          scheduleText: input.scheduleText,
          estimatedAudience: input.estimatedAudience,
          pastLiveLinks: input.pastLiveLinks,
          portfolioUrl: input.portfolioUrl,
          sponsor: 'Seller + Plataforma',
          allocatedBudgetBrl: input.plannedLives * 45,
          status: 'pendente',
          createdAt: nowIso(),
        },
        ...prev.liveBoosts,
      ],
    }));

    notify('Solicitação de Impulso ao Vivo enviada para avaliação da Loja e da Administração.');
    return { ok: true, message: 'Impulso ao Vivo solicitado.' };
  }

  function submitLiveBroadcast(input: {
    campaignId: string;
    liveUrl: string;
    durationMinutes: number;
    peakViewers: number;
    estimatedGmvBrl: number;
    notes: string;
  }): ActionResult {
    const camp = state.liveCampaigns.find((c) => c.id === input.campaignId);
    if (!camp) return { ok: false, message: 'Campanha de LIVE não encontrada.' };

    setState((prev) => ({
      ...prev,
      liveBroadcasts: [
        {
          id: makeId('lbr'),
          creatorId: activeCreator.id,
          creatorName: activeCreator.name,
          campaignId: camp.id,
          campaignTitle: camp.title,
          liveUrl: input.liveUrl.trim(),
          durationMinutes: input.durationMinutes,
          peakViewers: input.peakViewers,
          estimatedGmvBrl: input.estimatedGmvBrl,
          notes: input.notes,
          status: 'pendente',
          ccAwarded: 0,
          dailyPointsAwarded: 0,
          createdAt: nowIso(),
        },
        ...prev.liveBroadcasts,
      ],
    }));

    notify('Transmissão registrada! Aguardando validação no Painel de LIVE (Admin).');
    return { ok: true, message: 'LIVE registrada.' };
  }

  function contestScoreEvent(eventId: string, reason: string): ActionResult {
    if (isProductionLive) {
      void contestRealScoreEvent(eventId, reason)
        .then(() => notify('Contestação enviada para análise do Admin.'))
        .catch(() => notify('Não foi possível enviar a contestação.', 'error'));
      return { ok: true, message: 'Contestação registrada.' };
    }

    setState((prev) => ({
      ...prev,
      scoreEvents: prev.scoreEvents.map((ev) =>
        ev.id === eventId
          ? { ...ev, contestationStatus: 'pendente', contestationReason: reason.trim() }
          : ev
      ),
    }));
    notify('Contestação de penalização enviada para análise do Admin.');
    return { ok: true, message: 'Contestação registrada.' };
  }

  function submitAppeal(input: {
    type: 'Clawback' | 'Strike';
    reason: string;
    argument: string;
  }): ActionResult {
    const deadline = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      clawbackAppeals: [
        {
          id: makeId('apl'),
          creatorId: activeCreator.id,
          creatorName: activeCreator.name,
          type: input.type,
          amountBrlOrPoints: input.type === 'Strike' ? '-12 pts Cumprimento' : 'R$ 25,00',
          reason: input.reason,
          creatorArgument: input.argument,
          slaDeadline: deadline,
          status: 'pendente',
          createdAt: nowIso(),
        },
        ...prev.clawbackAppeals,
      ],
    }));
    notify('Contestação formal registrada na fila do Admin.');
    return { ok: true, message: 'Contestação enviada.' };
  }

  // ---- SELLER ACTIONS ----

  function createVideoCampaign(input: {
    existingProductId?: string;
    name: string;
    category: string;
    storeId?: string;
    sellerName: string;
    priceBrl: number;
    affiliateLink: string;
    dailyLimit: number;
    targetValidVideos: number;
    minScoreRequired: number;
    imageUrl: string;
    creatorFilterRules?: CampaignCreatorFilterRules;
  }): ActionResult {
    const effectiveMinScore = input.creatorFilterRules
      ? Math.max(input.minScoreRequired, input.creatorFilterRules.minScore || 0)
      : input.minScoreRequired;

    if (input.existingProductId && isProductionLive && user) {
      void updateRealProduct(input.existingProductId, {
        active: true,
        minScoreRequired: effectiveMinScore,
        dailyLimit: input.dailyLimit,
        targetValidVideos: input.targetValidVideos,
        creatorFilterRules: input.creatorFilterRules ?? null,
      }).catch(() => notify('Não foi possível liberar o produto no banco. Tente de novo.', 'error'));
    }

    setState((prev) => {
      if (input.existingProductId) {
        const target = prev.products.find((p) => p.id === input.existingProductId);
        if (target) {
          const auditEntry = pushAudit(
            prev,
            'Seller',
            `Campanha publicada e produto liberado para criadores: ${target.name}`,
            `Meta ${input.targetValidVideos} vídeos · Pontuação mínima ${effectiveMinScore} pts.`
          );
          return {
            ...prev,
            products: prev.products.map((p) =>
              p.id === input.existingProductId
                ? {
                    ...p,
                    active: true,
                    awaitingCampaign: false,
                    dailyLimit: input.dailyLimit,
                    targetValidVideos: input.targetValidVideos,
                    minScoreRequired: effectiveMinScore,
                    creatorFilterRules: input.creatorFilterRules,
                  }
                : p
            ),
            auditLogs: [auditEntry, ...prev.auditLogs],
          };
        }
      }

      const newProduct: ProductItem = {
        id: makeId('prod'),
        storeId: input.storeId || prev.activeSellerStoreId,
        name: input.name.trim(),
        category: input.category,
        sellerName: input.sellerName.trim() || 'Aura Commerce Brasil',
        priceBrl: input.priceBrl,
        imageUrl: input.imageUrl,
        affiliateLink: input.affiliateLink.trim(),
        dailyLimit: input.dailyLimit,
        todayCount: 0,
        validVideosCount: 0,
        targetValidVideos: input.targetValidVideos,
        baseCommissionPct: 10,
        elevatedCommissionPct: 15,
        upgraded15Confirmed: false,
        minScoreRequired: effectiveMinScore,
        active: true,
        awaitingCampaign: false,
        creatorFilterRules: input.creatorFilterRules,
        angles: [
          {
            id: makeId('ang'),
            angleTitle: 'Demonstração Direta + Prova Visual',
            hook3s: `"Olha o motivo de todo mundo no TikTok Shop estar testando ${input.name}."`,
            script916:
              '[0-3s] Gancho visual com o produto em uso.\n[3-14s] 2 benefícios práticos.\n[14-20s] CTA para o carrinho oficial.',
            aiVideoPrompt: `Vídeo vertical 9:16 comercial autêntico demonstrando ${input.name}, iluminação natural, detalhes nítidos em close-up, estética moderna de alta conversão.`,
          },
        ],
      };
      const auditEntry = pushAudit(
        prev,
        'Seller',
        `Nova campanha criada: ${newProduct.name}`,
        `Meta ${newProduct.targetValidVideos} vídeos · Pontuação mínima ${newProduct.minScoreRequired} pts.`
      );
      return {
        ...prev,
        products: [newProduct, ...prev.products],
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(`Campanha "${input.name}" publicada no catálogo dos criadores!`);
    return { ok: true, message: 'Campanha criada.' };
  }

  function confirmProduct15Upgrade(productId: string): ActionResult {
    const confirmedCampaign = effectiveState.commissionCampaigns.find(
      (c) =>
        c.productId === productId &&
        c.externalStatusConfirmed === 'Colaboração ativa e comissão confirmada' &&
        Boolean(c.officialLink)
    );

    if (!confirmedCampaign) {
      const msg =
        'A comissão só pode ser confirmada após criar a campanha assistida, colar o link oficial do TikTok Shop e validar a confirmação externa.';
      notify(msg, 'info');
      return { ok: false, message: msg };
    }

    setState((prev) => {
      const prod = prev.products.find((p) => p.id === productId);
      if (!prod) return prev;
      const auditEntry = pushAudit(
        prev,
        'Seller',
        `Comissão ${confirmedCampaign.desiredCommissionPct}% confirmada via TikTok Shop: ${prod.name}`,
        `Vinculada à campanha ${confirmedCampaign.campaignName} (${confirmedCampaign.externalId || 'link oficial'}).`
      );
      return {
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId ? { ...p, upgraded15Confirmed: true } : p
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(
      `Comissão de ${confirmedCampaign.desiredCommissionPct}% sincronizada com confirmação oficial do Seller.`
    );
    return { ok: true, message: 'Comissão confirmada com evidência externa.' };
  }

  function updateProductMinScore(productId: string, minScoreRequired: number): ActionResult {
    setState((prev) => {
      const prod = prev.products.find((p) => p.id === productId);
      const auditEntry = pushAudit(
        prev,
        'Seller',
        `Score mínimo ajustado: ${prod?.name || productId}`,
        `Novo requisito mínimo: ${minScoreRequired} pts.`
      );
      return {
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId ? { ...p, minScoreRequired } : p
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(`Score mínimo da campanha atualizado para ${minScoreRequired} pts.`);
    return { ok: true, message: 'Score mínimo atualizado.' };
  }

  function createCouponOffer(input: Omit<CouponOffer, 'id'>): ActionResult {
    setState((prev) => {
      const actor = prev.mode === 'admin' ? 'Admin' : 'Seller';
      const auditEntry = pushAudit(
        prev,
        actor,
        `Novo Cupom de Creator lançado: ${input.title}`,
        `Valor R$ ${input.discountBrl} por ${input.costCC} CC (${input.quotaRemaining} cotas).`
      );
      return {
        ...prev,
        coupons: [{ ...input, id: makeId('cpn') }, ...prev.coupons],
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Novo cupom disponibilizado na Central de Recompensas!');
    return { ok: true, message: 'Cupom criado.' };
  }

  function createSampleOpportunity(
    input: Omit<SampleOpportunity, 'id' | 'status' | 'bids' | 'unitsRemaining'>
  ): ActionResult {
    setState((prev) => {
      const actor = prev.mode === 'admin' ? 'Admin' : 'Seller';
      const auditEntry = pushAudit(
        prev,
        actor,
        `Nova oportunidade de amostra: ${input.productName}`,
        `Modalidade ${input.mode === 'auction' ? 'Leilão' : 'Resgate Integral'} · ${input.unitsTotal} unidades.`
      );
      return {
        ...prev,
        sampleOpportunities: [
          {
            ...input,
            maxPerCreator: Math.max(1, input.maxPerCreator || 1),
            id: makeId('smp'),
            unitsRemaining: input.unitsTotal,
            status: 'aberta',
            bids: [],
          },
          ...prev.sampleOpportunities,
        ],
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Oportunidade de amostra publicada no Marketplace!');
    return { ok: true, message: 'Amostra publicada.' };
  }

  function createLiveCampaign(input: Omit<LiveCampaign, 'id' | 'active'>): ActionResult {
    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Seller',
        `Campanha LIVE patrocinada criada: ${input.title}`,
        `Patrocinador: ${input.sponsor} · Comissão ${input.commissionPct}% · Bônus ${input.completionBonusCC} CC.`
      );
      return {
        ...prev,
        liveCampaigns: [{ ...input, id: makeId('lcp'), active: true }, ...prev.liveCampaigns],
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Campanha patrocinada de LIVE publicada!');
    return { ok: true, message: 'Campanha LIVE criada.' };
  }

  function respondLiveBoost(
    boostId: string,
    decision: 'aprovada' | 'contraproposta' | 'recusada',
    sponsor: LiveBoostRequest['sponsor'],
    budgetBrl: number,
    counterNote?: string
  ): ActionResult {
    setState((prev) => {
      const target = prev.liveBoosts.find((b) => b.id === boostId);
      const actor = prev.mode === 'admin' ? 'Admin' : 'Seller';
      const auditEntry = pushAudit(
        prev,
        actor,
        `Impulso ao Vivo ${decision}: ${target?.creatorName || boostId}`,
        `Patrocínio ${sponsor} · Orçamento R$ ${budgetBrl.toFixed(2)}.`
      );
      return {
        ...prev,
        liveBoosts: prev.liveBoosts.map((b) =>
          b.id === boostId
            ? {
                ...b,
                status: decision,
                sponsor,
                allocatedBudgetBrl: budgetBrl,
                counterNote: counterNote?.trim() || b.counterNote,
              }
            : b
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(`Solicitação de Impulso ao Vivo marcada como ${decision}.`);
    return { ok: true, message: 'Impulso ao Vivo atualizado.' };
  }

  function submitSellerReview(input: {
    creatorId: string;
    sellerName: string;
    stars: 1 | 2 | 3 | 4 | 5;
    campaignTitle: string;
    comment: string;
  }): ActionResult {
    const deltaByStars: Record<number, number> = { 5: 4, 4: 2, 3: 0, 2: -3, 1: -6 };
    const delta = deltaByStars[input.stars] ?? 0;

    setState((prev) => {
      const target = prev.creators.find((c) => c.id === input.creatorId);
      if (!target) return prev;
      const auditEntry = pushAudit(
        prev,
        'Seller',
        `Avaliação Seller (${input.stars}★) para ${target.name}`,
        `Impacto de ${delta >= 0 ? `+${delta}` : delta} pts em Cumprimento / Desempenho Comercial.`
      );
      return {
        ...prev,
        creators: prev.creators.map((c) =>
          c.id === input.creatorId
            ? {
                ...c,
                scoreIndicators: {
                  ...c.scoreIndicators,
                  compliance: clampIndicator(c.scoreIndicators.compliance + delta),
                },
                sellerReviews: [
                  {
                    id: makeId('rev'),
                    creatorId: c.id,
                    sellerName: input.sellerName,
                    stars: input.stars,
                    comment: input.comment.trim(),
                    campaignTitle: input.campaignTitle.trim(),
                    createdAt: nowIso(),
                  },
                  ...c.sellerReviews,
                ],
              }
            : c
        ),
        scoreEvents:
          delta !== 0
            ? [
                {
                  id: makeId('sev'),
                  creatorId: target.id,
                  creatorName: target.name,
                  indicatorKey: 'compliance',
                  delta,
                  reason: `Avaliação Seller (${input.stars}★) — ${input.campaignTitle}: "${input.comment}"`,
                  source: 'seller_review',
                  createdAt: nowIso(),
                  contestationStatus: 'none',
                },
                ...prev.scoreEvents,
              ]
            : prev.scoreEvents,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    notify('Avaliação registrada e Pontuação do Criador recalculada em tempo real.');
    return { ok: true, message: 'Avaliação enviada.' };
  }

  // ---- ADMIN ACTIONS ----

  function triageCreator(
    creatorId: string,
    approve: boolean,
    tier: CreatorTier,
    rejectionReason?: string
  ): ActionResult {
    if (isProductionLive && isAdmin && user?.email) {
      const target = effectiveState.creators.find((c) => c.id === creatorId);
      if (!target) return { ok: false, message: 'Criador não encontrado.' };
      void adminTriageCreator({
        adminEmail: user.email,
        creatorId,
        creatorName: target.name,
        approve,
        tier,
        rejectionReason,
      })
        .then(() =>
          notify(
            approve
              ? `Criador ${target.name} aprovado no banco real!`
              : `Cadastro de ${target.name} recusado com motivo registrado.`
          )
        )
        .catch(() => notify('Erro ao atualizar triagem.', 'error'));
      return { ok: true, message: 'Triagem enviada.' };
    }

    setState((prev) => {
      const target = prev.creators.find((c) => c.id === creatorId);
      if (!target) return prev;
      const nextStatus = approve ? ('Aprovado' as const) : ('Recusado' as const);
      const updatedCreators = prev.creators.map((c) =>
        c.id === creatorId
          ? {
              ...c,
              tier,
              verificationStatus: nextStatus,
              rejectionReason: approve ? undefined : rejectionReason || 'Documentação incompleta.',
            }
          : c
      );
      const refEval = syncAndEvaluateReferrals(
        prev,
        updatedCreators,
        prev.creditBalanceCC,
        prev.creditTransactions
      );
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `${approve ? 'Aprovação' : 'Recusa'} cadastral: ${target.name}`,
        `Categoria ${tier}${rejectionReason ? ` · Motivo: ${rejectionReason}` : ''}.`
      );
      return {
        ...prev,
        creators: updatedCreators,
        referrals: refEval.nextReferrals,
        creditBalanceCC: refEval.nextBalanceCC,
        creditTransactions: refEval.nextCreditTxs,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(approve ? 'Creator aprovado na triagem e liberado!' : 'Cadastro recusado com motivo registrado.');
    return { ok: true, message: 'Triagem concluída.' };
  }

  async function reviewVideoDetailed(input: {
    videoId: string;
    decision: 'aprovar' | 'reprovar' | 'strike';
    qualityScore?: number;
    creditsAwarded?: number;
    dailyPointsAwarded?: number;
    feedback?: string;
  }): Promise<ActionResult> {
    if (isProductionLive && isAdmin && user?.email) {
      const video = effectiveState.videos.find((v) => v.id === input.videoId);
      if (!video) return { ok: false, message: 'Vídeo não encontrado.' };
      const creator = effectiveState.creators.find((c) => c.id === video.creatorId);
      if (!creator) return { ok: false, message: 'Criador do vídeo não encontrado.' };

      const tierInfo = getProgressiveVideoTier(
        creator.validVideosTotal,
        effectiveState.economyConfig
      );
      const isApproved = input.decision === 'aprovar';
      const qScore = input.qualityScore ?? (isApproved ? 86 : 45);
      const credits =
        input.creditsAwarded ??
        (isApproved
          ? tierInfo.baseCC +
            (qScore >= 90 ? effectiveState.economyConfig.ccPerExceptionalBonus : 0)
          : 0);
      const dailyPts =
        input.dailyPointsAwarded ??
        (isApproved
          ? effectiveState.dailyTop3Config.pointsVideoApproved +
            (qScore >= 90 ? effectiveState.dailyTop3Config.pointsExceptionalQuality : 0)
          : 0);

      try {
        await adminReviewVideo({
          adminEmail: user.email,
          video,
          creator,
          currentWallet: production.walletsByUid[creator.id] || null,
          decision:
            input.decision === 'aprovar'
              ? 'aprovado'
              : input.decision === 'strike'
              ? 'strike'
              : 'reprovado',
          qualityScore: qScore,
          creditsAwarded: credits,
          dailyPointsAwarded: dailyPts,
          feedback:
            input.feedback?.trim() ||
            (isApproved
              ? `Aprovado manualmente pelo Admin (${qScore}/100 · +${credits} CC).`
              : input.decision === 'strike'
              ? 'Strike aplicado na revisão manual por violação das diretrizes.'
              : 'Reprovado na revisão manual. Revise enquadramento, áudio ou vínculo com o produto.'),
        });
        notify(
          isApproved
            ? `Vídeo aprovado no banco real! +${credits} CC e +${dailyPts} pts creditados para ${creator.name}.`
            : input.decision === 'strike'
            ? `Strike registrado para ${creator.name}.`
            : `Vídeo reprovado e feedback enviado para ${creator.name}.`,
          isApproved ? 'success' : 'info'
        );
        return { ok: true, message: 'Revisão gravada com sucesso.' };
      } catch {
        notify('Erro ao gravar decisão da revisão.', 'error');
        return { ok: false, message: 'Erro ao gravar revisão.' };
      }
    }

    return reviewHumanVideo(input.videoId, input.decision);
  }

  function reviewHumanVideo(
    videoId: string,
    decision: 'aprovar' | 'reprovar' | 'strike'
  ): ActionResult {
    if (isProductionLive && isAdmin && user?.email) {
      void reviewVideoDetailed({ videoId, decision });
      return { ok: true, message: 'Revisão enviada.' };
    }

    setState((prev) => {
      const video = prev.videos.find((v) => v.id === videoId);
      if (!video) return prev;
      const isApproved = decision === 'aprovar';
      const isStrike = decision === 'strike';
      const ownerCreator = prev.creators.find((c) => c.id === video.creatorId);
      const tierInfo = getProgressiveVideoTier(
        ownerCreator?.validVideosTotal ?? 0,
        prev.economyConfig
      );
      const credits = isApproved ? tierInfo.baseCC : 0;
      const dailyPts = isApproved ? prev.dailyTop3Config.pointsVideoApproved : 0;
      const isActiveOwner = video.creatorId === prev.activeCreatorId;
      const product = prev.products.find((p) => p.id === video.productId);

      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Revisão humana de vídeo (${decision.toUpperCase()}): ${video.creatorName}`,
        `${video.productName} · QS ${video.qualityScore}.`
      );

      let nextBalCC = prev.creditBalanceCC;
      let nextCreditTxs = prev.creditTransactions;
      if (isApproved && isActiveOwner && credits > 0) {
        const res = appendCreditTxSafe(nextBalCC, nextCreditTxs, {
          type: 'video',
          amountCC: credits,
          description: `Vídeo aprovado na revisão humana (${tierInfo.tierLabel}) — ${video.productName}`,
          originSource: `Revisão Humana Aprovada · ${tierInfo.tierLabel}`,
          budgetSponsor: `Carteira de Campanhas · ${product?.sellerName || 'Mansory'}`,
          idempotencyKey: `vid-review-${video.id}`,
          status: 'creditado',
        });
        nextBalCC = res.nextBalanceCC;
        nextCreditTxs = res.nextTxs;
      }

      const updatedCreators = prev.creators.map((c) => {
        if (c.id !== video.creatorId) return c;
        if (isApproved) {
          return {
            ...c,
            validVideosTotal: c.validVideosTotal + 1,
            dailyVideosToday: (c.dailyVideosToday || 0) + 1,
            dailyPointsToday: c.dailyPointsToday + dailyPts,
            scoreIndicators: {
              ...c.scoreIndicators,
              videoQuality: clampIndicator(c.scoreIndicators.videoQuality + 2),
            },
          };
        }
        if (isStrike) {
          return {
            ...c,
            strikes: Math.min(3, c.strikes + 1),
            scoreIndicators: {
              ...c.scoreIndicators,
              compliance: clampIndicator(c.scoreIndicators.compliance - 12),
            },
          };
        }
        return c;
      });

      const refEval = syncAndEvaluateReferrals(prev, updatedCreators, nextBalCC, nextCreditTxs);
      nextBalCC = refEval.nextBalanceCC;
      nextCreditTxs = refEval.nextCreditTxs;

      return {
        ...prev,
        videos: prev.videos.map((v) =>
          v.id === videoId
            ? {
                ...v,
                status: isApproved
                  ? 'aprovado'
                  : isStrike
                  ? 'strike'
                  : 'reprovado',
                creditsAwarded: credits,
                dailyPointsAwarded: dailyPts,
                feedback: isApproved
                  ? `Aprovado na revisão humana (${tierInfo.tierLabel} · +${credits} CC).`
                  : isStrike
                  ? 'Strike aplicado por violação de originalidade/diretriz na revisão humana.'
                  : 'Reprovado na revisão humana.',
              }
            : v
        ),
        products: isApproved
          ? prev.products.map((p) =>
              p.id === video.productId
                ? { ...p, todayCount: p.todayCount + 1, validVideosCount: p.validVideosCount + 1 }
                : p
            )
          : prev.products,
        creators: updatedCreators,
        referrals: refEval.nextReferrals,
        scoreEvents:
          isApproved || isStrike
            ? [
                {
                  id: makeId('sev'),
                  creatorId: video.creatorId,
                  creatorName: video.creatorName,
                  indicatorKey: isApproved ? 'videoQuality' : 'compliance',
                  delta: isApproved ? 2 : -12,
                  reason: isApproved
                    ? `Vídeo aprovado na revisão humana (${video.productName}).`
                    : `Strike aplicado na revisão humana (${video.productName}).`,
                  source: isStrike ? 'strike' : 'video',
                  createdAt: nowIso(),
                  contestationStatus: 'none',
                },
                ...prev.scoreEvents,
              ]
            : prev.scoreEvents,
        creditBalanceCC: nextBalCC,
        creditTransactions: nextCreditTxs,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    notify(
      decision === 'aprovar'
        ? 'Vídeo aprovado e recompensado.'
        : decision === 'strike'
        ? 'Penalidade aplicada e Pontuação do Criador atualizada.'
        : 'Vídeo reprovado.'
    );
    return { ok: true, message: 'Revisão concluída.' };
  }

  function validateLiveBroadcast(broadcastId: string, approve: boolean): ActionResult {
    setState((prev) => {
      const lb = prev.liveBroadcasts.find((b) => b.id === broadcastId);
      if (!lb || lb.status !== 'pendente') return prev;
      const camp = prev.liveCampaigns.find((c) => c.id === lb.campaignId);
      const cc = approve ? prev.economyConfig.ccPerValidLive : 0;
      const dailyPts = approve ? prev.dailyTop3Config.pointsLiveValid : 0;
      const isActiveOwner = lb.creatorId === prev.activeCreatorId;
      const cashBonus = approve && camp ? camp.cashBonusBrl : 0;

      const ownerCreator = prev.creators.find((c) => c.id === lb.creatorId);
      const nextLiveCount = (ownerCreator?.liveCount || 0) + (approve ? 1 : 0);
      let milestoneBonusCC = 0;
      if (approve) {
        if (nextLiveCount === 2) milestoneBonusCC = prev.economyConfig.liveMilestoneBonus2CC;
        if (nextLiveCount === 4) milestoneBonusCC = prev.economyConfig.liveMilestoneBonus4CC;
        if (nextLiveCount === 8) milestoneBonusCC = prev.economyConfig.liveMilestoneBonus8CC;
      }

      const auditEntry = pushAudit(
        prev,
        'Admin',
        `${approve ? 'Validação' : 'Recusa'} de transmissão ao vivo: ${lb.creatorName}`,
        `${lb.campaignTitle} (${lb.durationMinutes} min · Vendas R$ ${lb.estimatedGmvBrl.toFixed(2)}).`
      );

      let nextBalCC = prev.creditBalanceCC;
      let nextCreditTxs = prev.creditTransactions;
      if (approve && isActiveOwner && cc + milestoneBonusCC > 0) {
        const res = appendCreditTxSafe(nextBalCC, nextCreditTxs, {
          type: 'live',
          amountCC: cc + milestoneBonusCC,
          description: `Transmissão ao vivo validada — ${lb.campaignTitle}${
            milestoneBonusCC > 0 ? ` (+${milestoneBonusCC} CC bônus marco)` : ''
          }`,
          originSource: `Recompensas ao Vivo · ${lb.campaignId}`,
          budgetSponsor: camp?.sponsor || 'Seller + Plataforma',
          idempotencyKey: `live-${lb.id}`,
          status: 'creditado',
        });
        nextBalCC = res.nextBalanceCC;
        nextCreditTxs = res.nextTxs;
      }

      return {
        ...prev,
        liveBroadcasts: prev.liveBroadcasts.map((b) =>
          b.id === broadcastId
            ? {
                ...b,
                status: approve ? 'validada' : 'recusada',
                ccAwarded: cc + milestoneBonusCC,
                dailyPointsAwarded: dailyPts,
              }
            : b
        ),
        creators: prev.creators.map((c) => {
          if (c.id !== lb.creatorId || !approve) return c;
          return {
            ...c,
            hasLiveHistory: true,
            liveCount: c.liveCount + 1,
            gmvTotalBrl: c.gmvTotalBrl + lb.estimatedGmvBrl,
            dailyPointsToday: c.dailyPointsToday + dailyPts,
            scoreIndicators: {
              ...c.scoreIndicators,
              liveQuality: clampIndicator(c.scoreIndicators.liveQuality + 6),
              commercial: clampIndicator(c.scoreIndicators.commercial + 2),
            },
          };
        }),
        scoreEvents: approve
          ? [
              {
                id: makeId('sev'),
                creatorId: lb.creatorId,
                creatorName: lb.creatorName,
                indicatorKey: 'liveQuality',
                delta: 6,
                reason: `LIVE validada (${lb.durationMinutes} min, ${lb.peakViewers} espectadores) em ${lb.campaignTitle}.`,
                source: 'live',
                createdAt: nowIso(),
                contestationStatus: 'none',
              },
              ...prev.scoreEvents,
            ]
          : prev.scoreEvents,
        creditBalanceCC: nextBalCC,
        walletReferralsLivesBrl:
          approve && isActiveOwner
            ? Number((prev.walletReferralsLivesBrl + cashBonus).toFixed(2))
            : prev.walletReferralsLivesBrl,
        creditTransactions: nextCreditTxs,
        cashTransactions:
          approve && isActiveOwner && cashBonus > 0
            ? [
                {
                  id: makeId('btx'),
                  origin: 'Indicações & Lives',
                  amountBrl: cashBonus,
                  description: `Bônus financeiro de LIVE validada — ${lb.campaignTitle}`,
                  status: 'creditado',
                  createdAt: nowIso(),
                },
                ...prev.cashTransactions,
              ]
            : prev.cashTransactions,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    notify(approve ? 'LIVE validada e recompensas creditadas!' : 'Transmissão recusada.');
    return { ok: true, message: 'LIVE processada.' };
  }

  function updateScoreWeights(weights: ScoreWeights): ActionResult {
    const sum =
      weights.videoQuality +
      weights.consistency +
      weights.commercial +
      weights.compliance +
      weights.liveQuality;
    if (sum !== 100) {
      const msg = `A soma dos 5 pesos deve ser exatamente 100% (atual: ${sum}%).`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Admin',
        'Pesos da Pontuação do Criador atualizados',
        `Vídeo ${weights.videoQuality}% · Consistência ${weights.consistency}% · Comercial ${weights.commercial}% · Cumprimento ${weights.compliance}% · Transmissões ${weights.liveQuality}%.`
      );
      return {
        ...prev,
        scoreWeights: weights,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Pesos da Pontuação do Criador atualizados em tempo real.');
    return { ok: true, message: 'Pesos salvos.' };
  }

  function updateScoreLevels(levels: ScoreLevelConfig[]): ActionResult {
    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Admin',
        'Faixas de níveis da Pontuação do Criador atualizadas',
        levels.map((l) => `${l.name} (${l.minScore}-${l.maxScore})`).join(' · ')
      );
      return {
        ...prev,
        scoreLevels: levels,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Faixas e benefícios de nível salvos.');
    return { ok: true, message: 'Faixas atualizadas.' };
  }

  function addAdminScoreEvent(input: {
    creatorId: string;
    indicatorKey: keyof ScoreIndicators;
    delta: number;
    reason: string;
  }): ActionResult {
    if (isProductionLive && isAdmin && user?.email) {
      const target = effectiveState.creators.find((c) => c.id === input.creatorId);
      if (!target) return { ok: false, message: 'Criador não encontrado.' };
      void adminAdjustCreatorScore({
        adminEmail: user.email,
        creator: target,
        indicatorKey: input.indicatorKey,
        delta: input.delta,
        reason: input.reason,
      })
        .then(() => notify('Evento de pontuação aplicado e auditado.'))
        .catch(() => notify('Erro ao ajustar pontuação.', 'error'));
      return { ok: true, message: 'Ajuste enviado.' };
    }

    setState((prev) => {
      const target = prev.creators.find((c) => c.id === input.creatorId);
      if (!target) return prev;
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Ajuste de Pontuação do Criador (${input.delta >= 0 ? `+${input.delta}` : input.delta}) — ${target.name}`,
        input.reason
      );
      return {
        ...prev,
        creators: prev.creators.map((c) =>
          c.id === input.creatorId
            ? {
                ...c,
                scoreIndicators: {
                  ...c.scoreIndicators,
                  [input.indicatorKey]: clampIndicator(
                    c.scoreIndicators[input.indicatorKey] + input.delta
                  ),
                },
              }
            : c
        ),
        scoreEvents: [
          {
            id: makeId('sev'),
            creatorId: target.id,
            creatorName: target.name,
            indicatorKey: input.indicatorKey,
            delta: input.delta,
            reason: input.reason,
            source: 'admin',
            createdAt: nowIso(),
            contestationStatus: 'none',
          },
          ...prev.scoreEvents,
        ],
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Evento de score aplicado e auditado.');
    return { ok: true, message: 'Score ajustado.' };
  }

  function resolveScoreContestation(eventId: string, deferir: boolean): ActionResult {
    if (isProductionLive && isAdmin && user?.email) {
      void adminResolveRealContestation(user.email, eventId, deferir)
        .then(() =>
          notify(deferir ? 'Contestação deferida!' : 'Penalização mantida.')
        )
        .catch(() => notify('Erro ao julgar contestação.', 'error'));
      return { ok: true, message: 'Contestação atualizada.' };
    }

    setState((prev) => {
      const ev = prev.scoreEvents.find((e) => e.id === eventId);
      if (!ev) return prev;
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Contestação de Score ${deferir ? 'deferida' : 'indeferida'}: ${ev.creatorName}`,
        ev.reason
      );
      return {
        ...prev,
        scoreEvents: prev.scoreEvents.map((e) =>
          e.id === eventId
            ? { ...e, contestationStatus: deferir ? 'deferida' : 'mantida' }
            : e
        ),
        creators: deferir
          ? prev.creators.map((c) =>
              c.id === ev.creatorId
                ? {
                    ...c,
                    scoreIndicators: {
                      ...c.scoreIndicators,
                      [ev.indicatorKey]: clampIndicator(
                        c.scoreIndicators[ev.indicatorKey] - ev.delta
                      ),
                    },
                  }
                : c
            )
          : prev.creators,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(deferir ? 'Contestação deferida e pontuação revertida!' : 'Penalização mantida.');
    return { ok: true, message: 'Contestação julgada.' };
  }

  function resolveClawbackAppeal(appealId: string, deferir: boolean): ActionResult {
    setState((prev) => {
      const apl = prev.clawbackAppeals.find((a) => a.id === appealId);
      if (!apl) return prev;
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Recurso de ${apl.type} ${deferir ? 'deferido' : 'indeferido'}: ${apl.creatorName}`,
        apl.reason
      );
      return {
        ...prev,
        clawbackAppeals: prev.clawbackAppeals.map((a) =>
          a.id === appealId ? { ...a, status: deferir ? 'deferido' : 'indeferido' } : a
        ),
        creators:
          deferir && apl.type === 'Strike'
            ? prev.creators.map((c) =>
                c.id === apl.creatorId
                  ? {
                      ...c,
                      strikes: Math.max(0, c.strikes - 1),
                      scoreIndicators: {
                        ...c.scoreIndicators,
                        compliance: clampIndicator(c.scoreIndicators.compliance + 12),
                      },
                    }
                  : c
              )
            : prev.creators,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(deferir ? 'Recurso deferido com sucesso!' : 'Recurso indeferido.');
    return { ok: true, message: 'Recurso julgado.' };
  }

  function resolveIpCluster(clusterId: string, status: 'bloqueado' | 'descartado'): ActionResult {
    setState((prev) => {
      const cluster = prev.ipClusters.find((c) => c.id === clusterId);
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Cluster IP ${status === 'bloqueado' ? 'bloqueado' : 'descartado'}: ${cluster?.ipRange || clusterId}`,
        cluster?.riskReason || ''
      );
      return {
        ...prev,
        ipClusters: prev.ipClusters.map((c) => (c.id === clusterId ? { ...c, status } : c)),
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(status === 'bloqueado' ? 'Cluster IP bloqueado!' : 'Alerta descartado.');
    return { ok: true, message: 'Cluster atualizado.' };
  }

  function updateDailyTop3Config(config: DailyTop3Config): ActionResult {
    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Admin',
        'Configuração do Pódio Diário atualizada',
        `Prêmios: 1º R$ ${config.firstPlaceBrl} · 2º R$ ${config.secondPlaceBrl} · 3º R$ ${config.thirdPlaceBrl}.`
      );
      return {
        ...prev,
        dailyTop3Config: config,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Regras e prêmios do Pódio Diário atualizados.');
    return { ok: true, message: 'Pódio Diário atualizado.' };
  }

  function closeDailyTop3(): ActionResult {
    setState((prev) => {
      const eligible = [...prev.creators]
        .filter(
          (c) =>
            c.verificationStatus === 'Aprovado' &&
            !prev.payoutHoldCreatorIds.includes(c.id) &&
            ((c.dailyVideosToday || 0) > 0 || c.dailyPointsToday > 0)
        )
        .sort(
          (a, b) =>
            (b.dailyVideosToday || 0) - (a.dailyVideosToday || 0) ||
            b.dailyPointsToday - a.dailyPointsToday ||
            b.validVideosTotal - a.validVideosTotal
        )
        .slice(0, 3);

      const prizes = [
        prev.dailyTop3Config.firstPlaceBrl,
        prev.dailyTop3Config.secondPlaceBrl,
        prev.dailyTop3Config.thirdPlaceBrl,
      ];

      const winners = eligible.map((c, idx) => ({
        position: (idx + 1) as 1 | 2 | 3,
        creatorId: c.id,
        creatorName: c.name,
        dailyVideos: c.dailyVideosToday || 0,
        dailyPoints: c.dailyPointsToday,
        prizeBrl: prizes[idx] || 0,
      }));

      const activeWin = winners.find((w) => w.creatorId === prev.activeCreatorId);
      const totalPaidBrl = winners.reduce((acc, w) => acc + w.prizeBrl, 0);
      const todayLabel = new Date().toISOString().slice(0, 10);

      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Fechamento do Pódio Diário (${todayLabel})`,
        winners
          .map((w) => `${w.position}º ${w.creatorName} (${w.dailyVideos} víd. · R$ ${w.prizeBrl})`)
          .join(' · ')
      );

      return {
        ...prev,
        dailyClosures: [
          {
            id: makeId('dcl'),
            dateLabel: todayLabel,
            closedAt: nowIso(),
            winners,
            totalPaidBrl,
          },
          ...prev.dailyClosures,
        ],
        creators: prev.creators.map((c) => ({
          ...c,
          dailyVideosToday: 0,
          dailyPointsToday: 0,
        })),
        walletVideosBrl: activeWin
          ? Number((prev.walletVideosBrl + activeWin.prizeBrl).toFixed(2))
          : prev.walletVideosBrl,
        cashTransactions: activeWin
          ? [
              {
                id: makeId('btx'),
                origin: 'Daily Top 3',
                amountBrl: activeWin.prizeBrl,
                description: `Premiação automática ${activeWin.position}º lugar no Pódio Diário (${todayLabel} · ${activeWin.dailyVideos} vídeos válidos · ${activeWin.dailyPoints} pts)`,
                status: 'creditado',
                createdAt: nowIso(),
              },
              ...prev.cashTransactions,
            ]
          : prev.cashTransactions,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Fechamento diário do Pódio Diário executado e prêmios creditados automaticamente!');
    return { ok: true, message: 'Fechamento concluído.' };
  }

  function updateEconomyConfig(config: EconomyConfig): ActionResult {
    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Admin',
        'Parâmetros da economia de Moedas de Criador atualizados',
        `Faixas vídeo: ${config.ccTier1Video}/${config.ccTier2Video}/${config.ccTier3Video} CC · Transmissão ao vivo: ${config.ccPerValidLive} CC · Conversão dinheiro: ${
          config.allowOptionalCashConversion ? 'Ativada' : 'Desativada'
        }.`
      );
      return {
        ...prev,
        economyConfig: config,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Parâmetros econômicos de Moedas de Criador salvos.');
    return { ok: true, message: 'Economia atualizada.' };
  }

  function updateModalityBudgets(budgets: ModalityBudgets): ActionResult {
    setState((prev) => {
      const total =
        budgets.couponsBrl +
        budgets.sampleAuctionBrl +
        budgets.sampleRedemptionBrl +
        budgets.dailyTop3Brl +
        budgets.challengesBrl +
        budgets.livesBrl;
      const auditEntry = pushAudit(
        prev,
        'Admin',
        'Orçamentos por modalidade atualizados',
        `Teto total mensal configurado: R$ ${total.toFixed(2)}.`
      );
      return {
        ...prev,
        modalityBudgets: budgets,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Orçamentos por modalidade salvos com sucesso.');
    return { ok: true, message: 'Orçamentos salvos.' };
  }

  function deleteCoupon(couponId: string): ActionResult {
    setState((prev) => {
      const target = prev.coupons.find((c) => c.id === couponId);
      if (!target) return prev;
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Cupom removido: ${target.title}`,
        `${target.sellerName} · ${target.costCC} CC.`
      );
      return {
        ...prev,
        coupons: prev.coupons.filter((c) => c.id !== couponId),
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Cupom removido da Central de Recompensas.', 'info');
    return { ok: true, message: 'Cupom removido.' };
  }

  function updateSampleStock(opportunityId: string, unitsRemaining: number): ActionResult {
    const safeUnits = Math.max(0, Math.round(unitsRemaining));
    setState((prev) => {
      const target = prev.sampleOpportunities.find((o) => o.id === opportunityId);
      if (!target) return prev;
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Estoque de amostra ajustado: ${target.productName}`,
        `Unidades disponíveis alteradas de ${target.unitsRemaining} para ${safeUnits}.`
      );
      return {
        ...prev,
        sampleOpportunities: prev.sampleOpportunities.map((o) =>
          o.id === opportunityId
            ? {
                ...o,
                unitsRemaining: safeUnits,
                unitsTotal: Math.max(o.unitsTotal, safeUnits),
                status: safeUnits > 0 ? o.status : 'encerrada',
              }
            : o
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(`Estoque atualizado para ${safeUnits} unidade(s).`);
    return { ok: true, message: 'Estoque atualizado.' };
  }

  function createCreatorChallenge(
    input: Omit<CreatorChallenge, 'id' | 'currentProgress' | 'status'>
  ): ActionResult {
    setState((prev) => {
      const newChallenge: CreatorChallenge = {
        ...input,
        id: makeId('chg'),
        currentProgress: 0,
        status: 'em_andamento',
      };
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Novo Creator Challenge publicado: ${input.title}`,
        `Meta: ${input.targetProgress} ${input.metricLabel} · Recompensa: ${
          input.rewardType === 'CC' ? `${input.rewardAmount} CC` : `R$ ${input.rewardAmount}`
        } · Patrocínio: ${input.sponsor}.`
      );
      return {
        ...prev,
        challenges: [newChallenge, ...prev.challenges],
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(`Desafio "${input.title}" publicado para todos os creators!`);
    return { ok: true, message: 'Desafio publicado.' };
  }

  function advanceReferralProgress(referralId: string, addVideos: number): ActionResult {
    const refItem = state.referrals.find((r) => r.id === referralId);
    if (!refItem) return { ok: false, message: 'Indicação não encontrada.' };
    const targetCreator = state.creators.find(
      (c) =>
        (refItem.referredCreatorId && c.id === refItem.referredCreatorId) ||
        c.tiktokHandle.toLowerCase() === refItem.referredHandle.toLowerCase()
    );
    if (!targetCreator) return { ok: false, message: 'Creator indicado não localizado.' };
    if (targetCreator.verificationStatus !== 'Aprovado') {
      const msg = `${targetCreator.name} precisa ser aprovado(a) na triagem antes de contabilizar vídeos elegíveis.`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    let unlockedNow = false;
    setState((prev) => {
      const updatedCreators = prev.creators.map((c) =>
        c.id === targetCreator.id
          ? { ...c, validVideosTotal: c.validVideosTotal + Math.max(1, addVideos) }
          : c
      );
      const refEval = syncAndEvaluateReferrals(
        prev,
        updatedCreators,
        prev.creditBalanceCC,
        prev.creditTransactions
      );
      unlockedNow = refEval.releasedNames.length > 0;
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Validação de vídeos do indicado: ${targetCreator.name}`,
        `+${addVideos} vídeo(s) válido(s) contabilizado(s)${
          unlockedNow ? ' · Elegibilidade atingida (+30 CC para ambos)!' : '.'
        }`
      );
      return {
        ...prev,
        creators: updatedCreators,
        referrals: refEval.nextReferrals,
        creditBalanceCC: refEval.nextBalanceCC,
        creditTransactions: refEval.nextCreditTxs,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    notify(
      unlockedNow
        ? `Elegibilidade concluída! +${refItem.rewardCC} CC liberados para indicador e indicado.`
        : `+${addVideos} vídeo(s) válido(s) validado(s) para ${targetCreator.name}.`
    );
    return { ok: true, message: 'Progresso atualizado.' };
  }

  function togglePayoutHold(creatorId: string): ActionResult {
    setState((prev) => {
      const held = prev.payoutHoldCreatorIds.includes(creatorId);
      const target = prev.creators.find((c) => c.id === creatorId);
      const next = held
        ? prev.payoutHoldCreatorIds.filter((id) => id !== creatorId)
        : [...prev.payoutHoldCreatorIds, creatorId];
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `${held ? 'Liberação' : 'Bloqueio preventivo'} Pódio Diário: ${target?.name || creatorId}`,
        held
          ? 'Conta liberada para elegibilidade automática no Pódio Diário.'
          : 'Elegibilidade ao Pódio Diário retida temporariamente para auditoria.'
      );
      return {
        ...prev,
        payoutHoldCreatorIds: next,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Elegibilidade ao Pódio Diário atualizada.');
    return { ok: true, message: 'Status atualizado.' };
  }

  function undoAuditAction(logId: string): ActionResult {
    const entry = state.auditLogs.find((a) => a.id === logId);
    if (!entry?.undoPayload?.snapshot) {
      notify('Esta ação não possui snapshot de reversão disponível.', 'error');
      return { ok: false, message: 'Sem snapshot de undo.' };
    }
    try {
      const restored = JSON.parse(entry.undoPayload.snapshot) as AppState;
      const undoRecord = {
        id: makeId('aud'),
        actor: 'Admin' as const,
        action: `Desfeito: ${entry.action}`,
        details: 'Estado restaurado via Gaveta de Auditoria.',
        createdAt: nowIso(),
      };
      setState({
        ...restored,
        mode: state.mode,
        auditLogs: [undoRecord, ...restored.auditLogs.filter((l) => l.id !== logId)],
      });
      notify(`Ação "${entry.action}" desfeita com sucesso!`);
      return { ok: true, message: 'Ação desfeita.' };
    } catch {
      return { ok: false, message: 'Falha ao restaurar snapshot.' };
    }
  }

  // ---- MANSARY AGENCY & SELLER SAAS ACTIONS ----

  function setActiveSellerStoreId(storeId: string) {
    setState((prev) => ({ ...prev, activeSellerStoreId: storeId }));
  }

  function changeSellerPlan(storeId: string, planId: SellerPlanId): ActionResult {
    const plan = state.sellerPlans.find((p) => p.id === planId);
    const store = state.stores.find((s) => s.id === storeId);
    if (!plan || !store) return { ok: false, message: 'Plano ou loja não encontrados.' };
    if (store.planId === planId) {
      notify(`A loja já está no plano ${plan.name}.`, 'info');
      return { ok: false, message: 'Mesmo plano.' };
    }

    // Business rule: plans (and the Mansory fee) are defined only by the administration.
    if (isProductionLive && !isAdmin) {
      const msg =
        'O plano da loja é definido pela administração Mansory. Fale com a equipe para solicitar a mudança.';
      notify(msg, 'info');
      return { ok: false, message: msg };
    }

    if (isProductionLive && isAdmin && user?.email) {
      void adminSetStorePlan({
        adminEmail: user.email,
        storeId,
        storeName: store.name,
        planId,
        planName: plan.name,
      })
        .then(() => notify(`Plano de ${store.name} definido como ${plan.name}.`))
        .catch(() => notify('Erro ao salvar o plano da loja.', 'error'));
      // No revenue is booked here: changing a plan is not a confirmed payment.
      return { ok: true, message: 'Plano atualizado.' };
    }

    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        prev.mode === 'admin' ? 'Admin' : 'Seller',
        `Alteração de Plano Seller: ${store.name} → ${plan.name}`,
        `Tarifa de recarga atualizada para ${plan.rechargeFeePct}%.`
      );
      const monthlyPrice =
        plan.monthlyPriceBrl === null ? prev.mrrCohort.enterpriseMonthlyBrl : plan.monthlyPriceBrl;
      const nextLedger =
        monthlyPrice > 0
          ? [
              {
                id: makeId('arl'),
                source: 'Assinatura Seller' as const,
                amountBrl: monthlyPrice,
                description: `Upgrade/ativação ${plan.name} para ${store.name}`,
                createdAt: nowIso(),
              },
              ...prev.agencyRevenueLedger,
            ]
          : prev.agencyRevenueLedger;

      return {
        ...prev,
        stores: prev.stores.map((s) => (s.id === storeId ? { ...s, planId } : s)),
        agencyRevenueLedger: nextLedger,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    notify(
      `Plano alterado para ${plan.name}! Tarifa de recarga da Carteira de Campanhas: ${plan.rechargeFeePct}%.`
    );
    return { ok: true, message: 'Plano atualizado.' };
  }

  function rechargeCampaignWallet(grossAmountBrl: number, purpose: string): ActionResult {
    if (!Number.isFinite(grossAmountBrl) || grossAmountBrl < 50) {
      const msg = 'O valor mínimo de recarga na Carteira de Campanhas é R$ 50,00.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    const feePct = activeSellerPlan.rechargeFeePct;
    const feeBrl = Number(((grossAmountBrl * feePct) / 100).toFixed(2));
    const netRewardsBrl = Number((grossAmountBrl - feeBrl).toFixed(2));

    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Seller',
        `Recarga na Carteira de Campanhas (${activeSellerStore.name})`,
        `Bruto R$ ${grossAmountBrl.toFixed(2)} · Tarifa ${feePct}% (R$ ${feeBrl.toFixed(
          2
        )}) · Saldo segregado para criadores +R$ ${netRewardsBrl.toFixed(2)}.`
      );
      return {
        ...prev,
        stores: prev.stores.map((s) =>
          s.id === activeSellerStore.id
            ? {
                ...s,
                walletBalanceBrl: Number(((s.walletBalanceBrl ?? 0) + netRewardsBrl).toFixed(2)),
              }
            : s
        ),
        campaignWalletBalanceBrl: Number((prev.campaignWalletBalanceBrl + netRewardsBrl).toFixed(2)),
        campaignWalletTransactions: [
          {
            id: makeId('cwt'),
            storeId: activeSellerStore.id,
            storeName: activeSellerStore.name,
            type: 'recarga',
            grossAmountBrl,
            feeBrl,
            netRewardsAmountBrl: netRewardsBrl,
            purpose: purpose.trim() || `Recarga (${activeSellerPlan.name} · tarifa ${feePct}%)`,
            createdAt: nowIso(),
          },
          ...prev.campaignWalletTransactions,
        ],
        agencyRevenueLedger:
          feeBrl > 0
            ? [
                {
                  id: makeId('arl'),
                  source: 'Tarifa de Recarga',
                  amountBrl: feeBrl,
                  description: `Tarifa ${feePct}% (${activeSellerPlan.name}) sobre recarga de R$ ${grossAmountBrl.toFixed(
                    2
                  )} — ${activeSellerStore.name}`,
                  createdAt: nowIso(),
                },
                ...prev.agencyRevenueLedger,
              ]
            : prev.agencyRevenueLedger,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    notify(
      `Recarga confirmada! +R$ ${netRewardsBrl.toFixed(2)} segregados para recompensas (tarifa Mansory: R$ ${feeBrl.toFixed(2)}).`
    );
    return { ok: true, message: 'Recarga concluída.' };
  }

  function allocateCampaignWalletFunds(
    amountBrl: number,
    purpose: string,
    isSponsoredHighlight = false
  ): ActionResult {
    if (!Number.isFinite(amountBrl) || amountBrl <= 0) {
      return { ok: false, message: 'Informe um valor válido.' };
    }
    const storeBal = activeSellerStore.walletBalanceBrl ?? state.campaignWalletBalanceBrl;
    if (amountBrl > storeBal) {
      const msg = `Saldo insuficiente na carteira de ${activeSellerStore.name} para esta alocação.`;
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Seller',
        `${isSponsoredHighlight ? 'Compra de Destaque Patrocinado' : 'Alocação de Campanha'} (${activeSellerStore.name})`,
        `R$ ${amountBrl.toFixed(2)} · ${purpose}`
      );
      return {
        ...prev,
        campaignWalletBalanceBrl: Number((prev.campaignWalletBalanceBrl - amountBrl).toFixed(2)),
        campaignWalletReservedBrl: isSponsoredHighlight
          ? prev.campaignWalletReservedBrl
          : Number((prev.campaignWalletReservedBrl + amountBrl).toFixed(2)),
        stores: prev.stores.map((s) => {
          if (s.id !== activeSellerStore.id) return s;
          const nextBal = Number(Math.max(0, (s.walletBalanceBrl ?? state.campaignWalletBalanceBrl) - amountBrl).toFixed(2));
          const nextRes = isSponsoredHighlight
            ? (s.walletReservedBrl ?? 0)
            : Number(((s.walletReservedBrl ?? 0) + amountBrl).toFixed(2));
          return {
            ...s,
            walletBalanceBrl: nextBal,
            walletReservedBrl: nextRes,
            ...(isSponsoredHighlight
              ? {
                  isSponsoredHighlight: true,
                  sponsoredPositionLabel: 'Destaque Patrocinado · Publicidade',
                }
              : {}),
          };
        }),
        campaignWalletTransactions: [
          {
            id: makeId('cwt'),
            storeId: activeSellerStore.id,
            storeName: activeSellerStore.name,
            type: isSponsoredHighlight ? 'destaque_patrocinado' : 'alocacao_campanha',
            grossAmountBrl: -amountBrl,
            feeBrl: 0,
            netRewardsAmountBrl: -amountBrl,
            purpose,
            createdAt: nowIso(),
          },
          ...prev.campaignWalletTransactions,
        ],
        agencyRevenueLedger: isSponsoredHighlight
          ? [
              {
                id: makeId('arl'),
                source: 'Destaque Patrocinado',
                amountBrl,
                description: `${activeSellerStore.name} · ${purpose}`,
                createdAt: nowIso(),
              },
              ...prev.agencyRevenueLedger,
            ]
          : prev.agencyRevenueLedger,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    notify(
      isSponsoredHighlight
        ? `Destaque Patrocinado ativado para ${activeSellerStore.name} no Ranking de Lojas!`
        : `R$ ${amountBrl.toFixed(2)} reservados no fundo segregado para "${purpose}".`
    );
    return { ok: true, message: 'Alocação registrada.' };
  }

  function inviteMatchedCreator(input: {
    creatorId: string;
    productId: string;
    matchScorePct: number;
  }): ActionResult {
    const creator = state.creators.find((c) => c.id === input.creatorId);
    const product = state.products.find((p) => p.id === input.productId);
    if (!creator || !product) return { ok: false, message: 'Criador ou produto não encontrado.' };

    const alreadyInvited = state.creatorInvites.some(
      (i) => i.creatorId === input.creatorId && i.productId === input.productId
    );
    if (alreadyInvited) {
      notify(`${creator.name} já recebeu convite para este produto.`, 'info');
      return { ok: false, message: 'Já convidado.' };
    }

    setState((prev) => ({
      ...prev,
      creatorInvites: [
        {
          id: makeId('inv'),
          creatorId: creator.id,
          creatorName: creator.name,
          productId: product.id,
          productName: product.name,
          matchScorePct: input.matchScorePct,
          status: 'enviado',
          createdAt: nowIso(),
        },
        ...prev.creatorInvites,
      ],
    }));

    notify(`Convite de Combinação de Criadores (${input.matchScorePct}% de afinidade) enviado para ${creator.name}!`);
    return { ok: true, message: 'Convite enviado.' };
  }

  function updateStoreAgencySplit(
    storeId: string,
    creatorNetPct: number,
    agencyFeePct: number,
    isSponsoredHighlight: boolean
  ): ActionResult {
    if (isProductionLive && isAdmin && user?.email) {
      const st = effectiveState.stores.find((s) => s.id === storeId);
      void adminUpdateStoreCommercial({
        adminEmail: user.email,
        storeId,
        storeName: st?.name || storeId,
        creatorNetCommissionPct: creatorNetPct,
        agencyFeePct,
        isSponsoredHighlight,
      })
        .then(() => notify('Comissão e destaque da loja salvos.'))
        .catch(() => notify('Erro ao atualizar configuração comercial da loja.', 'error'));
      return { ok: true, message: 'Loja atualizada.' };
    }

    setState((prev) => {
      const st = prev.stores.find((s) => s.id === storeId);
      const auditEntry = pushAudit(
        prev,
        prev.mode === 'admin' ? 'Admin' : 'Seller',
        `Configuração de Loja e Divisão: ${st?.name || storeId}`,
        `Criador ${creatorNetPct}% + Mansory ${agencyFeePct}% · Destaque Patrocinado: ${
          isSponsoredHighlight ? 'Sim' : 'Não'
        }.`
      );
      return {
        ...prev,
        stores: prev.stores.map((s) =>
          s.id === storeId
            ? {
                ...s,
                creatorNetCommissionPct: creatorNetPct,
                agencyFeePct,
                avgCommissionPct: creatorNetPct + agencyFeePct,
                isSponsoredHighlight,
                sponsoredPositionLabel: isSponsoredHighlight
                  ? 'Destaque Patrocinado · Publicidade'
                  : undefined,
              }
            : s
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Divisão de comissão e destaque da loja atualizados.');
    return { ok: true, message: 'Loja atualizada.' };
  }

  function updateMrrCohort(cohort: MrrCohortCounts): ActionResult {
    setState((prev) => {
      const mrr =
        cohort.standardStores * 297 +
        cohort.proStores * 797 +
        cohort.enterpriseStores * cohort.enterpriseMonthlyBrl;
      const auditEntry = pushAudit(
        prev,
        'Admin',
        'Projeção de Receita Mensal de Assinaturas Mansory atualizada',
        `${cohort.starterStores} Inicial · ${cohort.standardStores} Padrão · ${cohort.proStores} Profissional · ${cohort.enterpriseStores} Empresarial = R$ ${mrr.toFixed(
          2
        )}/mês.`
      );
      return {
        ...prev,
        mrrCohort: cohort,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify('Projeção de receita mensal de assinaturas atualizada.');
    return { ok: true, message: 'Receita mensal atualizada.' };
  }

  function recordGrowthServiceFee(amountBrl: number, description: string): ActionResult {
    if (!Number.isFinite(amountBrl) || amountBrl <= 0) {
      return { ok: false, message: 'Informe um valor positivo.' };
    }
    // Honesty: in production this ledger is not persisted (no table for it yet).
    // Do not show a "registered" confirmation for revenue that is not saved anywhere.
    if (isProductionLive) {
      const msg =
        'O registro de receita ainda não é salvo no banco. Use o Modo Teste para simular ou registre fora da plataforma.';
      notify(msg, 'info');
      return { ok: false, message: msg };
    }
    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Admin',
        'Serviço de Crescimento / Gestão faturado',
        `+R$ ${amountBrl.toFixed(2)} · ${description}`
      );
      return {
        ...prev,
        agencyRevenueLedger: [
          {
            id: makeId('arl'),
            source: 'Gestão & Crescimento',
            amountBrl,
            description,
            createdAt: nowIso(),
          },
          ...prev.agencyRevenueLedger,
        ],
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(`Receita de serviço de crescimento (+R$ ${amountBrl.toFixed(2)}) registrada.`);
    return { ok: true, message: 'Receita registrada.' };
  }

  async function registerRealTikTokStore(input: RealTikTokStoreInput): Promise<ActionResult> {
    if (isProductionLive && user) {
      try {
        const result = await registerRealStore({
          ownerUid: user.uid,
          name: input.name,
          tiktokShopUrl: input.tiktokShopUrl,
          tiktokHandle: input.tiktokHandle,
          category: input.category,
          planId: input.planId || 'starter',
          description: input.description,
          bannerImageUrl: input.bannerImageUrl,
          avgCommissionPct: input.avgCommissionPct,
          agencyFeePct: input.agencyFeePct,
          sampleStockTotal: input.sampleStockTotal,
          minScoreRequired: input.minScoreRequired,
          acceptsAiVideos: input.acceptsAiVideos,
          acceptsLives: input.acceptsLives,
          cnpj: input.cnpj || '',
          contactName: input.contactName || user.displayName || '',
          contactEmail: input.contactEmail || user.email || '',
          contactWhatsapp: input.contactWhatsapp || '',
          isAdminDirectApprove: isAdmin,
          adminEmail: user.email || undefined,
        });

        setState((prev) => ({ ...prev, activeSellerStoreId: result.storeId }));
        notify(
          result.verificationStatus === 'Aprovada'
            ? `Loja "${input.name}" cadastrada e aprovada!`
            : `Loja "${input.name}" enviada para triagem de CNPJ e aprovação do Admin!`
        );
        return {
          ok: true,
          message:
            result.verificationStatus === 'Aprovada'
              ? 'Loja cadastrada e aprovada.'
              : 'Cadastro enviado para triagem do Admin.',
          data: { id: result.storeId, verificationStatus: result.verificationStatus },
        };
      } catch (err) {
        const msg =
          err instanceof Error && !err.message.startsWith('{')
            ? err.message
            : 'Não foi possível salvar o cadastro da loja. Verifique CNPJ, contato e link oficial.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    try {
      const resp = await authedFetch('/api/tiktok-shop/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        store?: StoreProfile;
        error?: string;
      };
      if (!resp.ok || !data.store) {
        const msg = data.error || 'Não foi possível salvar o cadastro real da loja.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }

      const savedStore = data.store;
      setState((prev) => {
        const auditEntry = pushAudit(
          prev,
          'Seller',
          `Cadastro real de loja TikTok Shop: ${savedStore.name}`,
          `Link oficial: ${savedStore.tiktokShopUrl || '—'} · Comissão ${savedStore.creatorNetCommissionPct}% creator.`
        );
        return {
          ...prev,
          activeSellerStoreId: savedStore.id,
          stores: [savedStore, ...prev.stores.filter((s) => s.id !== savedStore.id)],
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      });

      notify(`Loja real "${savedStore.name}" cadastrada e sincronizada com o catálogo!`);
      return { ok: true, message: 'Loja real cadastrada com sucesso.', data: savedStore };
    } catch {
      const msg = 'Erro de conexão ao salvar a loja no servidor.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
  }

  async function updateRealTikTokStore(
    storeId: string,
    input: Partial<RealTikTokStoreInput>,
    resubmitRejected = false
  ): Promise<ActionResult> {
    if (isProductionLive && user) {
      try {
        await updateRealStore({
          storeId,
          ownerUid: user.uid,
          patch: input,
          resubmitRejected,
          actorIsAdmin: isAdmin,
        });
        notify(
          resubmitRejected
            ? 'Dados corrigidos e reenviados para nova triagem do Admin!'
            : 'Dados da loja atualizados.'
        );
        return { ok: true, message: 'Loja atualizada.' };
      } catch {
        const msg = 'Não foi possível atualizar os dados da loja.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    try {
      const resp = await authedFetch(`/api/tiktok-shop/stores/${encodeURIComponent(storeId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        store?: StoreProfile;
        error?: string;
      };
      if (!resp.ok || !data.store) {
        const msg = data.error || 'Não foi possível atualizar a loja.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
      const updated = data.store;
      setState((prev) => ({
        ...prev,
        stores: prev.stores.map((s) => (s.id === storeId ? updated : s)),
        products: prev.products.map((p) =>
          p.storeId === storeId ? { ...p, sellerName: updated.name } : p
        ),
      }));
      notify(`Loja "${updated.name}" atualizada no banco de dados.`);
      return { ok: true, message: 'Loja atualizada.', data: updated };
    } catch {
      const msg = 'Erro de conexão ao atualizar a loja.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
  }

  async function triageStore(
    storeId: string,
    decision: 'Aprovada' | 'Recusada' | 'Suspensa',
    rejectionReason?: string
  ): Promise<ActionResult> {
    const targetStore = effectiveState.stores.find((s) => s.id === storeId);
    const storeName = targetStore?.name || storeId;

    if (isProductionLive && isAdmin && user?.email) {
      try {
        await adminTriageStore({
          adminEmail: user.email,
          storeId,
          storeName,
          decision,
          rejectionReason,
        });
        notify(
          decision === 'Aprovada'
            ? `Loja "${storeName}" aprovada! Painel do lojista liberado em tempo real.`
            : decision === 'Suspensa'
            ? `Loja "${storeName}" suspensa e ocultada dos criadores.`
            : `Cadastro de "${storeName}" recusado com motivo enviado ao lojista.`,
          decision === 'Aprovada' ? 'success' : 'info'
        );
        return { ok: true, message: 'Triagem de loja salva.' };
      } catch {
        notify('Erro ao salvar decisão da triagem da loja.', 'error');
        return { ok: false, message: 'Erro ao gravar triagem da loja.' };
      }
    }

    setState((prev) => {
      const auditEntry = pushAudit(
        prev,
        'Admin',
        `Triagem de Loja (${decision}): ${storeName}`,
        rejectionReason ? `Motivo: ${rejectionReason}` : 'Decisão administrativa registrada.'
      );
      return {
        ...prev,
        stores: prev.stores.map((s) =>
          s.id === storeId
            ? {
                ...s,
                verificationStatus: decision,
                active: decision === 'Aprovada',
                rejectionReason: decision === 'Aprovada' ? undefined : rejectionReason,
              }
            : s
        ),
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });
    notify(`Status da loja "${storeName}" atualizado para ${decision}.`);
    return { ok: true, message: 'Triagem concluída.' };
  }

  async function deleteRealTikTokStore(storeId: string): Promise<ActionResult> {
    if (isProductionLive && isAdmin && user?.email) {
      const st = effectiveState.stores.find((s) => s.id === storeId);
      try {
        await adminDeleteStore(storeId, st?.name || storeId, user.email);
        notify('Loja removida.', 'info');
        return { ok: true, message: 'Loja removida.' };
      } catch {
        notify('Erro ao remover a loja.', 'error');
        return { ok: false, message: 'Erro ao remover loja.' };
      }
    }

    try {
      const resp = await authedFetch(`/api/tiktok-shop/stores/${encodeURIComponent(storeId)}`, {
        method: 'DELETE',
      });
      const data = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        const msg = data.error || 'Não foi possível remover a loja.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
      setState((prev) => {
        const nextStores = prev.stores.filter((s) => s.id !== storeId);
        const nextProducts = prev.products.filter((p) => p.storeId !== storeId);
        return {
          ...prev,
          stores: nextStores,
          products: nextProducts,
          activeSellerStoreId:
            prev.activeSellerStoreId === storeId
              ? nextStores[0]?.id || prev.activeSellerStoreId
              : prev.activeSellerStoreId,
        };
      });
      notify('Loja real e seus produtos vinculados foram removidos.', 'info');
      return { ok: true, message: 'Loja removida.' };
    } catch {
      const msg = 'Erro de conexão ao remover a loja.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
  }

  async function importRealTikTokProduct(input: RealTikTokProductInput): Promise<ActionResult> {
    if (isProductionLive && user) {
      const targetStore = production.stores.find((s) => s.id === input.storeId);
      if (!targetStore) {
        const msg = 'Selecione uma loja válida antes de importar o produto.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
      if (!isAdmin && (targetStore.verificationStatus !== 'Aprovada' || !targetStore.active)) {
        const msg =
          'Sua loja precisa estar aprovada pelo Admin antes de publicar produtos reais.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }

      try {
        const { productId } = await createRealProduct({
          ownerUid: targetStore.ownerUid || user.uid,
          storeId: targetStore.id,
          sellerName: targetStore.name,
          name: input.name,
          category: input.category,
          priceBrl: input.priceBrl,
          imageUrl: input.imageUrl,
          description: input.description,
          tiktokShopUrl: input.tiktokUrl,
          canonicalUrl: input.canonicalUrl,
          tiktokProductId: input.tiktokProductId,
          baseCommissionPct: input.baseCommissionPct,
          elevatedCommissionPct: input.elevatedCommissionPct,
          dailyLimit: input.dailyLimit,
          targetValidVideos: input.targetValidVideos,
          minScoreRequired: input.minScoreRequired,
          samplesAvailable: input.samplesAvailable,
          acceptsAiVideos: input.acceptsAiVideos,
          acceptsLives: input.acceptsLives,
          extractionStatus: input.extractionStatus,
          active: input.active ?? false,
        });
        notify(`Produto "${input.name}" importado para a loja! Crie uma campanha para liberá-lo aos criadores.`);
        return { ok: true, message: 'Produto publicado.', data: { id: productId } };
      } catch {
        const msg =
          'Não foi possível salvar o produto. Verifique se sua loja está aprovada e os campos estão válidos.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    try {
      const resp = await authedFetch('/api/tiktok-shop/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        product?: ProductItem;
        error?: string;
      };
      if (!resp.ok || !data.product) {
        const msg = data.error || 'Não foi possível importar o produto do TikTok Shop.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }

      const savedProduct: ProductItem = {
        ...data.product,
        active: input.active ?? false,
        awaitingCampaign: !(input.active ?? false),
        creatorFilterRules: input.creatorFilterRules,
      };
      setState((prev) => {
        const nextProducts = [savedProduct, ...prev.products.filter((p) => p.id !== savedProduct.id)];
        const storeProdCount = nextProducts.filter((p) => p.storeId === input.storeId).length;
        const auditEntry = pushAudit(
          prev,
          'Seller',
          `Produto importado do TikTok Shop: ${savedProduct.name}`,
          `${savedProduct.sellerName} · ID ${savedProduct.tiktokProductId || 'link direto'} · R$ ${savedProduct.priceBrl.toFixed(2)}.`
        );
        return {
          ...prev,
          products: nextProducts,
          stores: prev.stores.map((s) =>
            s.id === input.storeId
              ? {
                  ...s,
                  productsCount: Math.max(s.productsCount, storeProdCount),
                  activeCampaignsCount: Math.max(s.activeCampaignsCount, storeProdCount),
                }
              : s
          ),
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      });

      notify(`Produto "${savedProduct.name}" importado para a loja! Crie uma campanha para liberá-lo aos criadores.`);
      return { ok: true, message: 'Produto importado com sucesso.', data: savedProduct };
    } catch {
      const msg = 'Erro de conexão ao salvar produto importado.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
  }

  /** Importa várias linhas da planilha pelo mesmo caminho da importação por link (validações e loja aprovada). */
  async function importProductsBatchFromFile(storeId: string, items: ImportedProductDraft[]): Promise<ActionResult> {
    if (items.length === 0) {
      const msg = 'A planilha não tem produtos válidos para importar.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
    let ok = 0;
    let failed = 0;
    for (const item of items.slice(0, 200)) {
      const res = await importRealTikTokProduct({
        storeId,
        tiktokUrl: item.tiktokUrl,
        name: item.name,
        category: item.category,
        priceBrl: item.priceBrl,
        imageUrl: item.imageUrl,
        description: item.description,
        baseCommissionPct: item.baseCommissionPct,
        elevatedCommissionPct: item.elevatedCommissionPct,
        dailyLimit: item.dailyLimit,
        targetValidVideos: item.targetValidVideos,
        minScoreRequired: item.minScoreRequired,
        samplesAvailable: item.samplesAvailable,
        acceptsAiVideos: item.acceptsAiVideos,
        acceptsLives: item.acceptsLives,
        extractionStatus: 'manual',
        active: false,
      });
      if (res.ok) ok += 1;
      else failed += 1;
    }
    const skippedByLimit = Math.max(0, items.length - 200);
    const message =
      `${ok} produto(s) importado(s) e aguardando campanha` +
      (failed ? ` · ${failed} com erro` : '') +
      (skippedByLimit ? ` · ${skippedByLimit} acima do limite de 200 por vez` : '') +
      '.';
    notify(message, failed && !ok ? 'error' : 'success');
    return { ok: ok > 0, message };
  }

  /** Libera o produto para os criadores ao publicar a campanha e guarda as regras de filtro escolhidas. */
  async function activateProductWithCampaign(
    productId: string,
    rules?: CampaignCreatorFilterRules
  ): Promise<ActionResult> {
    const target = effectiveState.products.find((p) => p.id === productId);
    if (isProductionLive && user) {
      try {
        await updateRealProduct(productId, { active: true, creatorFilterRules: rules ?? target?.creatorFilterRules ?? null });
      } catch {
        const msg = 'Não foi possível liberar o produto para os criadores.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId
          ? { ...p, active: true, awaitingCampaign: false, creatorFilterRules: rules || p.creatorFilterRules }
          : p
      ),
    }));
    notify(`Produto "${target?.name || ''}" liberado para os criadores.`);
    return { ok: true, message: 'Produto liberado.' };
  }

  async function toggleRealProductActive(
    productId: string,
    active: boolean
  ): Promise<ActionResult> {
    const target = effectiveState.products.find((p) => p.id === productId);
    if (isProductionLive && user) {
      try {
        if (isAdmin && user.email) {
          await adminToggleProductActive({
            adminEmail: user.email,
            productId,
            productName: target?.name || productId,
            active,
          });
        } else {
          await updateRealProduct(productId, { active });
        }
        notify(
          active
            ? `Produto "${target?.name || ''}" reativado no catálogo.`
            : `Produto "${target?.name || ''}" pausado no catálogo.`,
          'info'
        );
        return { ok: true, message: 'Status do produto atualizado.' };
      } catch {
        notify('Não foi possível alterar o status do produto.', 'error');
        return { ok: false, message: 'Erro ao atualizar produto.' };
      }
    }

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === productId ? { ...p, active } : p)),
    }));
    notify(active ? 'Produto reativado.' : 'Produto pausado.', 'info');
    return { ok: true, message: 'Status atualizado.' };
  }

  async function deleteRealTikTokProduct(productId: string): Promise<ActionResult> {
    if (isProductionLive && user) {
      try {
        await deleteRealProduct(productId);
        notify('Produto removido.', 'info');
        return { ok: true, message: 'Produto removido.' };
      } catch {
        notify('Não foi possível remover o produto.', 'error');
        return { ok: false, message: 'Erro ao remover produto.' };
      }
    }

    try {
      const resp = await authedFetch(`/api/tiktok-shop/products/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
      });
      const data = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        const msg = data.error || 'Não foi possível remover o produto.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
      setState((prev) => {
        const target = prev.products.find((p) => p.id === productId);
        const nextProducts = prev.products.filter((p) => p.id !== productId);
        return {
          ...prev,
          products: nextProducts,
          stores: target?.storeId
            ? prev.stores.map((s) =>
                s.id === target.storeId
                  ? {
                      ...s,
                      productsCount: Math.max(0, s.productsCount - 1),
                      activeCampaignsCount: Math.max(0, s.activeCampaignsCount - 1),
                    }
                  : s
              )
            : prev.stores,
        };
      });
      notify('Produto removido do catálogo.', 'info');
      return { ok: true, message: 'Produto removido.' };
    } catch {
      const msg = 'Erro de conexão ao remover o produto.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
  }

  async function createCommissionCampaign(input: {
    storeId: string;
    productId: string;
    campaignName: string;
    collaborationMode: 'Target Collaboration' | 'Open Collaboration';
    targetScope: 'specific_creators' | 'eligible_group';
    targetCreatorIds: string[];
    targetCreatorNames: string[];
    currentCommissionPct: number;
    desiredCommissionPct: number;
    startDate: string;
    endDate: string;
    commercialRules: string;
    officialLink?: string;
    initialStatus?: 'Rascunho' | 'Aguardando configuração no TikTok';
    creatorFilterRules?: CampaignCreatorFilterRules;
  }): Promise<ActionResult> {
    if (!input.campaignName.trim()) {
      notify('Informe o nome da campanha de comissão.', 'error');
      return { ok: false, message: 'Nome da campanha obrigatório.' };
    }
    if (input.desiredCommissionPct <= input.currentCommissionPct) {
      notify('A comissão desejada deve ser maior que a comissão atual.', 'error');
      return { ok: false, message: 'Comissão desejada inválida.' };
    }
    const linkCheck = validateOfficialTikTokLink(input.officialLink || '', false);
    if (!linkCheck.valid) {
      notify(linkCheck.error || 'Link oficial TikTok Shop inválido.', 'error');
      return { ok: false, message: linkCheck.error || 'Link inválido.' };
    }

    const store =
      effectiveState.stores.find((s) => s.id === input.storeId) || activeSellerStore;
    const prod = effectiveState.products.find((p) => p.id === input.productId);
    if (!prod) {
      notify('Selecione um produto válido para a campanha.', 'error');
      return { ok: false, message: 'Produto não encontrado.' };
    }
    const actorName = user?.displayName || user?.email || store.name || 'Seller';

    await activateProductWithCampaign(prod.id, input.creatorFilterRules);
    if (isProductionLive && user) {
      try {
        const res = await createCommissionCampaignDb({
          ownerUid: user.uid,
          actorName,
          storeId: store.id,
          storeName: store.name,
          productId: prod.id,
          productName: prod.name,
          campaignName: input.campaignName.trim(),
          collaborationMode: input.collaborationMode,
          targetScope: input.targetScope,
          targetCreatorIds: input.targetCreatorIds,
          targetCreatorNames: input.targetCreatorNames,
          currentCommissionPct: input.currentCommissionPct,
          desiredCommissionPct: input.desiredCommissionPct,
          startDate: input.startDate,
          endDate: input.endDate,
          commercialRules: input.commercialRules.trim(),
          officialLink: linkCheck.normalized,
          initialStatus: input.initialStatus,
        });
        notify(
          linkCheck.normalized
            ? 'Campanha salva com link oficial! Confirme a ativação após validar no TikTok Shop.'
            : 'Campanha registrada! Siga o passo a passo no TikTok Shop Affiliate Center e cole o link oficial.'
        );
        return { ok: true, message: 'Campanha criada.', data: res };
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Erro ao criar campanha de comissão.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const campaignId = makeId('ccamp');
    const operationId = makeId('extop');
    const now = nowIso();
    const hasLink = Boolean(linkCheck.normalized);
    const internalStatus: CommissionInternalStatus = hasLink
      ? 'Link recebido'
      : input.initialStatus || 'Aguardando configuração no TikTok';
    const externalStatusConfirmed: CommissionExternalStatusConfirmed = hasLink
      ? 'Configuração pendente de confirmação'
      : 'Não configurado no TikTok';
    const externalId = extractExternalRefFromUrl(linkCheck.normalized);
    const creatorVisible = hasLink;

    const newCamp: CommissionCampaign = {
      id: campaignId,
      operationId,
      storeId: store.id,
      storeName: store.name,
      ownerUid: user?.uid || 'seller-demo',
      productId: prod.id,
      productName: prod.name,
      campaignName: input.campaignName.trim(),
      collaborationMode: input.collaborationMode,
      targetScope: input.targetScope,
      targetCreatorIds: input.targetCreatorIds,
      targetCreatorNames: input.targetCreatorNames,
      currentCommissionPct: input.currentCommissionPct,
      desiredCommissionPct: input.desiredCommissionPct,
      startDate: input.startDate,
      endDate: input.endDate,
      commercialRules: input.commercialRules.trim(),
      officialLink: linkCheck.normalized,
      externalId,
      internalStatus,
      externalStatusConfirmed,
      confirmedBy: '',
      confirmedAt: '',
      confirmationEvidence: '',
      confirmationSource: 'pending',
      creatorVisible,
      createdAt: now,
      updatedAt: now,
    };

    const newOp: ExternalTikTokOperation = {
      id: operationId,
      externalId,
      storeId: store.id,
      storeName: store.name,
      ownerUid: user?.uid || 'seller-demo',
      productId: prod.id,
      productName: prod.name,
      creatorId: input.targetCreatorIds[0] || '',
      creatorName: input.targetCreatorNames.join(', ') || 'Grupo elegível',
      operationType: 'comissao',
      referenceId: campaignId,
      referenceTitle: input.campaignName.trim(),
      officialLink: linkCheck.normalized,
      internalStatus,
      externalStatusConfirmed,
      divergenceFlag: false,
      divergenceNote: '',
      confirmedBy: '',
      confirmationEvidence: '',
      confirmationSource: 'pending',
      creatorVisible,
      history: [
        {
          timestamp: now,
          actor: actorName,
          actorRole: 'Seller',
          action: hasLink
            ? 'Campanha de comissão criada com link oficial TikTok Shop'
            : 'Campanha de comissão criada aguardando configuração no TikTok Shop',
          toInternal: internalStatus,
          toExternal: externalStatusConfirmed,
          evidence: externalId ? `Ref. externa: ${externalId}` : undefined,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === prod.id
          ? {
              ...p,
              active: true,
              awaitingCampaign: false,
              creatorFilterRules: input.creatorFilterRules || p.creatorFilterRules,
            }
          : p
      ),
      commissionCampaigns: [newCamp, ...prev.commissionCampaigns],
      externalOperations: [newOp, ...prev.externalOperations],
      auditLogs: [
        pushAudit(
          prev,
          'Seller',
          `Campanha de comissão criada: ${newCamp.campaignName}`,
          `${prod.name} · ${newCamp.currentCommissionPct}% → ${newCamp.desiredCommissionPct}% · Status: ${internalStatus}.`
        ),
        ...prev.auditLogs,
      ],
    }));
    notify(
      hasLink
        ? 'Campanha salva com link oficial! Confirme a ativação após validar no TikTok Shop.'
        : 'Campanha criada! Configure a colaboração no TikTok Shop Affiliate Center e cole o link oficial.'
    );
    return { ok: true, message: 'Campanha criada.', data: newCamp };
  }

  async function updateCommissionCampaign(
    campaignId: string,
    patch: {
      officialLink?: string;
      externalId?: string;
      internalStatus?: CommissionInternalStatus;
      externalStatusConfirmed?: CommissionExternalStatusConfirmed;
      confirmedBy?: string;
      confirmationEvidence?: string;
      confirmationSource?: ExternalConfirmationSource;
      creatorVisible?: boolean;
    },
    actionLabel: string
  ): Promise<ActionResult> {
    const campaign = effectiveState.commissionCampaigns.find((c) => c.id === campaignId);
    if (!campaign) {
      notify('Campanha de comissão não encontrada.', 'error');
      return { ok: false, message: 'Campanha não encontrada.' };
    }
    if (patch.officialLink !== undefined) {
      const check = validateOfficialTikTokLink(patch.officialLink, false);
      if (!check.valid) {
        notify(check.error || 'Link oficial TikTok Shop inválido.', 'error');
        return { ok: false, message: check.error || 'Link inválido.' };
      }
    }
    if (
      patch.internalStatus === 'Comissão confirmada' ||
      patch.externalStatusConfirmed === 'Colaboração ativa e comissão confirmada'
    ) {
      const effectiveLink =
        patch.officialLink !== undefined ? patch.officialLink : campaign.officialLink;
      const effectiveEvidence =
        (patch.confirmationEvidence !== undefined
          ? patch.confirmationEvidence
          : campaign.confirmationEvidence) || '';
      if (!effectiveLink.trim()) {
        const msg =
          'Não é possível confirmar a comissão sem cadastrar o link oficial da colaboração do TikTok Shop.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
      if (!effectiveEvidence.trim()) {
        const msg =
          'Informe a evidência ou ID da colaboração no TikTok Shop para registrar a confirmação real.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const actorName =
      patch.confirmedBy?.trim() || user?.displayName || user?.email || campaign.storeName || 'Seller';
    const existingOp = effectiveState.externalOperations.find(
      (op) => op.id === campaign.operationId
    );

    if (isProductionLive && user) {
      if (campaign.ownerUid !== user.uid) {
        const msg =
          'Apenas o Seller proprietário da loja pode alterar configurações e confirmações desta campanha.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
      try {
        await updateCommissionCampaignDb({
          campaign,
          existingHistory: existingOp?.history || [],
          actorName,
          actionLabel,
          patch,
        });
        notify(`Campanha atualizada: ${actionLabel}.`);
        return { ok: true, message: 'Campanha atualizada.' };
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Erro ao atualizar campanha.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const linkCheck = validateOfficialTikTokLink(
      patch.officialLink !== undefined ? patch.officialLink : campaign.officialLink,
      false
    );
    const nextInternal = patch.internalStatus ?? campaign.internalStatus;
    const nextExternal = patch.externalStatusConfirmed ?? campaign.externalStatusConfirmed;
    const nextExtId =
      patch.externalId !== undefined
        ? patch.externalId
        : campaign.externalId || extractExternalRefFromUrl(linkCheck.normalized);
    const nextVisible =
      patch.creatorVisible !== undefined
        ? patch.creatorVisible
        : Boolean(linkCheck.normalized) &&
          !['Rascunho', 'Cancelada', 'Erro de validação'].includes(nextInternal);
    const nextEvidence = patch.confirmationEvidence ?? campaign.confirmationEvidence;
    const nextSource = patch.confirmationSource ?? campaign.confirmationSource;
    const now = nowIso();

    setState((prev) => ({
      ...prev,
      commissionCampaigns: prev.commissionCampaigns.map((c) =>
        c.id === campaignId
          ? {
              ...c,
              officialLink: linkCheck.normalized,
              externalId: nextExtId,
              internalStatus: nextInternal,
              externalStatusConfirmed: nextExternal,
              confirmedBy: actorName,
              confirmedAt: now,
              confirmationEvidence: nextEvidence,
              confirmationSource: nextSource,
              creatorVisible: nextVisible,
              updatedAt: now,
            }
          : c
      ),
      products:
        nextExternal === 'Colaboração ativa e comissão confirmada'
          ? prev.products.map((p) =>
              p.id === campaign.productId ? { ...p, upgraded15Confirmed: true } : p
            )
          : prev.products,
      externalOperations: prev.externalOperations.map((op) =>
        op.id === campaign.operationId
          ? {
              ...op,
              externalId: nextExtId,
              officialLink: linkCheck.normalized,
              internalStatus: nextInternal,
              externalStatusConfirmed: nextExternal,
              divergenceFlag: nextExternal === 'Divergência detectada',
              confirmedBy: actorName,
              confirmationEvidence: nextEvidence,
              confirmationSource: nextSource,
              creatorVisible: nextVisible,
              history: [
                ...op.history,
                {
                  timestamp: now,
                  actor: actorName,
                  actorRole: 'Seller',
                  action: actionLabel,
                  fromInternal: campaign.internalStatus,
                  toInternal: nextInternal,
                  fromExternal: campaign.externalStatusConfirmed,
                  toExternal: nextExternal,
                  evidence: nextEvidence || undefined,
                },
              ],
              updatedAt: now,
            }
          : op
      ),
    }));
    notify(`Campanha atualizada: ${actionLabel}.`);
    return { ok: true, message: 'Campanha atualizada.' };
  }

  async function createOfficialTikTokCoupon(input: {
    storeId: string;
    couponName: string;
    eligibleProducts: string;
    discountType: 'percentual' | 'valor_fixo';
    discountValue: number;
    minPurchaseBrl: number;
    availableQuantity: number;
    validUntil: string;
    officialLink?: string;
    couponCodeRef?: string;
    externalId?: string;
    confirmedInTikTok?: boolean;
    confirmationEvidence?: string;
  }): Promise<ActionResult> {
    if (!input.couponName.trim() || !input.eligibleProducts.trim()) {
      notify('Informe nome do cupom e produtos elegíveis.', 'error');
      return { ok: false, message: 'Dados obrigatórios ausentes.' };
    }
    const linkCheck = validateOfficialTikTokLink(input.officialLink || '', false);
    if (!linkCheck.valid) {
      notify(linkCheck.error || 'Link oficial TikTok Shop inválido.', 'error');
      return { ok: false, message: linkCheck.error || 'Link inválido.' };
    }
    if (input.confirmedInTikTok && !input.confirmationEvidence?.trim()) {
      notify('Para marcar como confirmado no TikTok Shop, informe o ID ou evidência do cupom.', 'error');
      return { ok: false, message: 'Evidência obrigatória para confirmação.' };
    }

    const store =
      effectiveState.stores.find((s) => s.id === input.storeId) || activeSellerStore;
    const actorName = user?.displayName || user?.email || store.name || 'Seller';

    if (isProductionLive && user) {
      try {
        const res = await createOfficialCoupon({
          ownerUid: user.uid,
          actorName,
          storeId: store.id,
          storeName: store.name,
          couponName: input.couponName.trim(),
          eligibleProducts: input.eligibleProducts.trim(),
          discountType: input.discountType,
          discountValue: input.discountValue,
          minPurchaseBrl: input.minPurchaseBrl,
          availableQuantity: input.availableQuantity,
          validUntil: input.validUntil,
          officialLink: linkCheck.normalized,
          couponCodeRef: input.couponCodeRef?.trim(),
          externalId: input.externalId?.trim(),
          confirmedInTikTok: input.confirmedInTikTok,
          confirmationEvidence: input.confirmationEvidence?.trim(),
        });
        notify(
          input.confirmedInTikTok
            ? 'Cupom oficial TikTok Shop registrado e liberado para consulta dos Creators!'
            : 'Cupom registrado aguardando criação/confirmação na conta TikTok Shop.'
        );
        return { ok: true, message: 'Cupom salvo.', data: res };
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Erro ao registrar cupom.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const couponId = makeId('ocpn');
    const operationId = makeId('extop');
    const now = nowIso();
    const hasLink = Boolean(linkCheck.normalized);
    const confirmed = Boolean(input.confirmedInTikTok);
    const internalStatus: OfficialCouponInternalStatus = confirmed
      ? 'Disponível para Creators'
      : hasLink
      ? 'Link recebido'
      : 'Aguardando configuração no TikTok';
    const externalStatusConfirmed: OfficialCouponExternalStatusConfirmed = confirmed
      ? 'Cupom confirmado no TikTok Shop'
      : 'Não confirmado no TikTok';
    const extId = input.externalId?.trim() || extractExternalRefFromUrl(linkCheck.normalized);
    const creatorVisible = confirmed || hasLink;

    const newCoupon: OfficialTikTokCoupon = {
      id: couponId,
      operationId,
      storeId: store.id,
      storeName: store.name,
      ownerUid: user?.uid || 'seller-demo',
      couponName: input.couponName.trim(),
      eligibleProducts: input.eligibleProducts.trim(),
      discountType: input.discountType,
      discountValue: input.discountValue,
      minPurchaseBrl: input.minPurchaseBrl,
      availableQuantity: input.availableQuantity,
      validUntil: input.validUntil,
      officialLink: linkCheck.normalized,
      couponCodeRef: input.couponCodeRef?.trim() || undefined,
      externalId: extId,
      internalStatus,
      externalStatusConfirmed,
      confirmedBy: confirmed ? actorName : '',
      confirmedAt: confirmed ? now : '',
      confirmationEvidence: input.confirmationEvidence?.trim() || '',
      creatorVisible,
      createdAt: now,
      updatedAt: now,
    };

    const newOp: ExternalTikTokOperation = {
      id: operationId,
      externalId: extId,
      storeId: store.id,
      storeName: store.name,
      ownerUid: user?.uid || 'seller-demo',
      productId: '',
      productName: input.eligibleProducts.trim(),
      creatorId: '',
      creatorName: 'Todos os Creators elegíveis',
      operationType: 'cupom',
      referenceId: couponId,
      referenceTitle: input.couponName.trim(),
      officialLink: linkCheck.normalized,
      internalStatus,
      externalStatusConfirmed,
      divergenceFlag: false,
      divergenceNote: '',
      confirmedBy: confirmed ? actorName : '',
      confirmationEvidence: input.confirmationEvidence?.trim() || '',
      confirmationSource: confirmed ? 'seller_manual' : 'pending',
      creatorVisible,
      history: [
        {
          timestamp: now,
          actor: actorName,
          actorRole: 'Seller',
          action: confirmed
            ? 'Cupom oficial TikTok Shop registrado com confirmação do Seller'
            : 'Cupom registrado aguardando criação/confirmação no TikTok Shop',
          toInternal: internalStatus,
          toExternal: externalStatusConfirmed,
          evidence: input.confirmationEvidence?.trim() || extId || undefined,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    setState((prev) => ({
      ...prev,
      officialCoupons: [newCoupon, ...prev.officialCoupons],
      externalOperations: [newOp, ...prev.externalOperations],
    }));
    notify(
      confirmed
        ? 'Cupom oficial TikTok Shop registrado e visível para Creators!'
        : 'Cupom registrado como pendente até você criá-lo e confirmá-lo no TikTok Shop.'
    );
    return { ok: true, message: 'Cupom registrado.', data: newCoupon };
  }

  async function updateOfficialTikTokCoupon(
    couponId: string,
    patch: {
      officialLink?: string;
      externalId?: string;
      internalStatus?: OfficialCouponInternalStatus;
      externalStatusConfirmed?: OfficialCouponExternalStatusConfirmed;
      confirmedBy?: string;
      confirmationEvidence?: string;
      creatorVisible?: boolean;
    },
    actionLabel: string
  ): Promise<ActionResult> {
    const coupon = effectiveState.officialCoupons.find((c) => c.id === couponId);
    if (!coupon) {
      notify('Cupom oficial não encontrado.', 'error');
      return { ok: false, message: 'Cupom não encontrado.' };
    }
    if (patch.officialLink !== undefined) {
      const check = validateOfficialTikTokLink(patch.officialLink, false);
      if (!check.valid) {
        notify(check.error || 'Link oficial TikTok Shop inválido.', 'error');
        return { ok: false, message: check.error || 'Link inválido.' };
      }
    }
    if (patch.externalStatusConfirmed === 'Cupom confirmado no TikTok Shop') {
      const ev = (patch.confirmationEvidence ?? coupon.confirmationEvidence) || '';
      if (!ev.trim()) {
        notify('Informe o ID ou evidência do cupom no TikTok Seller Center para confirmar.', 'error');
        return { ok: false, message: 'Evidência obrigatória.' };
      }
    }

    const actorName =
      patch.confirmedBy?.trim() || user?.displayName || user?.email || coupon.storeName || 'Seller';
    const existingOp = effectiveState.externalOperations.find((op) => op.id === coupon.operationId);

    if (isProductionLive && user) {
      if (coupon.ownerUid !== user.uid) {
        notify('Apenas o Seller dono da loja pode atualizar este cupom oficial.', 'error');
        return { ok: false, message: 'Permissão negada.' };
      }
      try {
        await updateOfficialCoupon({
          coupon,
          existingHistory: existingOp?.history || [],
          actorName,
          actionLabel,
          patch,
        });
        notify(`Cupom atualizado: ${actionLabel}.`);
        return { ok: true, message: 'Cupom atualizado.' };
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Erro ao atualizar cupom.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const linkCheck = validateOfficialTikTokLink(
      patch.officialLink !== undefined ? patch.officialLink : coupon.officialLink,
      false
    );
    const nextInternal = patch.internalStatus ?? coupon.internalStatus;
    const nextExternal = patch.externalStatusConfirmed ?? coupon.externalStatusConfirmed;
    const nextExtId =
      patch.externalId ?? coupon.externalId ?? extractExternalRefFromUrl(linkCheck.normalized);
    const nextEvidence = patch.confirmationEvidence ?? coupon.confirmationEvidence;
    const nextVisible =
      patch.creatorVisible !== undefined
        ? patch.creatorVisible
        : !['Rascunho', 'Cancelado', 'Expirado', 'Erro de validação'].includes(nextInternal);
    const now = nowIso();

    setState((prev) => ({
      ...prev,
      officialCoupons: prev.officialCoupons.map((c) =>
        c.id === couponId
          ? {
              ...c,
              officialLink: linkCheck.normalized,
              externalId: nextExtId,
              internalStatus: nextInternal,
              externalStatusConfirmed: nextExternal,
              confirmedBy: actorName,
              confirmedAt: now,
              confirmationEvidence: nextEvidence,
              creatorVisible: nextVisible,
              updatedAt: now,
            }
          : c
      ),
      externalOperations: prev.externalOperations.map((op) =>
        op.id === coupon.operationId
          ? {
              ...op,
              externalId: nextExtId,
              officialLink: linkCheck.normalized,
              internalStatus: nextInternal,
              externalStatusConfirmed: nextExternal,
              divergenceFlag: nextExternal === 'Divergência detectada',
              confirmedBy: actorName,
              confirmationEvidence: nextEvidence,
              confirmationSource:
                nextExternal === 'Cupom confirmado no TikTok Shop' ? 'seller_manual' : 'pending',
              creatorVisible: nextVisible,
              history: [
                ...op.history,
                {
                  timestamp: now,
                  actor: actorName,
                  actorRole: 'Seller',
                  action: actionLabel,
                  fromInternal: coupon.internalStatus,
                  toInternal: nextInternal,
                  fromExternal: coupon.externalStatusConfirmed,
                  toExternal: nextExternal,
                  evidence: nextEvidence || undefined,
                },
              ],
              updatedAt: now,
            }
          : op
      ),
    }));
    notify(`Cupom atualizado: ${actionLabel}.`);
    return { ok: true, message: 'Cupom atualizado.' };
  }

  async function createSampleTikTokCampaign(input: {
    storeId: string;
    productId: string;
    sampleQuantity: number;
    eligibleCreatorsScope: string;
    minScoreRequired: number;
    deadline: string;
    rules: string;
    collaborationMode: 'Open Collaboration' | 'Target Collaboration';
    approvalMode: 'manual' | 'automatic';
    officialLink?: string;
    confirmedInTikTok?: boolean;
    confirmationEvidence?: string;
    creatorFilterRules?: CampaignCreatorFilterRules;
  }): Promise<ActionResult> {
    const store =
      effectiveState.stores.find((s) => s.id === input.storeId) || activeSellerStore;
    const prod = effectiveState.products.find((p) => p.id === input.productId);
    if (!prod) {
      notify('Selecione um produto válido para a campanha de amostras.', 'error');
      return { ok: false, message: 'Produto não encontrado.' };
    }
    const linkCheck = validateOfficialTikTokLink(input.officialLink || '', false);
    if (!linkCheck.valid) {
      notify(linkCheck.error || 'Link oficial TikTok Shop inválido.', 'error');
      return { ok: false, message: linkCheck.error || 'Link inválido.' };
    }
    if (input.confirmedInTikTok && (!linkCheck.normalized || !input.confirmationEvidence?.trim())) {
      notify(
        'Para marcar Free Samples como confirmado, cole o link oficial do TikTok Shop e informe a evidência.',
        'error'
      );
      return { ok: false, message: 'Link oficial e evidência obrigatórios.' };
    }

    const actorName = user?.displayName || user?.email || store.name || 'Seller';

    await activateProductWithCampaign(prod.id, input.creatorFilterRules);
    if (isProductionLive && user) {
      try {
        const res = await createSampleCampaign({
          ownerUid: user.uid,
          actorName,
          storeId: store.id,
          storeName: store.name,
          productId: prod.id,
          productName: prod.name,
          productImageUrl: prod.imageUrl,
          productDescription: prod.description || `Campanha oficial de amostras grátis para ${prod.name}.`,
          commissionPct: prod.elevatedCommissionPct || prod.baseCommissionPct || 10,
          sampleQuantity: input.sampleQuantity,
          eligibleCreatorsScope: input.eligibleCreatorsScope.trim() || 'Creators elegíveis',
          minScoreRequired: input.minScoreRequired,
          deadline: input.deadline,
          rules: input.rules.trim(),
          collaborationMode: input.collaborationMode,
          approvalMode: input.approvalMode,
          officialLink: linkCheck.normalized,
          confirmedInTikTok: input.confirmedInTikTok,
          confirmationEvidence: input.confirmationEvidence?.trim(),
        });
        notify(
          input.confirmedInTikTok
            ? 'Campanha de Amostras Grátis TikTok Shop confirmada e disponível para Creators!'
            : 'Campanha de amostras criada! Habilite Free Samples no TikTok Shop Affiliate Center e cole o link oficial.'
        );
        return { ok: true, message: 'Campanha de amostras salva.', data: res };
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Erro ao salvar campanha de amostras.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const campaignId = makeId('scamp');
    const operationId = makeId('extop');
    const now = nowIso();
    const hasLink = Boolean(linkCheck.normalized);
    const confirmed = Boolean(input.confirmedInTikTok) && hasLink;
    const internalStatus: SampleCampaignInternalStatus = confirmed
      ? 'Disponível para solicitação no TikTok'
      : hasLink
      ? 'Link recebido'
      : 'Aguardando configuração no TikTok';
    const externalStatusConfirmed: SampleCampaignExternalStatusConfirmed = confirmed
      ? 'Free Samples habilitado e confirmado'
      : 'Não configurado no TikTok';
    const extId = extractExternalRefFromUrl(linkCheck.normalized);

    const newCamp: SampleTikTokCampaign = {
      id: campaignId,
      operationId,
      storeId: store.id,
      storeName: store.name,
      ownerUid: user?.uid || 'seller-demo',
      productId: prod.id,
      productName: prod.name,
      productImageUrl: prod.imageUrl,
      productDescription: prod.description || `Campanha oficial de amostras grátis para ${prod.name}.`,
      commissionPct: prod.elevatedCommissionPct || prod.baseCommissionPct || 10,
      sampleQuantity: input.sampleQuantity,
      eligibleCreatorsScope: input.eligibleCreatorsScope.trim() || 'Creators elegíveis',
      minScoreRequired: input.minScoreRequired,
      deadline: input.deadline,
      rules: input.rules.trim(),
      collaborationMode: input.collaborationMode,
      approvalMode: input.approvalMode,
      officialLink: linkCheck.normalized,
      externalId: extId,
      internalStatus,
      externalStatusConfirmed,
      confirmedBy: confirmed ? actorName : '',
      confirmedAt: confirmed ? now : '',
      confirmationEvidence: input.confirmationEvidence?.trim() || '',
      requests: [],
      creatorVisible: hasLink,
      createdAt: now,
      updatedAt: now,
    };

    const newOp: ExternalTikTokOperation = {
      id: operationId,
      externalId: extId,
      storeId: store.id,
      storeName: store.name,
      ownerUid: user?.uid || 'seller-demo',
      productId: prod.id,
      productName: prod.name,
      creatorId: '',
      creatorName: newCamp.eligibleCreatorsScope,
      operationType: 'amostra',
      referenceId: campaignId,
      referenceTitle: `Amostras Grátis TikTok Shop — ${prod.name}`,
      officialLink: linkCheck.normalized,
      internalStatus,
      externalStatusConfirmed,
      divergenceFlag: false,
      divergenceNote: '',
      confirmedBy: confirmed ? actorName : '',
      confirmationEvidence: input.confirmationEvidence?.trim() || '',
      confirmationSource: confirmed ? 'seller_manual' : 'pending',
      creatorVisible: hasLink,
      history: [
        {
          timestamp: now,
          actor: actorName,
          actorRole: 'Seller',
          action: confirmed
            ? 'Campanha de amostras criada com Free Samples confirmado no TikTok Shop'
            : 'Campanha de amostras criada aguardando configuração no TikTok Shop',
          toInternal: internalStatus,
          toExternal: externalStatusConfirmed,
          evidence: input.confirmationEvidence?.trim() || extId || undefined,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === prod.id
          ? {
              ...p,
              active: true,
              awaitingCampaign: false,
              creatorFilterRules: input.creatorFilterRules || p.creatorFilterRules,
            }
          : p
      ),
      sampleCampaigns: [newCamp, ...prev.sampleCampaigns],
      externalOperations: [newOp, ...prev.externalOperations],
    }));
    notify(
      confirmed
        ? 'Campanha de Amostras Grátis TikTok Shop confirmada e publicada!'
        : 'Campanha criada! Habilite Free Samples no TikTok Shop e cole o link oficial.'
    );
    return { ok: true, message: 'Campanha de amostras criada.', data: newCamp };
  }

  async function updateSampleTikTokCampaign(
    campaignId: string,
    patch: {
      officialLink?: string;
      externalId?: string;
      internalStatus?: SampleCampaignInternalStatus;
      externalStatusConfirmed?: SampleCampaignExternalStatusConfirmed;
      confirmedBy?: string;
      confirmationEvidence?: string;
      creatorVisible?: boolean;
    },
    actionLabel: string
  ): Promise<ActionResult> {
    const campaign = effectiveState.sampleCampaigns.find((c) => c.id === campaignId);
    if (!campaign) {
      notify('Campanha de amostras não encontrada.', 'error');
      return { ok: false, message: 'Campanha não encontrada.' };
    }
    if (patch.officialLink !== undefined) {
      const check = validateOfficialTikTokLink(patch.officialLink, false);
      if (!check.valid) {
        notify(check.error || 'Link oficial TikTok Shop inválido.', 'error');
        return { ok: false, message: check.error || 'Link inválido.' };
      }
    }
    if (patch.externalStatusConfirmed === 'Free Samples habilitado e confirmado') {
      const link = (patch.officialLink !== undefined ? patch.officialLink : campaign.officialLink) || '';
      const ev = (patch.confirmationEvidence ?? campaign.confirmationEvidence) || '';
      if (!link.trim() || !ev.trim()) {
        notify(
          'Cole o link oficial do TikTok Shop e registre a evidência antes de confirmar Free Samples.',
          'error'
        );
        return { ok: false, message: 'Link e evidência obrigatórios.' };
      }
    }

    const actorName =
      patch.confirmedBy?.trim() || user?.displayName || user?.email || campaign.storeName || 'Seller';
    const existingOp = effectiveState.externalOperations.find(
      (op) => op.id === campaign.operationId
    );

    if (isProductionLive && user) {
      if (campaign.ownerUid !== user.uid) {
        notify('Apenas o Seller proprietário pode atualizar esta campanha de amostras.', 'error');
        return { ok: false, message: 'Permissão negada.' };
      }
      try {
        await updateSampleCampaign({
          campaign,
          existingHistory: existingOp?.history || [],
          actorName,
          actionLabel,
          patch,
        });
        notify(`Campanha de amostras atualizada: ${actionLabel}.`);
        return { ok: true, message: 'Campanha atualizada.' };
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Erro ao atualizar campanha de amostras.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const linkCheck = validateOfficialTikTokLink(
      patch.officialLink !== undefined ? patch.officialLink : campaign.officialLink,
      false
    );
    const nextInternal = patch.internalStatus ?? campaign.internalStatus;
    const nextExternal = patch.externalStatusConfirmed ?? campaign.externalStatusConfirmed;
    const nextExtId =
      patch.externalId ?? campaign.externalId ?? extractExternalRefFromUrl(linkCheck.normalized);
    const nextEvidence = patch.confirmationEvidence ?? campaign.confirmationEvidence;
    const nextVisible =
      patch.creatorVisible !== undefined
        ? patch.creatorVisible
        : Boolean(linkCheck.normalized) &&
          !['Rascunho', 'Cancelada', 'Erro de validação'].includes(nextInternal);
    const now = nowIso();

    setState((prev) => ({
      ...prev,
      sampleCampaigns: prev.sampleCampaigns.map((c) =>
        c.id === campaignId
          ? {
              ...c,
              officialLink: linkCheck.normalized,
              externalId: nextExtId,
              internalStatus: nextInternal,
              externalStatusConfirmed: nextExternal,
              confirmedBy: actorName,
              confirmedAt: now,
              confirmationEvidence: nextEvidence,
              creatorVisible: nextVisible,
              updatedAt: now,
            }
          : c
      ),
      externalOperations: prev.externalOperations.map((op) =>
        op.id === campaign.operationId
          ? {
              ...op,
              externalId: nextExtId,
              officialLink: linkCheck.normalized,
              internalStatus: nextInternal,
              externalStatusConfirmed: nextExternal,
              divergenceFlag: nextExternal === 'Divergência detectada',
              confirmedBy: actorName,
              confirmationEvidence: nextEvidence,
              confirmationSource:
                nextExternal === 'Free Samples habilitado e confirmado'
                  ? 'seller_manual'
                  : 'pending',
              creatorVisible: nextVisible,
              history: [
                ...op.history,
                {
                  timestamp: now,
                  actor: actorName,
                  actorRole: 'Seller',
                  action: actionLabel,
                  fromInternal: campaign.internalStatus,
                  toInternal: nextInternal,
                  fromExternal: campaign.externalStatusConfirmed,
                  toExternal: nextExternal,
                  evidence: nextEvidence || undefined,
                },
              ],
              updatedAt: now,
            }
          : op
      ),
    }));
    notify(`Campanha de amostras atualizada: ${actionLabel}.`);
    return { ok: true, message: 'Campanha atualizada.' };
  }

  async function recordSampleTikTokRequest(
    campaignId: string,
    input: {
      requestId?: string;
      creatorId: string;
      creatorName: string;
      externalOrderId: string;
      status: SampleRequestTrackingStatus;
      trackingRef?: string;
      confirmedBy: string;
      evidence: string;
    }
  ): Promise<ActionResult> {
    const campaign = effectiveState.sampleCampaigns.find((c) => c.id === campaignId);
    if (!campaign) {
      notify('Campanha de amostras não encontrada.', 'error');
      return { ok: false, message: 'Campanha não encontrada.' };
    }
    if (!input.creatorName.trim() || !input.confirmedBy.trim() || !input.evidence.trim()) {
      notify(
        'Informe o Creator, o responsável pela conferência e a evidência/ID do TikTok Seller Center.',
        'error'
      );
      return { ok: false, message: 'Campos de evidência obrigatórios.' };
    }

    const existingReq = input.requestId
      ? campaign.requests.find((r) => r.requestId === input.requestId)
      : undefined;
    const existingReqOp = existingReq
      ? effectiveState.externalOperations.find((op) => op.id === existingReq.operationId)
      : undefined;

    if (isProductionLive && user) {
      if (campaign.ownerUid !== user.uid) {
        notify('Apenas o Seller proprietário pode atualizar pedidos de amostra no TikTok Shop.', 'error');
        return { ok: false, message: 'Permissão negada.' };
      }
      try {
        const res = await recordSampleRequestTrack({
          campaign,
          ownerUid: user.uid,
          existingRequest: existingReq,
          existingRequestHistory: existingReqOp?.history,
          creatorId: input.creatorId,
          creatorName: input.creatorName.trim(),
          externalOrderId: input.externalOrderId.trim(),
          status: input.status,
          trackingRef: input.trackingRef?.trim(),
          confirmedBy: input.confirmedBy.trim(),
          evidence: input.evidence.trim(),
        });
        notify('Status do pedido de amostra atualizado com confirmação real do Seller!');
        return { ok: true, message: 'Pedido atualizado.', data: res };
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Erro ao salvar acompanhamento da amostra.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const now = nowIso();
    const requestId = existingReq?.requestId || makeId('sreq');
    const operationId = existingReq?.operationId || makeId('extop');
    const labelsMap: Record<SampleRequestTrackingStatus, { internal: string; external: string }> = {
      amostra_solicitada: {
        internal: 'Amostra solicitada',
        external: 'Solicitação recebida no TikTok Shop · Aguardando decisão do Seller',
      },
      amostra_aprovada: {
        internal: 'Amostra aprovada',
        external: 'Solicitação aprovada no TikTok Shop pelo Seller',
      },
      amostra_recusada: {
        internal: 'Amostra recusada',
        external: 'Solicitação recusada no TikTok Shop pelo Seller',
      },
      aguardando_envio: {
        internal: 'Pedido aguardando envio',
        external: 'Amostra aprovada no TikTok Shop · Aguardando envio',
      },
      enviada: {
        internal: 'Pedido enviado',
        external: 'Pedido de amostra enviado no TikTok Shop',
      },
      concluida: {
        internal: 'Entregue / Concluída',
        external: 'Amostra entregue e confirmada no TikTok Shop',
      },
    };
    const labels = labelsMap[input.status];
    const nextTrack: SampleTikTokRequestTrack = {
      requestId,
      operationId,
      creatorId: input.creatorId || 'creator-externo',
      creatorName: input.creatorName.trim(),
      externalOrderId: input.externalOrderId.trim(),
      status: input.status,
      trackingRef: input.trackingRef?.trim() || undefined,
      confirmedBy: input.confirmedBy.trim(),
      confirmedAt: now,
      evidence: input.evidence.trim(),
      updatedAt: now,
    };

    setState((prev) => {
      const nextSampleCampaigns = prev.sampleCampaigns.map((c) => {
        if (c.id !== campaignId) return c;
        const nextReqs = existingReq
          ? c.requests.map((r) => (r.requestId === requestId ? nextTrack : r))
          : [nextTrack, ...c.requests];
        return { ...c, requests: nextReqs, updatedAt: now };
      });

      const historyEntry = {
        timestamp: now,
        actor: nextTrack.confirmedBy,
        actorRole: 'Seller' as const,
        action: existingReq
          ? `Status do pedido de amostra atualizado pelo Seller: ${labels.internal}`
          : `Pedido de amostra registrado pelo Seller: ${labels.internal}`,
        toInternal: labels.internal,
        toExternal: labels.external,
        evidence: nextTrack.evidence || nextTrack.externalOrderId || undefined,
      };

      const nextExternalOps = existingReq
        ? prev.externalOperations.map((op) =>
            op.id === operationId
              ? {
                  ...op,
                  externalId: nextTrack.externalOrderId,
                  internalStatus: labels.internal,
                  externalStatusConfirmed: labels.external,
                  confirmedBy: nextTrack.confirmedBy,
                  confirmationEvidence: nextTrack.evidence,
                  confirmationSource: 'seller_manual' as const,
                  history: [...op.history, historyEntry],
                  updatedAt: now,
                }
              : op
          )
        : [
            {
              id: operationId,
              externalId: nextTrack.externalOrderId,
              storeId: campaign.storeId,
              storeName: campaign.storeName,
              ownerUid: campaign.ownerUid,
              productId: campaign.productId,
              productName: campaign.productName,
              creatorId: nextTrack.creatorId,
              creatorName: nextTrack.creatorName,
              operationType: 'pedido_amostra' as const,
              referenceId: campaign.id,
              referenceTitle: `Pedido de Amostra — ${nextTrack.creatorName} (${campaign.productName})`,
              officialLink: campaign.officialLink,
              internalStatus: labels.internal,
              externalStatusConfirmed: labels.external,
              divergenceFlag: false,
              divergenceNote: '',
              confirmedBy: nextTrack.confirmedBy,
              confirmationEvidence: nextTrack.evidence,
              confirmationSource: 'seller_manual' as const,
              creatorVisible: true,
              history: [historyEntry],
              createdAt: now,
              updatedAt: now,
            },
            ...prev.externalOperations,
          ];

      return {
        ...prev,
        sampleCampaigns: nextSampleCampaigns,
        externalOperations: nextExternalOps,
      };
    });
    notify(`Pedido de amostra atualizado: ${labels.internal}.`);
    return { ok: true, message: 'Pedido atualizado.', data: nextTrack };
  }

  async function adminFlagOperationDivergence(
    operationId: string,
    divergenceFlag: boolean,
    divergenceNote: string
  ): Promise<ActionResult> {
    const op = effectiveState.externalOperations.find((item) => item.id === operationId);
    if (!op) {
      notify('Operação externa não encontrada.', 'error');
      return { ok: false, message: 'Operação não encontrada.' };
    }
    const adminActor = user?.email || 'Admin Mansory';

    if (isProductionLive && user) {
      if (!isAdmin) {
        notify('Apenas o Admin pode registrar sinalizações de auditoria.', 'error');
        return { ok: false, message: 'Acesso restrito ao Admin.' };
      }
      try {
        await adminFlagExternalOperationDivergence({
          operationId,
          adminEmail: adminActor,
          existingHistory: op.history,
          divergenceFlag,
          divergenceNote,
        });
        notify(
          divergenceFlag
            ? 'Divergência sinalizada para o Seller revisar no TikTok Shop.'
            : 'Sinalização de divergência encerrada na auditoria.'
        );
        return { ok: true, message: 'Auditoria atualizada.' };
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Erro ao atualizar auditoria.';
        notify(msg, 'error');
        return { ok: false, message: msg };
      }
    }

    const now = nowIso();
    setState((prev) => ({
      ...prev,
      externalOperations: prev.externalOperations.map((item) =>
        item.id === operationId
          ? {
              ...item,
              divergenceFlag,
              divergenceNote: divergenceNote.trim(),
              history: [
                ...item.history,
                {
                  timestamp: now,
                  actor: adminActor,
                  actorRole: 'Admin',
                  action: divergenceFlag
                    ? 'Divergência entre Mansory e TikTok Shop sinalizada para revisão do Seller'
                    : 'Sinalização de divergência encerrada na auditoria Admin',
                  evidence: divergenceNote.trim() || undefined,
                },
              ],
              updatedAt: now,
            }
          : item
      ),
      auditLogs: [
        pushAudit(
          prev,
          'Admin',
          divergenceFlag
            ? `Divergência sinalizada: ${op.referenceTitle}`
            : `Divergência resolvida: ${op.referenceTitle}`,
          divergenceNote.trim() || 'Registro de auditoria operacional.'
        ),
        ...prev.auditLogs,
      ],
    }));
    notify(
      divergenceFlag
        ? 'Divergência sinalizada para revisão do Seller (sem alterar configurações da loja).'
        : 'Sinalização de divergência encerrada.'
    );
    return { ok: true, message: 'Auditoria atualizada.' };
  }

  const [demoCommunityConfig, setDemoCommunityConfig] = useState<CommunityConfig>(
    DEFAULT_COMMUNITY_CONFIG
  );

  const communityConfig: CommunityConfig = demoMode
    ? demoCommunityConfig
    : production.communityConfig;

  async function saveCommunityConfig(input: {
    supportWhatsappUrl: string;
    supportLabel: string;
    groups: CommunityGroupConfig[];
  }): Promise<ActionResult> {
    if (!isAdmin) {
      const msg = 'Apenas administradores podem configurar os links da comunidade e suporte.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }

    if (demoMode) {
      const next: CommunityConfig = {
        id: 'community',
        supportWhatsappUrl: input.supportWhatsappUrl.trim(),
        supportLabel: input.supportLabel.trim() || DEFAULT_COMMUNITY_CONFIG.supportLabel,
        groups: input.groups.slice(0, 10),
        updatedByEmail: user?.email || 'admin@mansory.local',
        updatedAt: new Date().toISOString(),
      };
      setDemoCommunityConfig(next);
      notify('Links da comunidade atualizados no Modo Teste.');
      return { ok: true, message: 'Links da comunidade atualizados no Modo Teste.' };
    }

    try {
      await saveCommunityConfigDb({
        adminEmail: user?.email || '',
        supportWhatsappUrl: input.supportWhatsappUrl,
        supportLabel: input.supportLabel,
        groups: input.groups,
      });
      notify('Links dos grupos da comunidade e suporte salvos com sucesso.');
      return { ok: true, message: 'Links da comunidade salvos.' };
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar os links da comunidade.';
      notify(msg, 'error');
      return { ok: false, message: msg };
    }
  }

  const effectiveTotalCashAvailableBrl = Number(
    (effectiveState.walletVideosBrl + effectiveState.walletReferralsLivesBrl).toFixed(2)
  );

  const baseValue: CreatorRewardsContextValue = {
    state: effectiveState,
    isProductionLive,
    hasRealCreatorProfile,
    hasRealSellerStore,
    myRealStores,
    brandOnboardingDraft,
    clearBrandOnboardingDraft,
    activeCreator,
    activeCreatorScore,
    activeCreatorLevel,
    activeSellerStore,
    activeSellerPlan,
    totalCashAvailableBrl: effectiveTotalCashAvailableBrl,
    toast,
    clearToast,
    setMode,
    setActiveCreatorId,
    resetDemo,
    registerNewCreator,
    quickRegisterCreator,
    submitOfficialCreatorRegistration,
    completeCreatorOnboarding,
    quickRegisterBrand,
    submitOfficialBrandRegistration,
    completeBrandOnboarding,
    updateActiveCreatorProfile,
    toggleWhatsappGroup,
    addProductAngle,
    submitVideo,
    redeemCoupon,
    placeSampleBid,
    selectSampleAuctionWinners,
    redeemSample,
    submitLiveBoost,
    submitLiveBroadcast,
    contestScoreEvent,
    submitAppeal,
    createVideoCampaign,
    confirmProduct15Upgrade,
    updateProductMinScore,
    createCouponOffer,
    createSampleOpportunity,
    createLiveCampaign,
    respondLiveBoost,
    submitSellerReview,
    triageCreator,
    reviewHumanVideo,
    reviewVideoDetailed,
    validateLiveBroadcast,
    updateScoreWeights,
    updateScoreLevels,
    addAdminScoreEvent,
    resolveScoreContestation,
    resolveClawbackAppeal,
    resolveIpCluster,
    updateDailyTop3Config,
    closeDailyTop3,
    updateEconomyConfig,
    updateModalityBudgets,
    deleteCoupon,
    updateSampleStock,
    createCreatorChallenge,
    advanceReferralProgress,
    togglePayoutHold,
    undoAuditAction,
    setActiveSellerStoreId,
    changeSellerPlan,
    rechargeCampaignWallet,
    allocateCampaignWalletFunds,
    inviteMatchedCreator,
    updateStoreAgencySplit,
    updateMrrCohort,
    recordGrowthServiceFee,
    registerRealTikTokStore,
    updateRealTikTokStore,
    deleteRealTikTokStore,
    triageStore,
    importRealTikTokProduct,
    importProductsBatchFromFile,
    activateProductWithCampaign,
    toggleRealProductActive,
    deleteRealTikTokProduct,
    refreshRealTikTokCatalog,
    createCommissionCampaign,
    updateCommissionCampaign,
    createOfficialTikTokCoupon,
    updateOfficialTikTokCoupon,
    createSampleTikTokCampaign,
    updateSampleTikTokCampaign,
    recordSampleTikTokRequest,
    adminFlagOperationDivergence,
    communityConfig,
    saveCommunityConfig,
  };

  // Admin vendo outro criador/loja: só consulta (as gravações usam o login do admin e misturariam identidades).
  const viewingOtherCreator = Boolean(isProductionLive && isAdmin && user && activeCreator.id !== user.uid);
  const viewingOtherStore = Boolean(
    isProductionLive && isAdmin && user && activeSellerStore.ownerUid && activeSellerStore.ownerUid !== user.uid
  );
  const value = guardAdminView(
    baseValue as unknown as Record<string, unknown>,
    { creator: viewingOtherCreator, seller: viewingOtherStore },
    (message) => notify(message, 'info')
  ) as unknown as CreatorRewardsContextValue;

  return <CreatorRewardsContext.Provider value={value}>{children}</CreatorRewardsContext.Provider>;
}

export function useCreatorRewardsStore(): CreatorRewardsContextValue {
  const ctx = useContext(CreatorRewardsContext);
  if (!ctx) {
    throw new Error('useCreatorRewardsStore must be used inside CreatorRewardsProvider');
  }
  return ctx;
}
