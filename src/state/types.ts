export type AppMode = 'creator' | 'seller' | 'admin';

export type CreatorTier = 'Produtor IA' | 'Creator Afiliado' | 'Creator Verificado';
export type VerificationStatus = 'Em verificação pela equipe' | 'Aprovado' | 'Recusado';
export type StoreVerificationStatus =
  | 'Em verificação pela equipe'
  | 'Aprovada'
  | 'Recusada'
  | 'Suspensa';
export type ScoreLevelId = 'bronze' | 'prata' | 'ouro' | 'diamante';
export type SellerPlanId = 'starter' | 'standard' | 'pro' | 'enterprise';

export interface SellerPlanDefinition {
  id: SellerPlanId;
  name: string;
  tagline: string;
  monthlyPriceBrl: number | null; // null = Sob consulta
  maxProducts: number | null; // null = Ilimitado
  maxSimultaneousCampaigns: number | null;
  rechargeFeePct: number; // 5, 3, 1.5, 0
  rankingExposure: string;
  creatorRecruitment: string;
  scoreFilterAccess: string;
  aiCampaigns: string;
  liveCampaigns: string;
  reportsLevel: string;
  campaignManagement: string;
  supportLevel: string;
  highlights: string[];
  limitations: string[];
}

export interface StoreProfile {
  id: string;
  ownerUid?: string;
  name: string;
  category: string;
  planId: SellerPlanId;
  bannerImageUrl: string;
  description: string;
  productsCount: number;
  activeCampaignsCount: number;
  organicScore: number; // 0..100 (quality, commission, conversion, samples, satisfaction)
  avgCommissionPct: number;
  agencyFeePct: number; // Modelo C agency share authorized by seller & creator
  creatorNetCommissionPct: number;
  sampleStockTotal: number;
  walletBalanceBrl?: number;
  walletReservedBrl?: number;
  totalGmvBrl?: number;
  conversionRatePct: number;
  creatorSatisfaction: number; // 0..5
  acceptsAiVideos: boolean;
  acceptsLives: boolean;
  minScoreRequired: number;
  extraRewardsNote: string;
  isSponsoredHighlight: boolean;
  sponsoredPositionLabel?: string;
  onboardingPending?: boolean;
  verificationStatus?: StoreVerificationStatus;
  rejectionReason?: string;
  active?: boolean;
  reviewedByEmail?: string;
  reviewedAt?: string;
  contactName?: string;
  contactEmail?: string;
  contactWhatsapp?: string;
  cnpj?: string;
  tiktokShopUrl?: string;
  tiktokHandle?: string;
  isRealRegistered?: boolean;
  createdAt?: string;
  operationFocus?: string;
  operationObjectives?: string;
}

export interface CampaignWalletTransaction {
  id: string;
  storeId: string;
  storeName: string;
  type: 'recarga' | 'tarifa_recarga' | 'alocacao_campanha' | 'destaque_patrocinado' | 'estorno';
  grossAmountBrl: number;
  feeBrl: number;
  netRewardsAmountBrl: number;
  purpose: string;
  createdAt: string;
}

export interface AgencyRevenueLedgerEntry {
  id: string;
  source:
    | 'Assinatura Seller'
    | 'Comissão de Agência'
    | 'Gestão & Crescimento'
    | 'Tarifa de Recarga'
    | 'Destaque Patrocinado';
  amountBrl: number;
  description: string;
  createdAt: string;
}

export interface CreatorInviteRecord {
  id: string;
  creatorId: string;
  creatorName: string;
  productId: string;
  productName: string;
  matchScorePct: number;
  status: 'enviado' | 'aceito';
  createdAt: string;
}

export interface ScoreWeights {
  videoQuality: number;
  consistency: number;
  commercial: number;
  compliance: number;
  liveQuality: number;
}

export interface ScoreIndicators {
  videoQuality: number;
  consistency: number;
  commercial: number;
  compliance: number;
  liveQuality: number;
}

export interface ScoreLevelConfig {
  id: ScoreLevelId;
  name: string;
  minScore: number;
  maxScore: number;
  benefitsSummary: string;
}

export interface ScoreEvent {
  id: string;
  creatorId: string;
  creatorName: string;
  indicatorKey: keyof ScoreIndicators;
  delta: number;
  reason: string;
  source: 'video' | 'live' | 'strike' | 'seller_review' | 'admin';
  createdAt: string;
  contestationStatus: 'none' | 'pendente' | 'deferida' | 'mantida';
  contestationReason?: string;
}

export interface SellerReview {
  id: string;
  creatorId: string;
  sellerName: string;
  stars: 1 | 2 | 3 | 4 | 5;
  comment: string;
  campaignTitle: string;
  createdAt: string;
}

export interface CreatorRecord {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  cpf: string;
  uf: string;
  city?: string;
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
  whatsappOptIn: boolean;
  referralCode: string;
  referredByCode?: string;
  tier: CreatorTier;
  verificationStatus: VerificationStatus;
  rejectionReason?: string;
  strikes: number;
  deviceFingerprint: string;
  availableForSamples: boolean;
  hasLiveHistory: boolean;
  liveCount: number;
  validVideosTotal: number;
  samplesAcceptedCount?: number;
  samplesCompletedCount?: number;
  gmvTotalBrl: number;
  /** Transmissões ao Vivo liberadas pelo admin para este criador (creators.live_access). */
  liveAccess?: boolean;
  /** Endereço completo (PII: só dono e admin). */
  address?: import('../lib/address.ts').PostalAddress | null;
  campaignCompliancePct: number;
  dailyVideosToday: number;
  dailyPointsToday: number;
  scoreIndicators: ScoreIndicators;
  sellerReviews: SellerReview[];
  avatarUrl?: string;
  onboardingPending?: boolean;
  onboardingFocus?: string;
  onboardingObjectives?: string;
  createdAt: string;
}

export interface CreativeAngle {
  id: string;
  angleTitle: string;
  hook3s: string;
  script916: string;
  aiVideoPrompt: string;
  isAiGenerated?: boolean;
}


export interface CampaignCreatorFilterRules {
  allowedUfs: string[];
  cityQuery?: string;
  minScore: number;
  minVideosPosted: number;
  minSamplesAccepted: number;
  requireAvailableForSamples: boolean;
  requireLiveHistory: boolean;
  minFollowers: number;
}

export interface ProductItem {
  id: string;
  storeId?: string;
  ownerUid?: string;
  tiktokProductId?: string;
  tiktokShopUrl?: string;
  canonicalUrl?: string;
  name: string;
  category: string;
  sellerName: string;
  priceBrl: number;
  imageUrl: string;
  affiliateLink: string;
  description?: string;
  dailyLimit: number;
  todayCount: number;
  validVideosCount: number;
  targetValidVideos: number;
  baseCommissionPct: number;
  elevatedCommissionPct: number;
  agencyCommissionPct?: number;
  upgraded15Confirmed: boolean;
  minScoreRequired: number;
  acceptsAiVideos?: boolean;
  acceptsLives?: boolean;
  samplesAvailable?: number;
  extraBonusNote?: string;
  active: boolean;
  awaitingCampaign?: boolean;
  creatorFilterRules?: CampaignCreatorFilterRules;
  isRealImported?: boolean;
  extractionStatus?: 'extracted' | 'partial' | 'captcha_protected' | 'manual';
  createdAt?: string;
  angles: CreativeAngle[];
}

export interface QualityBreakdown {
  originality: number; // /25
  visual: number; // /20
  productPresentation: number; // /20
  script: number; // /15
  audioCaptions: number; // /10
  commercialStructure: number; // /10
}

export interface VideoSubmission {
  id: string;
  creatorId: string;
  creatorName: string;
  productId: string;
  productName: string;
  tiktokUrl: string;
  fileName: string;
  qualityScore: number;
  breakdown: QualityBreakdown;
  status: 'aprovado' | 'revisao_humana' | 'reprovado' | 'strike';
  creditsAwarded: number;
  dailyPointsAwarded: number;
  pHashAlert: boolean;
  feedback: string;
  createdAt: string;
}

export interface CouponOffer {
  id: string;
  sellerName: string;
  title: string;
  discountBrl: number;
  costCC: number;
  quotaRemaining: number;
  validUntil: string;
  eligibleProducts: string;
  rules: string;
  creatorFilterRules?: CampaignCreatorFilterRules;
}

export interface RedeemedCoupon {
  id: string;
  couponId: string;
  title: string;
  code: string;
  discountBrl: number;
  costCC: number;
  redeemedAt: string;
}

export interface SampleBid {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorScore: number;
  campaignHistoryPct: number;
  productMatchPct: number;
  bidCC: number;
  totalWeightedScore: number;
  status: 'ativa' | 'selecionada' | 'devolvida';
  createdAt: string;
}

export interface SampleOpportunity {
  id: string;
  mode: 'auction' | 'full_redemption';
  productName: string;
  sellerName: string;
  category: string;
  imageUrl: string;
  referenceValueBrl: number;
  costOrMinBidCC: number;
  shippingBrl: number;
  shippingSlaDays: number;
  unitsTotal: number;
  unitsRemaining: number;
  maxPerCreator: number;
  minScoreRequired: number;
  rules: string;
  creatorFilterRules?: CampaignCreatorFilterRules;
  status: 'aberta' | 'encerrada';
  bids: SampleBid[];
}

export interface SampleOrder {
  id: string;
  opportunityId: string;
  productName: string;
  mode: 'auction' | 'full_redemption' | 'flexible_slider';
  ccSpent: number;
  discountAppliedBrl: number;
  cashPaidBrl: number;
  shippingBrl: number;
  status: 'aguardando_envio' | 'enviado';
  createdAt: string;
}

export interface LiveBoostRequest {
  id: string;
  creatorId: string;
  creatorName: string;
  format:
    | 'Amostra grátis para LIVE'
    | 'Cupom exclusivo'
    | 'Subsídio parcial do produto'
    | 'Apoio de produção';
  plannedLives: 2 | 4 | 8 | 12;
  durationMinutes: number;
  scheduleText: string;
  estimatedAudience: number;
  pastLiveLinks: string;
  portfolioUrl: string;
  sponsor: 'Seller' | 'Plataforma' | 'Seller + Plataforma';
  allocatedBudgetBrl: number;
  status: 'pendente' | 'aprovada' | 'contraproposta' | 'recusada';
  counterNote?: string;
  createdAt: string;
}

export interface LiveCampaign {
  id: string;
  title: string;
  sellerName: string;
  productName: string;
  sponsor: 'Seller' | 'Plataforma' | 'Seller + Plataforma';
  subsidyPct: number;
  commissionPct: number;
  completionBonusCC: number;
  cashBonusBrl: number;
  targetLives: number;
  minScoreRequired: number;
  active: boolean;
  awaitingCampaign?: boolean;
  creatorFilterRules?: CampaignCreatorFilterRules;
}

export interface LiveBroadcast {
  id: string;
  creatorId: string;
  creatorName: string;
  campaignId: string;
  campaignTitle: string;
  liveUrl: string;
  durationMinutes: number;
  peakViewers: number;
  estimatedGmvBrl: number;
  notes: string;
  status: 'pendente' | 'validada' | 'recusada';
  ccAwarded: number;
  dailyPointsAwarded: number;
  createdAt: string;
}

export interface DailyTop3Config {
  firstPlaceBrl: number;
  secondPlaceBrl: number;
  thirdPlaceBrl: number;
  pointsVideoApproved: number;
  pointsExceptionalQuality: number;
  pointsCampaignCompleted: number;
  pointsLiveValid: number;
  pointsCommercialGoal: number;
  dailyBudgetBrl: number;
  timezone: string;
}

export interface DailyClosureRecord {
  id: string;
  dateLabel: string;
  closedAt: string;
  winners: Array<{
    position: 1 | 2 | 3;
    creatorId: string;
    creatorName: string;
    dailyVideos?: number;
    dailyPoints: number;
    prizeBrl: number;
  }>;
  totalPaidBrl: number;
}

export interface CreatorChallenge {
  id: string;
  title: string;
  description: string;
  period: 'diario' | 'semanal';
  metricLabel: string;
  currentProgress: number;
  targetProgress: number;
  rewardType: 'CC' | 'BRL';
  rewardAmount: number;
  sponsor: string;
  status: 'em_andamento' | 'concluido';
}

export interface CreditTransaction {
  id: string;
  type:
    | 'video'
    | 'live'
    | 'missao'
    | 'indicacao'
    | 'cupom'
    | 'leilao_reserva'
    | 'leilao_devolucao'
    | 'resgate_amostra'
    | 'ajuste';
  amountCC: number;
  description: string;
  originSource: string;
  budgetSponsor: string;
  balanceAfterCC?: number;
  idempotencyKey?: string;
  status: 'creditado' | 'reservado' | 'devolvido' | 'resgatado' | 'estornado';
  createdAt: string;
}

export interface CashTransaction {
  id: string;
  origin:
    | 'Daily Top 3'
    | 'Indicações & Lives'
    | 'Comissões TikTok Shop'
    | 'Desafio / Bônus'
    | 'Clawback';
  amountBrl: number;
  description: string;
  status: 'creditado' | 'solicitado' | 'pago' | 'estornado';
  createdAt: string;
}

export interface ReferralMission {
  id: string;
  title: string;
  completed: boolean;
  progressLabel: string;
}

export interface ReferralItem {
  id: string;
  referrerCreatorId?: string;
  referredCreatorId?: string;
  referredName: string;
  referredHandle: string;
  verificationStatus: VerificationStatus;
  triagePassed: boolean;
  validVideosCount: number;
  targetVideosCount: number;
  missions: ReferralMission[];
  rewardCC: number;
  invitedRewardCC: number;
  cashBonusBrl: number;
  released: boolean;
  createdAt: string;
}

export interface IpFraudCluster {
  id: string;
  ipRange: string;
  deviceHash: string;
  accountsInvolved: string[];
  riskReason: string;
  status: 'aberto' | 'bloqueado' | 'descartado';
  detectedAt: string;
}

export interface ClawbackAppeal {
  id: string;
  creatorId: string;
  creatorName: string;
  type: 'Clawback' | 'Strike';
  amountBrlOrPoints: string;
  reason: string;
  creatorArgument: string;
  slaDeadline: string;
  status: 'pendente' | 'deferido' | 'indeferido';
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actor: 'Admin' | 'Seller';
  action: string;
  details: string;
  createdAt: string;
  undoPayload?: {
    kind: string;
    snapshot: string;
  };
}

export interface EconomyConfig {
  ccTier1Video: number; // Faixa 1 (1–9 vídeos)
  ccTier2Video: number; // Faixa 2 (10–19 vídeos)
  ccTier3Video: number; // Faixa 3 (20+ vídeos)
  ccPerApprovedVideo: number;
  ccPerExceptionalBonus: number;
  ccPerValidLive: number;
  ccPerReferralCompleted: number;
  ccPerReferralInvitedBonus: number;
  referralMinValidVideos: number;
  liveMilestoneBonus2CC: number;
  liveMilestoneBonus4CC: number;
  liveMilestoneBonus8CC: number;
  allowOptionalCashConversion: boolean;
  ccToBrlRateForCash: number;
  minCreditsForCash: number;
}

export interface ModalityBudgets {
  couponsBrl: number;
  sampleAuctionBrl: number;
  sampleRedemptionBrl: number;
  dailyTop3Brl: number;
  challengesBrl: number;
  livesBrl: number;
}

export interface MrrCohortCounts {
  starterStores: number;
  standardStores: number;
  proStores: number;
  enterpriseStores: number;
  enterpriseMonthlyBrl: number;
}

export type CommissionInternalStatus =
  | 'Rascunho'
  | 'Aguardando configuração no TikTok'
  | 'Link recebido'
  | 'Convite enviado'
  | 'Aguardando aceite do Creator'
  | 'Comissão confirmada'
  | 'Expirada'
  | 'Cancelada'
  | 'Erro de validação';

export type CommissionExternalStatusConfirmed =
  | 'Não configurado no TikTok'
  | 'Configuração pendente de confirmação'
  | 'Colaboração ativa e comissão confirmada'
  | 'Expirada no TikTok'
  | 'Cancelada no TikTok'
  | 'Divergência detectada';

export type OfficialCouponInternalStatus =
  | 'Rascunho'
  | 'Aguardando configuração no TikTok'
  | 'Link recebido'
  | 'Disponível para Creators'
  | 'Expirado'
  | 'Cancelado'
  | 'Erro de validação';

export type OfficialCouponExternalStatusConfirmed =
  | 'Não confirmado no TikTok'
  | 'Cupom confirmado no TikTok Shop'
  | 'Expirado no TikTok'
  | 'Cancelado no TikTok'
  | 'Divergência detectada';

export type SampleCampaignInternalStatus =
  | 'Rascunho'
  | 'Aguardando configuração no TikTok'
  | 'Link recebido'
  | 'Disponível para solicitação no TikTok'
  | 'Encerrada'
  | 'Cancelada'
  | 'Erro de validação';

export type SampleCampaignExternalStatusConfirmed =
  | 'Não configurado no TikTok'
  | 'Free Samples habilitado e confirmado'
  | 'Esgotada no TikTok'
  | 'Cancelada no TikTok'
  | 'Divergência detectada';

export type SampleRequestTrackingStatus =
  | 'amostra_solicitada'
  | 'amostra_aprovada'
  | 'amostra_recusada'
  | 'aguardando_envio'
  | 'enviada'
  | 'concluida';

export type ExternalOperationType = 'comissao' | 'cupom' | 'amostra' | 'pedido_amostra';
export type ExternalConfirmationSource = 'pending' | 'seller_manual' | 'tiktok_official_api' | 'mansory_agent';

export interface ExternalOperationHistoryItem {
  timestamp: string;
  actor: string;
  actorRole: 'Seller' | 'Admin' | 'Sistema';
  action: string;
  fromInternal?: string;
  toInternal?: string;
  fromExternal?: string;
  toExternal?: string;
  evidence?: string;
}

export interface CommissionCampaign {
  id: string;
  operationId: string;
  storeId: string;
  storeName: string;
  ownerUid?: string;
  productId: string;
  productName: string;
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
  creatorFilterRules?: CampaignCreatorFilterRules;
  officialLink: string;
  externalId?: string;
  internalStatus: CommissionInternalStatus;
  externalStatusConfirmed: CommissionExternalStatusConfirmed;
  confirmedBy?: string;
  confirmedAt?: string;
  confirmationEvidence?: string;
  confirmationSource: ExternalConfirmationSource;
  creatorVisible: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OfficialTikTokCoupon {
  id: string;
  operationId: string;
  storeId: string;
  storeName: string;
  ownerUid?: string;
  couponName: string;
  eligibleProducts: string;
  discountType: 'percentual' | 'valor_fixo';
  discountValue: number;
  minPurchaseBrl: number;
  availableQuantity: number;
  validUntil: string;
  officialLink: string;
  couponCodeRef?: string;
  externalId?: string;
  internalStatus: OfficialCouponInternalStatus;
  externalStatusConfirmed: OfficialCouponExternalStatusConfirmed;
  confirmedBy?: string;
  confirmedAt?: string;
  confirmationEvidence?: string;
  creatorVisible: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SampleTikTokRequestTrack {
  requestId: string;
  operationId?: string;
  creatorId: string;
  creatorName: string;
  externalOrderId?: string;
  status: SampleRequestTrackingStatus;
  trackingRef?: string;
  confirmedBy: string;
  confirmedAt: string;
  evidence: string;
  updatedAt: string;
}

export interface SampleTikTokCampaign {
  id: string;
  operationId: string;
  storeId: string;
  storeName: string;
  ownerUid?: string;
  productId: string;
  productName: string;
  productImageUrl?: string;
  productDescription?: string;
  commissionPct: number;
  sampleQuantity: number;
  eligibleCreatorsScope: string;
  minScoreRequired: number;
  deadline: string;
  rules: string;
  creatorFilterRules?: CampaignCreatorFilterRules;
  collaborationMode: 'Open Collaboration' | 'Target Collaboration';
  approvalMode: 'manual' | 'automatic';
  officialLink: string;
  externalId?: string;
  internalStatus: SampleCampaignInternalStatus;
  externalStatusConfirmed: SampleCampaignExternalStatusConfirmed;
  confirmedBy?: string;
  confirmedAt?: string;
  confirmationEvidence?: string;
  requests: SampleTikTokRequestTrack[];
  creatorVisible: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalTikTokOperation {
  id: string;
  externalId?: string;
  storeId: string;
  storeName: string;
  ownerUid?: string;
  productId?: string;
  productName?: string;
  creatorId?: string;
  creatorName?: string;
  operationType: ExternalOperationType;
  referenceId: string;
  referenceTitle: string;
  officialLink: string;
  internalStatus: string;
  externalStatusConfirmed: string;
  divergenceFlag: boolean;
  divergenceNote?: string;
  confirmedBy?: string;
  confirmationEvidence?: string;
  confirmationSource: ExternalConfirmationSource;
  creatorVisible: boolean;
  history: ExternalOperationHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  mode: AppMode;
  activeCreatorId: string;
  activeSellerStoreId: string;
  sellerPlans: SellerPlanDefinition[];
  stores: StoreProfile[];
  campaignWalletBalanceBrl: number;
  campaignWalletReservedBrl: number;
  campaignWalletTransactions: CampaignWalletTransaction[];
  agencyRevenueLedger: AgencyRevenueLedgerEntry[];
  mrrCohort: MrrCohortCounts;
  creatorInvites: CreatorInviteRecord[];
  creators: CreatorRecord[];
  products: ProductItem[];
  videos: VideoSubmission[];
  coupons: CouponOffer[];
  redeemedCoupons: RedeemedCoupon[];
  sampleOpportunities: SampleOpportunity[];
  sampleOrders: SampleOrder[];
  commissionCampaigns: CommissionCampaign[];
  officialCoupons: OfficialTikTokCoupon[];
  sampleCampaigns: SampleTikTokCampaign[];
  externalOperations: ExternalTikTokOperation[];
  liveBoosts: LiveBoostRequest[];
  liveCampaigns: LiveCampaign[];
  liveBroadcasts: LiveBroadcast[];
  challenges: CreatorChallenge[];
  dailyTop3Config: DailyTop3Config;
  dailyClosures: DailyClosureRecord[];
  economyConfig: EconomyConfig;
  modalityBudgets: ModalityBudgets;
  scoreWeights: ScoreWeights;
  scoreLevels: ScoreLevelConfig[];
  scoreEvents: ScoreEvent[];
  creditBalanceCC: number;
  creditTransactions: CreditTransaction[];
  walletVideosBrl: number;
  walletReferralsLivesBrl: number;
  walletEstimatedCommissionsBrl: number;
  cashTransactions: CashTransaction[];
  payoutHoldCreatorIds: string[];
  referrals: ReferralItem[];
  whatsappGroupsJoined: string[];
  ipClusters: IpFraudCluster[];
  clawbackAppeals: ClawbackAppeal[];
  auditLogs: AuditLogEntry[];
}

export interface CommunityGroupConfig {
  id: string;
  title: string;
  description: string;
  url: string;
  active: boolean;
  awaitingCampaign?: boolean;
  creatorFilterRules?: CampaignCreatorFilterRules;
}

export interface CommunityConfig {
  id: 'community';
  supportWhatsappUrl: string;
  supportLabel: string;
  groups: CommunityGroupConfig[];
  updatedByEmail?: string;
  updatedAt?: string;
}

