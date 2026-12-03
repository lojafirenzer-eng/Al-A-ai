/**
 * Authentication + platform data (Supabase). Replaces the Firebase context.
 *
 * - Auth: Supabase (Google OAuth and e-mail/password, with e-mail confirmation).
 * - Admin: a row in public.admin_users (+ confirmed e-mail), never an e-mail hardcoded here.
 * - Data: one query per table; RLS decides what each user receives. Reloads after
 *   every write (DATA_CHANGED_EVENT), when the tab regains focus and periodically.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase.ts';
import { fromDb } from '../lib/rows.ts';
import { PostalAddress, addressFromRow } from '../lib/address.ts';
import { CreatorFilterProfile, mergeCreatorFilterProfiles, sanitizeFilterRules } from '../lib/campaignFilterRules.ts';
import { translateAuthError } from '../lib/supabaseAuthErrors.ts';
import { validatePassword as validateAdminPassword } from '../lib/supabaseAuthErrors.ts';
import {
  AdminAuditLogRecord,
  CreatorScoreRecord,
  CreatorWalletRecord,
  DATA_CHANGED_EVENT,
  DEFAULT_COMMUNITY_CONFIG,
  parseCommunityConfig,
  StorePrivateContactRecord,
  toIso,
  WalletTxRecord,
} from '../lib/platformService.ts';
import { DASHBOARD_MEDIA, resolveDashboardMediaUrl } from '../lib/dashboardMedia.ts';
import { trackEvent } from '../lib/analytics.ts';
import { watchMyAccountStatus, type AccountStatusRecord } from '../lib/accountAdmin.ts';
import {
  CommissionCampaign,
  CommissionExternalStatusConfirmed,
  CommissionInternalStatus,
  CommunityConfig,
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

/** The signed-in user, in the shape the screens already use. */
export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerData: Array<{ providerId: string }>;
}

function toAppUser(u: SupabaseUser | null | undefined): AppUser | null {
  if (!u) return null;
  const meta = (u.user_metadata || {}) as Record<string, unknown>;
  const providers = (u.identities || []).map((i) => ({ providerId: i.provider === 'email' ? 'password' : i.provider }));
  return {
    uid: u.id,
    email: u.email ?? null,
    displayName: (meta.full_name as string) || (meta.name as string) || null,
    photoURL: (meta.avatar_url as string) || null,
    emailVerified: Boolean(u.email_confirmed_at),
    providerData: providers,
  };
}

export interface PlatformData {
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
    address?: PostalAddress | null;
  } | null;
  stores: StoreProfile[];
  myStores: StoreProfile[];
  myStorePrivateContacts: Record<string, StorePrivateContactRecord>;
  products: ProductItem[];
  videos: VideoSubmission[];
  scoresByUid: Record<string, CreatorScoreRecord>;
  walletsByUid: Record<string, CreatorWalletRecord>;
  scoreEvents: ScoreEvent[];
  walletTransactions: WalletTxRecord[];
  auditLogs: AdminAuditLogRecord[];
  commissionCampaigns: CommissionCampaign[];
  officialCoupons: OfficialTikTokCoupon[];
  sampleCampaigns: SampleTikTokCampaign[];
  externalOperations: ExternalTikTokOperation[];
  communityConfig: CommunityConfig;
}

type AuthResult = { ok: boolean; message: string };

interface AuthContextValue {
  user: AppUser | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string;
  isAdmin: boolean;
  adminEmail: string;
  demoMode: boolean;
  setDemoMode: (next: boolean) => void;
  /** Starts the Google redirect (the page leaves); resolves with the user if already signed in. */
  signInWithGoogle: () => Promise<AppUser | null>;
  signInWithPassword: (email: string, password: string) => Promise<AuthResult>;
  /** Sets/changes the password of the signed-in account (also works for Google accounts). */
  linkPassword: (password: string) => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  /** E-mail + password sign-up; Supabase sends the confirmation e-mail. */
  createPasswordAccount: (email: string, password: string, fullName?: string) => Promise<AuthResult>;
  refreshUser: () => Promise<void>;
  hasPasswordLinked: boolean;
  logout: () => Promise<void>;
  /** Reload all platform data now. */
  reloadData: () => Promise<void>;
  production: PlatformData;
  accountBlocked: boolean;
  accountBlockReason: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const POST_LOGIN_KEY = 'mansory.postLogin';
/** Remembers where to return after the Google redirect (read by App). */
export function rememberPostLogin(target: { surface: 'registration' | 'platform' | 'admin'; type?: 'creator' | 'marca' }) {
  try {
    window.sessionStorage.setItem(POST_LOGIN_KEY, JSON.stringify(target));
  } catch {
    // ignore
  }
}
export function takePostLogin(): { surface: 'registration' | 'platform' | 'admin'; type?: 'creator' | 'marca' } | null {
  try {
    const raw = window.sessionStorage.getItem(POST_LOGIN_KEY);
    window.sessionStorage.removeItem(POST_LOGIN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

type Row = Record<string, unknown>;
const EMPTY_INDICATORS: ScoreIndicators = {
  videoQuality: 50,
  consistency: 50,
  commercial: 50,
  compliance: 100,
  liveQuality: 50,
};

function mapCreator(
  id: string,
  d: Record<string, unknown>,
  score?: CreatorScoreRecord,
  priv?: {
    email: string;
    whatsapp: string;
    cpf: string;
    uf: string;
    pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
    pixKey?: string;
    address?: PostalAddress | null;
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
    // Sem dado: UF vazia (antes virava 'SP' e o filtro por estado errava).
    uf: priv?.uf || '',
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
    deviceFingerprint: 'supabase-auth',
    availableForSamples: Boolean(d.availableForSamples ?? true),
    hasLiveHistory: false,
    liveCount: 0,
    validVideosTotal: Number(d.validVideosTotal || 0),
    gmvTotalBrl: Number(d.gmvTotalBrl || 0),
    liveAccess: d.liveAccess === true,
    address: priv?.address ?? null,
    campaignCompliancePct: indicators.compliance,
    dailyVideosToday: Number(d.dailyVideosToday || 0),
    dailyPointsToday: Number(d.dailyPointsToday || 0),
    scoreIndicators: indicators,
    sellerReviews: [],
    onboardingPending: Boolean(d.onboardingPending),
    onboardingFocus: d.onboardingFocus ? String(d.onboardingFocus) : undefined,
    onboardingObjectives: d.onboardingObjectives ? String(d.onboardingObjectives) : undefined,
    createdAt: toIso(d.createdAt),
  };
}

function upgradeLegacyAssetUrl(raw: string, fallback: string): string {
  return resolveDashboardMediaUrl(raw, fallback);
}

function mapStore(
  id: string,
  d: Record<string, unknown>,
  productCount: number,
  priv?: StorePrivateContactRecord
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
    reviewedAt: d.reviewedAt ? toIso(d.reviewedAt) : undefined,
    contactName: priv?.contactName,
    contactEmail: priv?.contactEmail,
    contactWhatsapp: priv?.contactWhatsapp,
    cnpj: priv?.cnpj,
    tiktokShopUrl: d.tiktokShopUrl ? String(d.tiktokShopUrl) : undefined,
    isRealRegistered: true,
    createdAt: toIso(d.createdAt),
    operationFocus: d.operationFocus ? String(d.operationFocus) : undefined,
    operationObjectives: d.operationObjectives ? String(d.operationObjectives) : undefined,
  };
}

function mapProduct(id: string, d: Record<string, unknown>): ProductItem {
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
    // Produto inativo = aguardando campanha (some para os criadores até o lojista publicar).
    awaitingCampaign: d.active === false,
    creatorFilterRules: sanitizeFilterRules(d.creatorFilterRules) ?? undefined,
    isRealImported: true,
    extractionStatus:
      (d.extractionStatus as ProductItem['extractionStatus']) || 'manual',
    createdAt: toIso(d.createdAt),
    angles: [],
  };
}

function mapHistory(raw: unknown): ExternalOperationHistoryItem[] {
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

function mapCommissionCampaign(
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
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function mapOfficialCoupon(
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
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function mapSampleCampaign(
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
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function mapExternalOperation(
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
    history: mapHistory(d.history),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}


function mapVideoRow(d: Row): VideoSubmission {
  const q = Number(d.qualityScore || 0);
  return {
    id: String(d.id),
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
    createdAt: toIso(d.createdAt),
  };
}

interface RawData {
  creators: Row[];
  scores: Row[];
  wallets: Row[];
  myPrivate: Row | null;
  stores: Row[];
  storePrivate: Row[];
  products: Row[];
  videos: Row[];
  events: Row[];
  txs: Row[];
  audits: Row[];
  commissions: Row[];
  coupons: Row[];
  samples: Row[];
  extops: Row[];
  filterProfiles: CreatorFilterProfile[];
}

const EMPTY_RAW: RawData = {
  creators: [], scores: [], wallets: [], myPrivate: null, stores: [], storePrivate: [], products: [],
  videos: [], events: [], txs: [], audits: [], commissions: [], coupons: [], samples: [], extops: [], filterProfiles: [],
};

async function rows(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> {
  const { data, error } = await q;
  if (error) {
    console.warn('[dados] consulta falhou', error);
    return [];
  }
  return (Array.isArray(data) ? data : []) as Row[];
}

async function loadPlatformData(uid: string, isAdmin: boolean): Promise<RawData> {
  // Admins read everything; other users only their own rows (RLS enforces the same).
  const scoped = (table: string, col: string, order: string | null, limit: number) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q: any = supabase.from(table).select('*');
    if (!isAdmin && col) q = q.eq(col, uid);
    if (order) q = q.order(order, { ascending: false });
    return rows(q.limit(limit));
  };
  const [creators, scores, wallets, myPrivateRows, stores, products, videos, events, txs, audits, commissions, coupons, samples, extops] =
    await Promise.all([
      // Não-admin: o próprio registro + criadores aprovados (a RLS já permite; o lojista precisa da base).
      isAdmin
        ? scoped('creators', 'user_id', 'created_at', 2000)
        : rows(
            supabase
              .from('creators')
              .select('*')
              .or(`user_id.eq.${uid},verification_status.eq.Aprovado`)
              .order('created_at', { ascending: false })
              .limit(2000)
          ),
      scoped('creator_scores', 'creator_id', null, 2000),
      scoped('creator_wallets', 'creator_id', null, 2000),
      rows(supabase.from('creator_private').select('*').eq('user_id', uid).limit(1)),
      scoped('stores', '', 'created_at', 1000),
      scoped('products', '', 'created_at', 2000),
      scoped('video_submissions', 'creator_id', 'created_at', 1000),
      scoped('score_events', 'creator_id', 'created_at', 500),
      scoped('wallet_transactions', 'creator_id', 'created_at', 500),
      isAdmin ? scoped('admin_audit_logs', '', 'created_at', 300) : Promise.resolve([] as Row[]),
      scoped('commission_campaigns', '', 'updated_at', 500),
      scoped('official_coupons', '', 'updated_at', 500),
      scoped('sample_campaigns', '', 'updated_at', 500),
      scoped('external_operations', '', 'updated_at', 1000),
    ]);
  // PII of stores: only the user's own stores (admins open others on demand).
  const ownStoreIds = stores.filter((s) => s.owner_id === uid).map((s) => String(s.id));
  const storePrivate = ownStoreIds.length
    ? await rows(supabase.from('store_private').select('*').in('store_id', ownStoreIds))
    : [];
  // Cidade/UF + indicadores dos criadores aprovados: só para admin e dono de loja aprovada.
  const hasApprovedStore = stores.some((s) => s.owner_id === uid && s.verification_status === 'Aprovada');
  const filterProfiles =
    isAdmin || hasApprovedStore
      ? ((await rows(supabase.rpc('creator_filter_profiles'))) as unknown as CreatorFilterProfile[])
      : [];
  return {
    creators, scores, wallets, myPrivate: myPrivateRows[0] || null, stores, storePrivate, products, videos, events, txs,
    audits, commissions, coupons, samples, extops, filterProfiles,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [demoMode, setDemoModeState] = useState(false);
  const [isAdminRow, setIsAdminRow] = useState(false);
  const [accountStatus, setAccountStatusState] = useState<AccountStatusRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [raw, setRaw] = useState<RawData>(EMPTY_RAW);
  const [communityConfig, setCommunityConfig] = useState<CommunityConfig>(DEFAULT_COMMUNITY_CONFIG);
  const loadSeq = useRef(0);

  const user = useMemo(() => toAppUser(session?.user), [session]);
  const isAdmin = Boolean(user?.emailVerified && isAdminRow);

  // Session
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setAuthReady(true);
      if (event === 'SIGNED_IN' && s?.user) {
        trackEvent(s.user.id, 'login_success', { surface: 'institutional' });
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Admin flag (RLS lets every user read their own admin_users row).
  useEffect(() => {
    if (!user) {
      setIsAdminRow(false);
      setDemoModeState(false);
      return;
    }
    void supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', user.uid)
      .maybeSingle()
      .then(({ data }) => setIsAdminRow(Boolean(data)));
  }, [user?.uid, user?.emailVerified]);

  // Account status (blocked screen)
  useEffect(() => {
    if (!user) {
      setAccountStatusState(null);
      return;
    }
    return watchMyAccountStatus(user.uid, setAccountStatusState);
  }, [user?.uid]);

  // Community config is public.
  const loadCommunity = useCallback(async () => {
    const { data } = await supabase.from('platform_config').select('data, updated_at').eq('id', 'community').maybeSingle();
    const d = data as { data?: Row; updated_at?: string } | null;
    setCommunityConfig(d?.data ? parseCommunityConfig(d.data, d.updated_at) : DEFAULT_COMMUNITY_CONFIG);
  }, []);

  const reloadData = useCallback(async () => {
    void loadCommunity();
    if (!user || !user.emailVerified) {
      setRaw(EMPTY_RAW);
      setLoading(false);
      return;
    }
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const next = await loadPlatformData(user.uid, isAdmin);
      if (seq === loadSeq.current) setRaw(next);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [user?.uid, user?.emailVerified, isAdmin, loadCommunity]);

  useEffect(() => {
    void reloadData();
  }, [reloadData]);

  // Reload after writes (debounced), on focus and periodically.
  useEffect(() => {
    let t: number | undefined;
    const schedule = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => void reloadData(), 350);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') schedule();
    };
    window.addEventListener(DATA_CHANGED_EVENT, schedule);
    document.addEventListener('visibilitychange', onVisible);
    const every = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reloadData();
    }, isAdmin ? 60_000 : 120_000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(every);
      window.removeEventListener(DATA_CHANGED_EVENT, schedule);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reloadData, isAdmin]);

  // ─── Derived data (same shapes as before) ───────────────────────────────────
  const production = useMemo<PlatformData>(() => {
    const scoresByUid: Record<string, CreatorScoreRecord> = {};
    for (const r of raw.scores) {
      const d = fromDb(r);
      scoresByUid[String(d.creatorUid)] = {
        creatorUid: String(d.creatorUid),
        overallScore: Number(d.overallScore ?? 500),
        levelId: (d.levelId as ScoreLevelId) || 'prata',
        videoQuality: Number(d.videoQuality ?? 50),
        consistency: Number(d.consistency ?? 50),
        commercial: Number(d.commercial ?? 50),
        compliance: Number(d.compliance ?? 100),
        liveQuality: Number(d.liveQuality ?? 50),
      };
    }
    const walletsByUid: Record<string, CreatorWalletRecord> = {};
    for (const r of raw.wallets) {
      const d = fromDb(r);
      walletsByUid[String(d.creatorUid)] = {
        creatorUid: String(d.creatorUid),
        creditBalanceCC: Number(d.creditBalanceCc ?? 0),
        walletVideosBrl: Number(d.walletVideosBrl ?? 0),
        walletReferralsLivesBrl: Number(d.walletReferralsLivesBrl ?? 0),
        totalWithdrawnBrl: Number(d.totalWithdrawnBrl ?? 0),
        updatedAt: toIso(d.updatedAt),
      };
    }
    const myPrivateContact = raw.myPrivate
      ? {
          email: String(raw.myPrivate.email || user?.email || ''),
          whatsapp: String(raw.myPrivate.whatsapp || ''),
          cpf: String(raw.myPrivate.cpf || ''),
          uf: String(raw.myPrivate.uf || 'SP'),
          pixType: (raw.myPrivate.pix_type as 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória') || 'CPF',
          pixKey: String(raw.myPrivate.pix_key || ''),
          address: addressFromRow(raw.myPrivate),
        }
      : null;

    const creators = mergeCreatorFilterProfiles(
      raw.creators
        .map((r) => {
          const d = fromDb(r);
          const id = String(r.user_id);
          return mapCreator(id, d, scoresByUid[id], id === user?.uid ? myPrivateContact : null);
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      raw.filterProfiles,
      user?.uid
    );

    const storeOwner = new Map<string, string>();
    raw.stores.forEach((s) => storeOwner.set(String(s.id), String(s.owner_id)));
    const products = raw.products
      .map((r) => {
        const d = fromDb(r);
        d.ownerUid = storeOwner.get(String(r.store_id)) || '';
        return mapProduct(String(r.id), d);
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const myStorePrivateContacts: Record<string, StorePrivateContactRecord> = {};
    for (const p of raw.storePrivate) {
      const sid = String(p.store_id);
      myStorePrivateContacts[sid] = {
        storeId: sid,
        ownerUid: storeOwner.get(sid) || '',
        cnpj: String(p.cnpj || ''),
        contactName: String(p.contact_name || ''),
        contactEmail: String(p.contact_email || ''),
        contactWhatsapp: String(p.contact_whatsapp || ''),
      };
    }
    const countByStore = new Map<string, number>();
    products.forEach((p) => p.storeId && countByStore.set(p.storeId, (countByStore.get(p.storeId) || 0) + 1));
    const stores = raw.stores
      .map((r) => mapStore(String(r.id), fromDb(r), countByStore.get(String(r.id)) || 0, myStorePrivateContacts[String(r.id)]))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const myStores = user ? stores.filter((s) => s.ownerUid === user.uid) : [];

    const videos = raw.videos.map((r) => mapVideoRow(fromDb(r))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const scoreEvents: ScoreEvent[] = raw.events
      .map((r) => {
        const d = fromDb(r);
        return {
          id: String(d.id),
          creatorId: String(d.creatorUid || ''),
          creatorName: String(d.creatorName || ''),
          indicatorKey: (d.indicatorKey as keyof ScoreIndicators) || 'videoQuality',
          delta: Number(d.delta || 0),
          reason: String(d.reason || ''),
          source: (d.source as ScoreEvent['source']) || 'video',
          createdAt: toIso(d.createdAt),
          contestationStatus: (d.contestationStatus as ScoreEvent['contestationStatus']) || 'none',
          contestationReason: d.contestationReason ? String(d.contestationReason) : undefined,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const walletTransactions: WalletTxRecord[] = raw.txs.map((r) => {
      const d = fromDb(r);
      return {
        id: String(d.id),
        creatorUid: String(d.creatorUid || ''),
        kind: (d.kind as 'CC' | 'BRL') || 'CC',
        type: String(d.type || 'video'),
        amount: Number(d.amount || 0),
        description: String(d.description || ''),
        referenceId: d.referenceId ? String(d.referenceId) : undefined,
        status: (d.status as WalletTxRecord['status']) || 'creditado',
        createdAt: toIso(d.createdAt),
      };
    });

    const auditLogs: AdminAuditLogRecord[] = raw.audits.map((r) => ({
      id: String(r.id),
      actorEmail: String(r.actor_email || ''),
      action: String(r.action || ''),
      details: String(r.details || ''),
      targetId: r.target_id ? String(r.target_id) : undefined,
      createdAt: toIso(r.created_at),
    }));

    const commissionCampaigns = raw.commissions.map((r) => mapCommissionCampaign(String(r.id), fromDb(r)));
    const officialCoupons = raw.coupons.map((r) => {
      const d = fromDb(r);
      d.eligibleProducts = Array.isArray(d.eligibleProducts) ? (d.eligibleProducts as string[]).join(', ') : d.eligibleProducts;
      return mapOfficialCoupon(String(r.id), d);
    });
    const sampleCampaigns = raw.samples.map((r) => mapSampleCampaign(String(r.id), fromDb(r)));
    const externalOperations = raw.extops.map((r) => {
      const d = fromDb(r);
      d.creatorId = r.creator_id ? String(r.creator_id) : '';
      return mapExternalOperation(String(r.id), d);
    });

    return {
      loading,
      creators,
      myCreatorProfile: user ? creators.find((c) => c.id === user.uid) || null : null,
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
    };
  }, [raw, user, loading, communityConfig]);

  // ─── Auth actions ───────────────────────────────────────────────────────────
  async function signInWithGoogle(): Promise<AppUser | null> {
    if (user) return user;
    setAuthBusy(true);
    setAuthError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}${window.location.pathname}`, queryParams: { prompt: 'select_account' } },
    });
    if (error) {
      setAuthBusy(false);
      setAuthError(translateAuthError(error));
      return null;
    }
    // The browser is leaving for Google; never resolve (avoids flashing error states).
    return new Promise<AppUser | null>(() => {});
  }

  async function signInWithPassword(email: string, password: string): Promise<AuthResult> {
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      return error ? { ok: false, message: translateAuthError(error) } : { ok: true, message: '' };
    } finally {
      setAuthBusy(false);
    }
  }

  async function createPasswordAccount(email: string, password: string, fullName = ''): Promise<AuthResult> {
    const invalid = validateAdminPassword(password);
    if (invalid) return { ok: false, message: invalid };
    setAuthBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
          data: fullName ? { full_name: fullName.trim().slice(0, 160) } : undefined,
        },
      });
      if (error) return { ok: false, message: translateAuthError(error) };
      if (data.session) return { ok: true, message: 'Conta criada.' };
      return { ok: true, message: 'Conta criada. Abra o link de confirmação que enviamos para o seu e-mail e volte para continuar.' };
    } finally {
      setAuthBusy(false);
    }
  }

  async function linkPassword(password: string): Promise<AuthResult> {
    const invalid = validateAdminPassword(password);
    if (invalid) return { ok: false, message: invalid };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, message: translateAuthError(error) };
    await refreshUser();
    return { ok: true, message: `Senha salva. Agora você entra com ${user?.email || 'seu e-mail'} e essa senha.` };
  }

  async function sendPasswordReset(email: string): Promise<AuthResult> {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/?supabase-auth=1&recovery=1`,
    });
    if (error && !/user|not found/i.test(error.message)) return { ok: false, message: translateAuthError(error) };
    return { ok: true, message: 'Se houver uma conta com esse e-mail, enviamos um link para criar uma nova senha.' };
  }

  async function refreshUser() {
    const { data } = await supabase.auth.refreshSession();
    if (data.session) setSession(data.session);
  }

  async function logout(): Promise<void> {
    setAuthBusy(true);
    try {
      if (user) trackEvent(user.uid, 'logout', { surface: 'institutional' });
      await supabase.auth.signOut();
      setDemoModeState(false);
      setRaw(EMPTY_RAW);
    } finally {
      setAuthBusy(false);
    }
  }

  const setDemoMode = (next: boolean) => setDemoModeState(isAdmin ? next : false);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        authError,
        isAdmin,
        adminEmail: '',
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
        reloadData,
        production,
        accountBlocked: !isAdmin && accountStatus?.status === 'blocked',
        accountBlockReason: accountStatus?.status === 'blocked' ? accountStatus.reason : '',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  return ctx;
}
