import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  sendEmailVerification,
  linkWithCredential,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { translateFirebaseAuthError, validateAdminPassword } from '../lib/firebasePasswordErrors.ts';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAdminUser,
  OperationType,
} from '../lib/firebase.ts';
import {
  DEFAULT_COMMUNITY_CONFIG,
  FirestoreAdminAuditLog,
  FirestoreCreatorScore,
  FirestoreCreatorWallet,
  FirestoreStorePrivateContact,
  FirestoreWalletTx,
  timestampToIso,
} from '../lib/firebaseProductionService.ts';
import { DASHBOARD_MEDIA, resolveDashboardMediaUrl } from '../lib/dashboardMedia.ts';
import { trackEvent } from '../lib/analytics.ts';
import { watchMyAccountStatus, type AccountStatusRecord } from '../lib/accountAdmin.ts';
import {
  CommissionCampaign,
  CommissionExternalStatusConfirmed,
  CommissionInternalStatus,
  CommunityConfig,
  CommunityGroupConfig,
  CreatorRecord,
  CreatorTier,
  ExternalConfirmationSource,
  ExternalOperationHistoryItem,
  ExternalOperationType,
  ExternalTikTokOperation,
  OfficialCouponExternalStatusConfirmed,
  OfficialCouponInternalStatus,
  OfficialTikTokCoupon,
  ProductItem,
  SampleCampaignExternalStatusConfirmed,
  SampleCampaignInternalStatus,
  SampleTikTokCampaign,
  SampleTikTokRequestTrack,
  ScoreEvent,
  ScoreIndicators,
  ScoreLevelId,
  SellerPlanId,
  StoreProfile,
  StoreVerificationStatus,
  VerificationStatus,
  VideoSubmission,
} from './types.ts';

export interface FirebaseProductionData {
  loading: boolean;
  creators: CreatorRecord[];
  myCreatorProfile: CreatorRecord | null;
  myPrivateContact: {
    email: string;
    whatsapp: string;
    cpf: string;
    uf: string;
    pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
    pixKey?: string;
  } | null;
  stores: StoreProfile[];
  myStores: StoreProfile[];
  myStorePrivateContacts: Record<string, FirestoreStorePrivateContact>;
  products: ProductItem[];
  videos: VideoSubmission[];
  scoresByUid: Record<string, FirestoreCreatorScore>;
  walletsByUid: Record<string, FirestoreCreatorWallet>;
  scoreEvents: ScoreEvent[];
  walletTransactions: FirestoreWalletTx[];
  auditLogs: FirestoreAdminAuditLog[];
  commissionCampaigns: CommissionCampaign[];
  officialCoupons: OfficialTikTokCoupon[];
  sampleCampaigns: SampleTikTokCampaign[];
  externalOperations: ExternalTikTokOperation[];
  communityConfig: CommunityConfig;
}

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string;
  isAdmin: boolean;
  adminEmail: string;
  demoMode: boolean;
  setDemoMode: (next: boolean) => void;
  signInWithGoogle: () => Promise<User | null>;
  /** E-mail + password sign-in (password must have been linked to the account first). */
  signInWithPassword: (email: string, password: string) => Promise<{ ok: boolean; message: string }>;
  /** Adds a password to the signed-in (Google) account so it can also sign in with e-mail + password. */
  linkPassword: (password: string) => Promise<{ ok: boolean; message: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  /** First access without Google: creates an e-mail/password account and sends the confirmation e-mail. */
  createPasswordAccount: (email: string, password: string) => Promise<{ ok: boolean; message: string }>;
  /** Reloads the user (e.g. after clicking the e-mail confirmation link). */
  refreshUser: () => Promise<void>;
  hasPasswordLinked: boolean;
  logout: () => Promise<void>;
  production: FirebaseProductionData;
  /** Admin-revoked account (accountStatus/{uid}.status == 'blocked'). */
  accountBlocked: boolean;
  accountBlockReason: string;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

const EMPTY_INDICATORS: ScoreIndicators = {
  videoQuality: 50,
  consistency: 50,
  commercial: 50,
  compliance: 100,
  liveQuality: 50,
};

function mapFirestoreCreator(
  id: string,
  d: Record<string, unknown>,
  score?: FirestoreCreatorScore,
  priv?: {
    email: string;
    whatsapp: string;
    cpf: string;
    uf: string;
    pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
    pixKey?: string;
  } | null
): CreatorRecord {
  const indicators: ScoreIndicators = score
    ? {
        videoQuality: score.videoQuality,
        consistency: score.consistency,
        commercial: score.commercial,
        compliance: score.compliance,
        liveQuality: score.liveQuality,
      }
    : EMPTY_INDICATORS;

  return {
    id,
    name: String(d.name || 'Criador Mansory'),
    email: priv?.email || '',
    whatsapp: priv?.whatsapp || '',
    cpf: priv?.cpf || '',
    uf: priv?.uf || 'SP',
    pixType: priv?.pixType || 'CPF',
    pixKey: priv?.pixKey || '',
    tiktokHandle: String(d.tiktokHandle || '@criador'),
    tiktokUrl: String(d.tiktokUrl || ''),
    followers: Number(d.followers || 0),
    sampleVideoLinks: Array.isArray(d.sampleVideoLinks) ? d.sampleVideoLinks.map(String) : [],
    inTiktokShop: Boolean(d.inTiktokShop ?? true),
    hasAffiliateAccess: Boolean(d.hasAffiliateAccess ?? false),
    proofFileName: String(d.proofFileName || ''),
    aiTools: Array.isArray(d.aiTools) ? d.aiTools.map(String) : [],
    niches: Array.isArray(d.niches) ? d.niches.map(String) : [],
    portfolioUrl: String(d.portfolioUrl || ''),
    whatsappOptIn: Boolean(d.whatsappOptIn),
    referralCode: String(d.referralCode || ''),
    referredByCode: d.referredByCode ? String(d.referredByCode) : undefined,
    tier: (d.tier as CreatorTier) || 'Produtor IA',
    verificationStatus:
      (d.verificationStatus as VerificationStatus) || 'Em verificação pela equipe',
    rejectionReason: d.rejectionReason ? String(d.rejectionReason) : undefined,
    strikes: Number(d.strikes || 0),
    deviceFingerprint: 'firebase-auth',
    availableForSamples: Boolean(d.availableForSamples ?? true),
    hasLiveHistory: false,
    liveCount: 0,
    validVideosTotal: Number(d.validVideosTotal || 0),
    gmvTotalBrl: Number(d.gmvTotalBrl || 0),
    campaignCompliancePct: indicators.compliance,
    dailyVideosToday: Number(d.dailyVideosToday || 0),
    dailyPointsToday: Number(d.dailyPointsToday || 0),
    scoreIndicators: indicators,
    sellerReviews: [],
    onboardingPending: Boolean(d.onboardingPending),
    onboardingFocus: d.onboardingFocus ? String(d.onboardingFocus) : undefined,
    onboardingObjectives: d.onboardingObjectives ? String(d.onboardingObjectives) : undefined,
    createdAt: timestampToIso(d.createdAt),
  };
}

function upgradeLegacyAssetUrl(raw: string, fallback: string): string {
  return resolveDashboardMediaUrl(raw, fallback);
}

function mapFirestoreStore(
  id: string,
  d: Record<string, unknown>,
  productCount: number,
  priv?: FirestoreStorePrivateContact
): StoreProfile {
  const verificationStatus =
    (d.verificationStatus as StoreVerificationStatus) || 'Em verificação pela equipe';
  const avgPct = Number(d.avgCommissionPct ?? 15);
  const agencyPct = Number(d.agencyFeePct ?? 3);
  const creatorNetPct = Number(
    d.creatorNetCommissionPct ?? Math.max(0, Number((avgPct - agencyPct).toFixed(1)))
  );
  const isSponsored = Boolean(d.isSponsoredHighlight);

  return {
    id,
    ownerUid: String(d.ownerUid || ''),
    name: String(d.name || 'Loja TikTok Shop'),
    tiktokHandle: d.tiktokHandle ? String(d.tiktokHandle) : undefined,
    category: String(d.category || 'Beleza & Skincare'),
    planId: (d.planId as SellerPlanId) || 'starter',
    bannerImageUrl: upgradeLegacyAssetUrl(
      String(d.bannerImageUrl || ''),
      DASHBOARD_MEDIA.storeBeauty
    ),
    description: String(d.description || 'Loja oficial cadastrada no TikTok Shop.'),
    productsCount: productCount,
    activeCampaignsCount: productCount,
    organicScore: verificationStatus === 'Aprovada' ? 85 : 70,
    avgCommissionPct: avgPct,
    agencyFeePct: agencyPct,
    creatorNetCommissionPct: creatorNetPct,
    sampleStockTotal: Number(d.sampleStockTotal ?? 0),
    conversionRatePct: 0,
    creatorSatisfaction: 5,
    acceptsAiVideos: Boolean(d.acceptsAiVideos ?? true),
    acceptsLives: Boolean(d.acceptsLives ?? true),
    minScoreRequired: Number(d.minScoreRequired ?? 0),
    extraRewardsNote:
      verificationStatus === 'Aprovada'
        ? 'Loja verificada e aprovada pela equipe Mansory.'
        : 'Loja em verificação de CNPJ e cadastro pela equipe Mansory.',
    isSponsoredHighlight: isSponsored,
    sponsoredPositionLabel: isSponsored ? 'Destaque Patrocinado · Publicidade' : undefined,
    onboardingPending: false,
    verificationStatus,
    rejectionReason: d.rejectionReason ? String(d.rejectionReason) : undefined,
    active: Boolean(d.active),
    reviewedByEmail: d.reviewedByEmail ? String(d.reviewedByEmail) : undefined,
    reviewedAt: d.reviewedAt ? timestampToIso(d.reviewedAt) : undefined,
    contactName: priv?.contactName,
    contactEmail: priv?.contactEmail,
    contactWhatsapp: priv?.contactWhatsapp,
    cnpj: priv?.cnpj,
    tiktokShopUrl: d.tiktokShopUrl ? String(d.tiktokShopUrl) : undefined,
    isRealRegistered: true,
    createdAt: timestampToIso(d.createdAt),
    operationFocus: d.operationFocus ? String(d.operationFocus) : undefined,
    operationObjectives: d.operationObjectives ? String(d.operationObjectives) : undefined,
  };
}

function mapFirestoreProduct(id: string, d: Record<string, unknown>): ProductItem {
  const tiktokUrl = String(d.tiktokShopUrl || d.affiliateLink || '');
  return {
    id,
    storeId: String(d.storeId || ''),
    ownerUid: String(d.ownerUid || ''),
    tiktokProductId: d.tiktokProductId ? String(d.tiktokProductId) : undefined,
    tiktokShopUrl: tiktokUrl,
    canonicalUrl: d.canonicalUrl ? String(d.canonicalUrl) : tiktokUrl,
    name: String(d.name || 'Produto TikTok Shop'),
    category: String(d.category || 'Beleza & Skincare'),
    sellerName: String(d.sellerName || 'Loja Oficial'),
    priceBrl: Number(d.priceBrl ?? 0),
    imageUrl: upgradeLegacyAssetUrl(
      String(d.imageUrl || ''),
      DASHBOARD_MEDIA.productSerum
    ),
    affiliateLink: String(d.affiliateLink || tiktokUrl),
    description: d.description ? String(d.description) : undefined,
    dailyLimit: Number(d.dailyLimit ?? 3),
    todayCount: 0,
    validVideosCount: Number(d.validVideosCount ?? 0),
    targetValidVideos: Number(d.targetValidVideos ?? 15),
    baseCommissionPct: Number(d.baseCommissionPct ?? 10),
    elevatedCommissionPct: Number(d.elevatedCommissionPct ?? 15),
    upgraded15Confirmed: Boolean(d.upgraded15Confirmed),
    minScoreRequired: Number(d.minScoreRequired ?? 0),
    acceptsAiVideos: Boolean(d.acceptsAiVideos ?? true),
    acceptsLives: Boolean(d.acceptsLives ?? true),
    samplesAvailable: Number(d.samplesAvailable ?? 0),
    active: Boolean(d.active ?? true),
    isRealImported: true,
    extractionStatus:
      (d.extractionStatus as ProductItem['extractionStatus']) || 'manual',
    createdAt: timestampToIso(d.createdAt),
    angles: [],
  };
}

function mapFirestoreHistory(raw: unknown): ExternalOperationHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const r = (item || {}) as Record<string, unknown>;
    return {
      timestamp: String(r.timestamp || ''),
      actor: String(r.actor || 'Seller'),
      actorRole: (r.actorRole as ExternalOperationHistoryItem['actorRole']) || 'Seller',
      action: String(r.action || ''),
      fromInternal: r.fromInternal ? String(r.fromInternal) : undefined,
      toInternal: r.toInternal ? String(r.toInternal) : undefined,
      fromExternal: r.fromExternal ? String(r.fromExternal) : undefined,
      toExternal: r.toExternal ? String(r.toExternal) : undefined,
      evidence: r.evidence ? String(r.evidence) : undefined,
    };
  });
}

function mapFirestoreCommissionCampaign(
  id: string,
  d: Record<string, unknown>
): CommissionCampaign {
  return {
    id,
    operationId: String(d.operationId || ''),
    storeId: String(d.storeId || ''),
    storeName: String(d.storeName || ''),
    ownerUid: String(d.ownerUid || ''),
    productId: String(d.productId || ''),
    productName: String(d.productName || ''),
    campaignName: String(d.campaignName || ''),
    collaborationMode:
      (d.collaborationMode as CommissionCampaign['collaborationMode']) || 'Target Collaboration',
    targetScope: (d.targetScope as CommissionCampaign['targetScope']) || 'specific_creators',
    targetCreatorIds: Array.isArray(d.targetCreatorIds) ? d.targetCreatorIds.map(String) : [],
    targetCreatorNames: Array.isArray(d.targetCreatorNames)
      ? d.targetCreatorNames.map(String)
      : [],
    currentCommissionPct: Number(d.currentCommissionPct ?? 10),
    desiredCommissionPct: Number(d.desiredCommissionPct ?? 15),
    startDate: String(d.startDate || ''),
    endDate: String(d.endDate || ''),
    commercialRules: String(d.commercialRules || ''),
    officialLink: String(d.officialLink || ''),
    externalId: String(d.externalId || ''),
    internalStatus:
      (d.internalStatus as CommissionInternalStatus) || 'Aguardando configuração no TikTok',
    externalStatusConfirmed:
      (d.externalStatusConfirmed as CommissionExternalStatusConfirmed) ||
      'Não configurado no TikTok',
    confirmedBy: String(d.confirmedBy || ''),
    confirmedAt: String(d.confirmedAt || ''),
    confirmationEvidence: String(d.confirmationEvidence || ''),
    confirmationSource: (d.confirmationSource as ExternalConfirmationSource) || 'pending',
    creatorVisible: Boolean(d.creatorVisible),
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

function mapFirestoreOfficialCoupon(
  id: string,
  d: Record<string, unknown>
): OfficialTikTokCoupon {
  return {
    id,
    operationId: String(d.operationId || ''),
    storeId: String(d.storeId || ''),
    storeName: String(d.storeName || ''),
    ownerUid: String(d.ownerUid || ''),
    couponName: String(d.couponName || ''),
    eligibleProducts: String(d.eligibleProducts || ''),
    discountType: (d.discountType as OfficialTikTokCoupon['discountType']) || 'percentual',
    discountValue: Number(d.discountValue ?? 0),
    minPurchaseBrl: Number(d.minPurchaseBrl ?? 0),
    availableQuantity: Number(d.availableQuantity ?? 0),
    validUntil: String(d.validUntil || ''),
    officialLink: String(d.officialLink || ''),
    couponCodeRef: d.couponCodeRef ? String(d.couponCodeRef) : undefined,
    externalId: String(d.externalId || ''),
    internalStatus:
      (d.internalStatus as OfficialCouponInternalStatus) || 'Aguardando configuração no TikTok',
    externalStatusConfirmed:
      (d.externalStatusConfirmed as OfficialCouponExternalStatusConfirmed) ||
      'Não confirmado no TikTok',
    confirmedBy: String(d.confirmedBy || ''),
    confirmedAt: String(d.confirmedAt || ''),
    confirmationEvidence: String(d.confirmationEvidence || ''),
    creatorVisible: Boolean(d.creatorVisible),
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

function mapFirestoreSampleCampaign(
  id: string,
  d: Record<string, unknown>
): SampleTikTokCampaign {
  const requests: SampleTikTokRequestTrack[] = Array.isArray(d.requests)
    ? d.requests.map((raw) => {
        const r = (raw || {}) as Record<string, unknown>;
        return {
          requestId: String(r.requestId || ''),
          operationId: String(r.operationId || ''),
          creatorId: String(r.creatorId || ''),
          creatorName: String(r.creatorName || ''),
          externalOrderId: String(r.externalOrderId || ''),
          status: (r.status as SampleTikTokRequestTrack['status']) || 'amostra_solicitada',
          trackingRef: r.trackingRef ? String(r.trackingRef) : undefined,
          confirmedBy: String(r.confirmedBy || ''),
          confirmedAt: String(r.confirmedAt || ''),
          evidence: String(r.evidence || ''),
          updatedAt: String(r.updatedAt || ''),
        };
      })
    : [];

  return {
    id,
    operationId: String(d.operationId || ''),
    storeId: String(d.storeId || ''),
    storeName: String(d.storeName || ''),
    ownerUid: String(d.ownerUid || ''),
    productId: String(d.productId || ''),
    productName: String(d.productName || ''),
    productImageUrl: upgradeLegacyAssetUrl(
      String(d.productImageUrl || ''),
      DASHBOARD_MEDIA.productBbCream
    ),
    productDescription: String(d.productDescription || ''),
    commissionPct: Number(d.commissionPct ?? 10),
    sampleQuantity: Number(d.sampleQuantity ?? 0),
    eligibleCreatorsScope: String(d.eligibleCreatorsScope || ''),
    minScoreRequired: Number(d.minScoreRequired ?? 0),
    deadline: String(d.deadline || ''),
    rules: String(d.rules || ''),
    collaborationMode:
      (d.collaborationMode as SampleTikTokCampaign['collaborationMode']) || 'Open Collaboration',
    approvalMode: (d.approvalMode as SampleTikTokCampaign['approvalMode']) || 'manual',
    officialLink: String(d.officialLink || ''),
    externalId: String(d.externalId || ''),
    internalStatus:
      (d.internalStatus as SampleCampaignInternalStatus) || 'Aguardando configuração no TikTok',
    externalStatusConfirmed:
      (d.externalStatusConfirmed as SampleCampaignExternalStatusConfirmed) ||
      'Não configurado no TikTok',
    confirmedBy: String(d.confirmedBy || ''),
    confirmedAt: String(d.confirmedAt || ''),
    confirmationEvidence: String(d.confirmationEvidence || ''),
    requests,
    creatorVisible: Boolean(d.creatorVisible),
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

function mapFirestoreExternalOperation(
  id: string,
  d: Record<string, unknown>
): ExternalTikTokOperation {
  return {
    id,
    externalId: String(d.externalId || ''),
    storeId: String(d.storeId || ''),
    storeName: String(d.storeName || ''),
    ownerUid: String(d.ownerUid || ''),
    productId: String(d.productId || ''),
    productName: String(d.productName || ''),
    creatorId: String(d.creatorId || ''),
    creatorName: String(d.creatorName || ''),
    operationType: (d.operationType as ExternalOperationType) || 'comissao',
    referenceId: String(d.referenceId || ''),
    referenceTitle: String(d.referenceTitle || ''),
    officialLink: String(d.officialLink || ''),
    internalStatus: String(d.internalStatus || ''),
    externalStatusConfirmed: String(d.externalStatusConfirmed || ''),
    divergenceFlag: Boolean(d.divergenceFlag),
    divergenceNote: String(d.divergenceNote || ''),
    confirmedBy: String(d.confirmedBy || ''),
    confirmationEvidence: String(d.confirmationEvidence || ''),
    confirmationSource: (d.confirmationSource as ExternalConfirmationSource) || 'pending',
    creatorVisible: Boolean(d.creatorVisible),
    history: mapFirestoreHistory(d.history),
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userVersion, setUserVersion] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [demoMode, setDemoModeState] = useState(false);
  const [accountStatus, setAccountStatusState] = useState<AccountStatusRecord | null>(null);

  const [loading, setLoading] = useState(false);
  const [rawCreators, setRawCreators] = useState<Array<{ id: string; data: Record<string, unknown> }>>([]);
  const [myPrivateContact, setMyPrivateContact] = useState<FirebaseProductionData['myPrivateContact']>(null);
  const [rawOwnStores, setRawOwnStores] = useState<Array<{ id: string; data: Record<string, unknown> }>>([]);
  const [rawApprovedStores, setRawApprovedStores] = useState<Array<{ id: string; data: Record<string, unknown> }>>([]);
  const [myStorePrivateContacts, setMyStorePrivateContacts] = useState<
    Record<string, FirestoreStorePrivateContact>
  >({});
  const [rawOwnProducts, setRawOwnProducts] = useState<Array<{ id: string; data: Record<string, unknown> }>>([]);
  const [rawActiveProducts, setRawActiveProducts] = useState<Array<{ id: string; data: Record<string, unknown> }>>([]);
  const [videos, setVideos] = useState<VideoSubmission[]>([]);
  const [scoresByUid, setScoresByUid] = useState<Record<string, FirestoreCreatorScore>>({});
  const [walletsByUid, setWalletsByUid] = useState<Record<string, FirestoreCreatorWallet>>({});
  const [scoreEvents, setScoreEvents] = useState<ScoreEvent[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<FirestoreWalletTx[]>([]);
  const [auditLogs, setAuditLogs] = useState<FirestoreAdminAuditLog[]>([]);
  const [rawOwnCommissionCampaigns, setRawOwnCommissionCampaigns] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);
  const [rawVisibleCommissionCampaigns, setRawVisibleCommissionCampaigns] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);
  const [rawOwnOfficialCoupons, setRawOwnOfficialCoupons] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);
  const [rawVisibleOfficialCoupons, setRawVisibleOfficialCoupons] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);
  const [rawOwnSampleCampaigns, setRawOwnSampleCampaigns] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);
  const [rawVisibleSampleCampaigns, setRawVisibleSampleCampaigns] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);
  const [rawOwnExternalOps, setRawOwnExternalOps] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);
  const [rawVisibleExternalOps, setRawVisibleExternalOps] = useState<
    Array<{ id: string; data: Record<string, unknown> }>
  >([]);
  const [communityConfig, setCommunityConfig] = useState<CommunityConfig>(DEFAULT_COMMUNITY_CONFIG);

  const isAdmin = isAdminUser(user);

  const setDemoMode = (next: boolean) => {
    if (!isAdmin) {
      setDemoModeState(false);
      return;
    }
    setDemoModeState(next);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!isAdminUser(firebaseUser)) {
        setDemoModeState(false);
      }
    });
    return () => unsub();
  }, []);

  // Account revocation: firestore.rules already deny a blocked user; this listener
  // only drives the "conta bloqueada" screen so the UI does not look broken.
  useEffect(() => {
    if (!user) {
      setAccountStatusState(null);
      return;
    }
    return watchMyAccountStatus(user.uid, setAccountStatusState);
  }, [user?.uid]);

  // Public operational listener: Admin-configured community group links & WhatsApp support
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'platformConfig', 'community'),
      (snap) => {
        if (!snap.exists()) {
          setCommunityConfig(DEFAULT_COMMUNITY_CONFIG);
          return;
        }
        const d = snap.data();
        const rawGroups = Array.isArray(d.groups) ? d.groups : [];
        const groups: CommunityGroupConfig[] = rawGroups
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .slice(0, 10)
          .map((item, idx) => ({
            id: String(item.id || `grp_${idx + 1}`),
            title: String(item.title || `Grupo ${idx + 1}`),
            description: String(item.description || ''),
            url: String(item.url || ''),
            active: item.active !== false,
          }));

        setCommunityConfig({
          id: 'community',
          supportWhatsappUrl: String(d.supportWhatsappUrl || ''),
          supportLabel: String(d.supportLabel || DEFAULT_COMMUNITY_CONFIG.supportLabel),
          groups,
          updatedByEmail: d.updatedByEmail ? String(d.updatedByEmail) : undefined,
          updatedAt: d.updatedAt ? timestampToIso(d.updatedAt) : undefined,
        });
      },
      () => {
        // Non-fatal fallback to defaults if offline or not yet initialized
        setCommunityConfig(DEFAULT_COMMUNITY_CONFIG);
      }
    );
    return () => unsub();
  }, []);

  // Scoped Firestore listeners: only attach when authenticated with verified email
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setRawCreators([]);
      setMyPrivateContact(null);
      setRawOwnStores([]);
      setRawApprovedStores([]);
      setMyStorePrivateContacts({});
      setRawOwnProducts([]);
      setRawActiveProducts([]);
      setVideos([]);
      setScoresByUid({});
      setWalletsByUid({});
      setScoreEvents([]);
      setWalletTransactions([]);
      setAuditLogs([]);
      setRawOwnCommissionCampaigns([]);
      setRawVisibleCommissionCampaigns([]);
      setRawOwnOfficialCoupons([]);
      setRawVisibleOfficialCoupons([]);
      setRawOwnSampleCampaigns([]);
      setRawVisibleSampleCampaigns([]);
      setRawOwnExternalOps([]);
      setRawVisibleExternalOps([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubs: Array<() => void> = [];
    const uid = user.uid;

    // 1. Creator profile(s)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'creators'),
          (snap) => {
            setRawCreators(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
            setLoading(false);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'creators')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          doc(db, 'creators', uid),
          (snap) => {
            if (snap.exists()) {
              setRawCreators([{ id: snap.id, data: snap.data() as Record<string, unknown> }]);
            } else {
              setRawCreators([]);
            }
            setLoading(false);
          },
          (err) => handleFirestoreError(err, OperationType.GET, `creators/${uid}`)
        )
      );
    }

    // 2. Authenticated user's own private contact doc
    unsubs.push(
      onSnapshot(
        doc(db, 'creators', uid, 'private', 'contact'),
        (snap) => {
          if (!snap.exists()) {
            setMyPrivateContact(null);
            return;
          }
          const d = snap.data();
          setMyPrivateContact({
            email: String(d.email || user.email || ''),
            whatsapp: String(d.whatsapp || ''),
            cpf: String(d.cpf || ''),
            uf: String(d.uf || 'SP'),
            pixType: (d.pixType as 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória') || 'CPF',
            pixKey: String(d.pixKey || ''),
          });
        },
        (err) => handleFirestoreError(err, OperationType.GET, `creators/${uid}/private/contact`)
      )
    );

    // 3. Video submissions (all for admin, own only for creator)
    const videoQuery = isAdmin
      ? collection(db, 'videoSubmissions')
      : query(collection(db, 'videoSubmissions'), where('creatorUid', '==', uid));

    unsubs.push(
      onSnapshot(
        videoQuery,
        (snap) => {
          const mapped: VideoSubmission[] = snap.docs
            .map((docSnap) => {
              const d = docSnap.data();
              const q = Number(d.qualityScore || 0);
              return {
                id: docSnap.id,
                creatorId: String(d.creatorUid || ''),
                creatorName: String(d.creatorName || 'Criador'),
                productId: String(d.productId || ''),
                productName: String(d.productName || ''),
                tiktokUrl: String(d.tiktokUrl || ''),
                fileName: String(d.fileName || 'video_tiktok.mp4'),
                qualityScore: q,
                breakdown: {
                  originality: Math.round(q * 0.25),
                  visual: Math.round(q * 0.2),
                  productPresentation: Math.round(q * 0.2),
                  script: Math.round(q * 0.15),
                  audioCaptions: Math.round(q * 0.1),
                  commercialStructure: Math.round(q * 0.1),
                },
                status: (d.status as VideoSubmission['status']) || 'revisao_humana',
                creditsAwarded: Number(d.creditsAwarded || 0),
                dailyPointsAwarded: Number(d.dailyPointsAwarded || 0),
                pHashAlert: false,
                feedback: String(d.feedback || 'Aguardando revisão manual do Admin.'),
                createdAt: timestampToIso(d.createdAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setVideos(mapped);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'videoSubmissions')
      )
    );

    // 4. Creator scores
    const scoreQuery = isAdmin
      ? collection(db, 'creatorScores')
      : query(collection(db, 'creatorScores'), where('creatorUid', '==', uid));

    unsubs.push(
      onSnapshot(
        scoreQuery,
        (snap) => {
          const next: Record<string, FirestoreCreatorScore> = {};
          snap.docs.forEach((docSnap) => {
            const d = docSnap.data();
            next[docSnap.id] = {
              creatorUid: String(d.creatorUid || docSnap.id),
              overallScore: Number(d.overallScore ?? 500),
              levelId: (d.levelId as ScoreLevelId) || 'prata',
              videoQuality: Number(d.videoQuality ?? 50),
              consistency: Number(d.consistency ?? 50),
              commercial: Number(d.commercial ?? 50),
              compliance: Number(d.compliance ?? 100),
              liveQuality: Number(d.liveQuality ?? 50),
            };
          });
          setScoresByUid(next);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'creatorScores')
      )
    );

    // 5. Creator wallets
    const walletQuery = isAdmin
      ? collection(db, 'creatorWallets')
      : query(collection(db, 'creatorWallets'), where('creatorUid', '==', uid));

    unsubs.push(
      onSnapshot(
        walletQuery,
        (snap) => {
          const next: Record<string, FirestoreCreatorWallet> = {};
          snap.docs.forEach((docSnap) => {
            const d = docSnap.data();
            next[docSnap.id] = {
              creatorUid: String(d.creatorUid || docSnap.id),
              creditBalanceCC: Number(d.creditBalanceCC ?? 0),
              walletVideosBrl: Number(d.walletVideosBrl ?? 0),
              walletReferralsLivesBrl: Number(d.walletReferralsLivesBrl ?? 0),
              totalWithdrawnBrl: Number(d.totalWithdrawnBrl ?? 0),
              updatedAt: timestampToIso(d.updatedAt),
            };
          });
          setWalletsByUid(next);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'creatorWallets')
      )
    );

    // 6. Score events
    const eventsQuery = isAdmin
      ? collection(db, 'scoreEvents')
      : query(collection(db, 'scoreEvents'), where('creatorUid', '==', uid));

    unsubs.push(
      onSnapshot(
        eventsQuery,
        (snap) => {
          const mapped: ScoreEvent[] = snap.docs
            .map((docSnap) => {
              const d = docSnap.data();
              return {
                id: docSnap.id,
                creatorId: String(d.creatorUid || ''),
                creatorName: String(d.creatorName || ''),
                indicatorKey: (d.indicatorKey as keyof ScoreIndicators) || 'videoQuality',
                delta: Number(d.delta || 0),
                reason: String(d.reason || ''),
                source: (d.source as ScoreEvent['source']) || 'video',
                createdAt: timestampToIso(d.createdAt),
                contestationStatus:
                  (d.contestationStatus as ScoreEvent['contestationStatus']) || 'none',
                contestationReason: d.contestationReason
                  ? String(d.contestationReason)
                  : undefined,
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setScoreEvents(mapped);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'scoreEvents')
      )
    );

    // 7. Wallet transactions
    const txQuery = isAdmin
      ? collection(db, 'walletTransactions')
      : query(collection(db, 'walletTransactions'), where('creatorUid', '==', uid));

    unsubs.push(
      onSnapshot(
        txQuery,
        (snap) => {
          const mapped: FirestoreWalletTx[] = snap.docs
            .map((docSnap) => {
              const d = docSnap.data();
              return {
                id: docSnap.id,
                creatorUid: String(d.creatorUid || ''),
                kind: (d.kind as 'CC' | 'BRL') || 'CC',
                type: String(d.type || 'video'),
                amount: Number(d.amount || 0),
                description: String(d.description || ''),
                referenceId: d.referenceId ? String(d.referenceId) : undefined,
                status: (d.status as FirestoreWalletTx['status']) || 'creditado',
                createdAt: timestampToIso(d.createdAt),
              };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setWalletTransactions(mapped);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'walletTransactions')
      )
    );

    // 8. Admin audit logs (admin only)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'adminAuditLogs'),
          (snap) => {
            const mapped: FirestoreAdminAuditLog[] = snap.docs
              .map((docSnap) => {
                const d = docSnap.data();
                return {
                  id: docSnap.id,
                  actorEmail: String(d.actorEmail || ADMIN_EMAIL),
                  action: String(d.action || ''),
                  details: String(d.details || ''),
                  targetId: d.targetId ? String(d.targetId) : undefined,
                  createdAt: timestampToIso(d.createdAt),
                };
              })
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setAuditLogs(mapped);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'adminAuditLogs')
        )
      );
    }

    // 9. Real TikTok Shop Stores (Admin sees all; Sellers/Creators see own + approved active stores)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'stores'),
          (snap) => {
            setRawOwnStores(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
            setRawApprovedStores([]);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'stores')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'stores'), where('ownerUid', '==', uid)),
          (snap) => {
            setRawOwnStores(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'stores(own)')
        )
      );
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'stores'),
            where('verificationStatus', '==', 'Aprovada'),
            where('active', '==', true)
          ),
          (snap) => {
            setRawApprovedStores(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'stores(approved)')
        )
      );
    }

    // 10. Real TikTok Shop Products (Admin sees all; Sellers/Creators see own + active products)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'products'),
          (snap) => {
            setRawOwnProducts(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
            setRawActiveProducts([]);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'products')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'products'), where('ownerUid', '==', uid)),
          (snap) => {
            setRawOwnProducts(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'products(own)')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'products'), where('active', '==', true)),
          (snap) => {
            setRawActiveProducts(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'products(active)')
        )
      );
    }

    // 11. External TikTok Shop Commission Campaigns
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'commissionCampaigns'),
          (snap) => {
            setRawOwnCommissionCampaigns(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
            setRawVisibleCommissionCampaigns([]);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'commissionCampaigns')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'commissionCampaigns'), where('ownerUid', '==', uid)),
          (snap) => {
            setRawOwnCommissionCampaigns(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'commissionCampaigns(own)')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'commissionCampaigns'), where('creatorVisible', '==', true)),
          (snap) => {
            setRawVisibleCommissionCampaigns(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'commissionCampaigns(visible)')
        )
      );
    }

    // 12. Official TikTok Shop Coupons
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'officialCoupons'),
          (snap) => {
            setRawOwnOfficialCoupons(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
            setRawVisibleOfficialCoupons([]);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'officialCoupons')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'officialCoupons'), where('ownerUid', '==', uid)),
          (snap) => {
            setRawOwnOfficialCoupons(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'officialCoupons(own)')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'officialCoupons'), where('creatorVisible', '==', true)),
          (snap) => {
            setRawVisibleOfficialCoupons(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'officialCoupons(visible)')
        )
      );
    }

    // 13. Official TikTok Shop Free Sample Campaigns
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'sampleCampaigns'),
          (snap) => {
            setRawOwnSampleCampaigns(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
            setRawVisibleSampleCampaigns([]);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'sampleCampaigns')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'sampleCampaigns'), where('ownerUid', '==', uid)),
          (snap) => {
            setRawOwnSampleCampaigns(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'sampleCampaigns(own)')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'sampleCampaigns'), where('creatorVisible', '==', true)),
          (snap) => {
            setRawVisibleSampleCampaigns(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'sampleCampaigns(visible)')
        )
      );
    }

    // 14. External TikTok Shop Operations Ledger
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'externalOperations'),
          (snap) => {
            setRawOwnExternalOps(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
            setRawVisibleExternalOps([]);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'externalOperations')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'externalOperations'), where('ownerUid', '==', uid)),
          (snap) => {
            setRawOwnExternalOps(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'externalOperations(own)')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'externalOperations'), where('creatorVisible', '==', true)),
          (snap) => {
            setRawVisibleExternalOps(
              snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'externalOperations(visible)')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isAdmin]);

  // Listen to private contact (CNPJ/contact) for stores owned by the authenticated user
  const ownedStoreIdsKey = useMemo(() => {
    if (!user) return '';
    return rawOwnStores
      .filter((s) => String(s.data.ownerUid || '') === user.uid)
      .map((s) => s.id)
      .sort()
      .join(',');
  }, [rawOwnStores, user]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !ownedStoreIdsKey) {
      setMyStorePrivateContacts({});
      return;
    }
    const storeIds = ownedStoreIdsKey.split(',').filter(Boolean);
    const unsubs = storeIds.map((storeId) =>
      onSnapshot(
        doc(db, 'stores', storeId, 'private', 'contact'),
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data();
          setMyStorePrivateContacts((prev) => ({
            ...prev,
            [storeId]: {
              storeId: String(d.storeId || storeId),
              ownerUid: String(d.ownerUid || user.uid),
              cnpj: String(d.cnpj || ''),
              contactName: String(d.contactName || ''),
              contactEmail: String(d.contactEmail || ''),
              contactWhatsapp: String(d.contactWhatsapp || ''),
            },
          }));
        },
        (err) => handleFirestoreError(err, OperationType.GET, `stores/${storeId}/private/contact`)
      )
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, ownedStoreIdsKey]);

  const creators = useMemo(
    () =>
      rawCreators
        .map((c) =>
          mapFirestoreCreator(
            c.id,
            c.data,
            scoresByUid[c.id],
            c.id === user?.uid ? myPrivateContact : null
          )
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [rawCreators, scoresByUid, myPrivateContact, user?.uid]
  );

  const myCreatorProfile = useMemo(
    () => (user ? creators.find((c) => c.id === user.uid) || null : null),
    [creators, user]
  );

  const products = useMemo(() => {
    const merged = new Map<string, Record<string, unknown>>();
    rawActiveProducts.forEach((p) => merged.set(p.id, p.data));
    rawOwnProducts.forEach((p) => merged.set(p.id, p.data));
    return Array.from(merged.entries())
      .map(([id, data]) => mapFirestoreProduct(id, data))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [rawOwnProducts, rawActiveProducts]);

  const stores = useMemo(() => {
    const merged = new Map<string, Record<string, unknown>>();
    rawApprovedStores.forEach((s) => merged.set(s.id, s.data));
    rawOwnStores.forEach((s) => merged.set(s.id, s.data));

    const productCountByStore = new Map<string, number>();
    products.forEach((p) => {
      if (p.storeId) {
        productCountByStore.set(p.storeId, (productCountByStore.get(p.storeId) || 0) + 1);
      }
    });

    return Array.from(merged.entries())
      .map(([id, data]) =>
        mapFirestoreStore(
          id,
          data,
          productCountByStore.get(id) || 0,
          myStorePrivateContacts[id]
        )
      )
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [rawOwnStores, rawApprovedStores, products, myStorePrivateContacts]);

  const myStores = useMemo(
    () => (user ? stores.filter((s) => s.ownerUid === user.uid) : []),
    [stores, user]
  );

  const commissionCampaigns = useMemo(() => {
    const merged = new Map<string, Record<string, unknown>>();
    rawVisibleCommissionCampaigns.forEach((item) => merged.set(item.id, item.data));
    rawOwnCommissionCampaigns.forEach((item) => merged.set(item.id, item.data));
    return Array.from(merged.entries())
      .map(([id, data]) => mapFirestoreCommissionCampaign(id, data))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [rawOwnCommissionCampaigns, rawVisibleCommissionCampaigns]);

  const officialCoupons = useMemo(() => {
    const merged = new Map<string, Record<string, unknown>>();
    rawVisibleOfficialCoupons.forEach((item) => merged.set(item.id, item.data));
    rawOwnOfficialCoupons.forEach((item) => merged.set(item.id, item.data));
    return Array.from(merged.entries())
      .map(([id, data]) => mapFirestoreOfficialCoupon(id, data))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [rawOwnOfficialCoupons, rawVisibleOfficialCoupons]);

  const sampleCampaigns = useMemo(() => {
    const merged = new Map<string, Record<string, unknown>>();
    rawVisibleSampleCampaigns.forEach((item) => merged.set(item.id, item.data));
    rawOwnSampleCampaigns.forEach((item) => merged.set(item.id, item.data));
    return Array.from(merged.entries())
      .map(([id, data]) => mapFirestoreSampleCampaign(id, data))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [rawOwnSampleCampaigns, rawVisibleSampleCampaigns]);

  const externalOperations = useMemo(() => {
    const merged = new Map<string, Record<string, unknown>>();
    rawVisibleExternalOps.forEach((item) => merged.set(item.id, item.data));
    rawOwnExternalOps.forEach((item) => merged.set(item.id, item.data));
    return Array.from(merged.entries())
      .map(([id, data]) => mapFirestoreExternalOperation(id, data))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [rawOwnExternalOps, rawVisibleExternalOps]);

  async function signInWithGoogle(): Promise<User | null> {
    setAuthBusy(true);
    setAuthError('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      trackEvent(result.user.uid, 'login_success', { surface: 'institutional' });
      return result.user;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Não foi possível entrar com o Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Falha ao conectar com o Google. Verifique pop-ups e tente novamente.');
      }
      return null;
    } finally {
      setAuthBusy(false);
    }
  }

  async function signInWithPassword(email: string, password: string) {
    setAuthBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      if (auth.currentUser) trackEvent(auth.currentUser.uid, 'login_success', { surface: 'admin' });
      return { ok: true, message: '' };
    } catch (error) {
      return { ok: false, message: translateFirebaseAuthError(error) };
    } finally {
      setAuthBusy(false);
    }
  }

  async function linkPassword(password: string) {
    const current = auth.currentUser;
    if (!current || !current.email) return { ok: false, message: 'Entre com o Google primeiro.' };
    const invalid = validateAdminPassword(password);
    if (invalid) return { ok: false, message: invalid };
    try {
      await linkWithCredential(current, EmailAuthProvider.credential(current.email, password));
      await current.reload();
      setUser(auth.currentUser);
      return { ok: true, message: `Senha criada. Agora você também entra com ${current.email} e essa senha.` };
    } catch (error) {
      return { ok: false, message: translateFirebaseAuthError(error) };
    }
  }

  async function createPasswordAccount(email: string, password: string) {
    const invalid = validateAdminPassword(password);
    if (invalid) return { ok: false, message: invalid };
    setAuthBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      await sendEmailVerification(cred.user);
      return { ok: true, message: 'Conta criada. Abra o link de confirmação que enviamos para o seu e-mail.' };
    } catch (error) {
      return { ok: false, message: translateFirebaseAuthError(error) };
    } finally {
      setAuthBusy(false);
    }
  }

  async function refreshUser() {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    // Force a fresh ID token so Firestore rules see email_verified = true.
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    setUserVersion((v) => v + 1); // same object, new emailVerified: force re-render
  }

  async function sendPasswordReset(email: string) {
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
    } catch (error) {
      const msg = translateFirebaseAuthError(error);
      // Do not reveal whether the account exists; only surface configuration/network problems.
      if (!/incorretos/.test(msg)) return { ok: false, message: msg };
    }
    return { ok: true, message: 'Se houver uma conta com senha nesse e-mail, enviamos um link para redefinir.' };
  }

  async function logout(): Promise<void> {
    setAuthBusy(true);
    try {
      // Must be recorded before signOut (writes require an authenticated user).
      if (auth.currentUser) trackEvent(auth.currentUser.uid, 'logout', { surface: 'institutional' });
      await signOut(auth);
      setDemoModeState(false);
    } finally {
      setAuthBusy(false);
    }
  }

  const production = useMemo<FirebaseProductionData>(
    () => ({
      loading,
      creators,
      myCreatorProfile,
      myPrivateContact,
      stores,
      myStores,
      myStorePrivateContacts,
      products,
      videos,
      scoresByUid,
      walletsByUid,
      scoreEvents,
      walletTransactions,
      auditLogs,
      commissionCampaigns,
      officialCoupons,
      sampleCampaigns,
      externalOperations,
      communityConfig,
    }),
    [
      loading,
      creators,
      myCreatorProfile,
      myPrivateContact,
      stores,
      myStores,
      myStorePrivateContacts,
      products,
      videos,
      scoresByUid,
      walletsByUid,
      scoreEvents,
      walletTransactions,
      auditLogs,
      commissionCampaigns,
      officialCoupons,
      sampleCampaigns,
      externalOperations,
      communityConfig,
    ]
  );

  return (
    <FirebaseAuthContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        authError,
        isAdmin,
        adminEmail: ADMIN_EMAIL,
        demoMode,
        setDemoMode,
        signInWithGoogle,
        signInWithPassword,
        linkPassword,
        sendPasswordReset,
        createPasswordAccount,
        refreshUser,
        hasPasswordLinked: Boolean(user?.providerData.some((p) => p.providerId === 'password')),
        logout,
        production,
        accountBlocked: !isAdmin && accountStatus?.status === 'blocked',
        accountBlockReason: accountStatus?.status === 'blocked' ? accountStatus.reason : '',
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth() {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth deve ser utilizado dentro de FirebaseAuthProvider.');
  }
  return ctx;
}
