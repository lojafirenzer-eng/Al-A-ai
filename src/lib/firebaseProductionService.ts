import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  normalizeTikTokVideoUrl,
  OperationType,
  sanitizeDocId,
} from './firebase.ts';
import {
  DASHBOARD_MEDIA,
  DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY,
  DASHBOARD_STORE_BANNERS_BY_CATEGORY,
  resolveDashboardMediaUrl,
} from './dashboardMedia.ts';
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
  OfficialCouponExternalStatusConfirmed,
  OfficialCouponInternalStatus,
  OfficialTikTokCoupon,
  ProductItem,
  SampleCampaignExternalStatusConfirmed,
  SampleCampaignInternalStatus,
  SampleRequestTrackingStatus,
  SampleTikTokCampaign,
  SampleTikTokRequestTrack,
  ScoreIndicators,
  ScoreLevelId,
  SellerPlanId,
  StoreProfile,
  StoreVerificationStatus,
  VideoSubmission,
} from '../state/types.ts';
import { extractExternalRefFromUrl, validateOfficialTikTokLink } from './tiktokExternal.ts';
import { computeCreatorScore, getScoreLevel } from '../state/scoreEngine.ts';
import { createInitialState } from '../state/seedState.ts';

const INITIAL_SEED_DEFAULTS = createInitialState();
const DEFAULT_SCORE_LEVELS = INITIAL_SEED_DEFAULTS.scoreLevels;
const DEFAULT_SCORE_WEIGHTS = INITIAL_SEED_DEFAULTS.scoreWeights;

export interface FirestoreCreatorWallet {
  creatorUid: string;
  creditBalanceCC: number;
  walletVideosBrl: number;
  walletReferralsLivesBrl: number;
  totalWithdrawnBrl: number;
  updatedAt?: string;
}

export interface FirestoreCreatorScore {
  creatorUid: string;
  overallScore: number;
  levelId: ScoreLevelId;
  videoQuality: number;
  consistency: number;
  commercial: number;
  compliance: number;
  liveQuality: number;
}

export interface FirestoreWalletTx {
  id: string;
  creatorUid: string;
  kind: 'CC' | 'BRL';
  type: string;
  amount: number;
  description: string;
  referenceId?: string;
  status: 'creditado' | 'reservado' | 'devolvido' | 'resgatado' | 'estornado' | 'solicitado' | 'pago';
  createdAt: string;
}

export interface FirestoreAdminAuditLog {
  id: string;
  actorEmail: string;
  action: string;
  details: string;
  targetId?: string;
  createdAt: string;
}

export interface FirestoreStorePrivateContact {
  storeId: string;
  ownerUid: string;
  cnpj: string;
  contactName: string;
  contactEmail: string;
  contactWhatsapp: string;
}

export function timestampToIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function clampString(value: string | undefined, max: number): string {
  return (value || '').trim().slice(0, max);
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export async function registerRealCreatorInFirestore(params: {
  uid: string;
  email: string;
  name: string;
  tiktokHandle: string;
  tiktokUrl?: string;
  whatsapp: string;
  cpf?: string;
  uf?: string;
  pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
  pixKey?: string;
  followers?: number;
  sampleVideoLinks?: string[];
  inTiktokShop?: boolean;
  hasAffiliateAccess?: boolean;
  proofFileName?: string;
  referredByCode?: string;
  niches?: string[];
  aiTools?: string[];
  portfolioUrl?: string;
  whatsappOptIn?: boolean;
  onboardingPending?: boolean;
  onboardingFocus?: string;
  onboardingObjectives?: string;
}): Promise<{ referralCode: string }> {
  const uid = params.uid;
  const cleanHandle = params.tiktokHandle.startsWith('@')
    ? clampString(params.tiktokHandle, 80)
    : `@${clampString(params.tiktokHandle, 79)}`;
  const cleanName = clampString(params.name, 120) || 'Criador Mansory';
  const baseCode = cleanName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
  const referralCode = `${baseCode || 'CR'}${uid.slice(0, 4).toUpperCase()}`;

  const creatorRef = doc(db, 'creators', uid);
  const privateRef = doc(db, 'creators', uid, 'private', 'contact');
  const scoreRef = doc(db, 'creatorScores', uid);
  const walletRef = doc(db, 'creatorWallets', uid);

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const creatorPayload: Record<string, unknown> = {
    uid,
    name: cleanName,
    tiktokHandle: cleanHandle.length >= 2 ? cleanHandle : '@criador',
    tiktokUrl: clampString(
      params.tiktokUrl || `https://www.tiktok.com/${cleanHandle}`,
      300
    ),
    followers: clampNumber(Number(params.followers || 0), 0, 500000000),
    sampleVideoLinks: (params.sampleVideoLinks || [])
      .map((s) => clampString(s, 300))
      .filter(Boolean)
      .slice(0, 5),
    inTiktokShop: params.inTiktokShop ?? true,
    hasAffiliateAccess: params.hasAffiliateAccess ?? false,
    proofFileName: clampString(params.proofFileName, 200),
    niches: (params.niches && params.niches.length > 0 ? params.niches : [])
      .slice(0, 10)
      .map((s) => clampString(s, 80)),
    aiTools: (params.aiTools && params.aiTools.length > 0 ? params.aiTools : [])
      .slice(0, 12)
      .map((s) => clampString(s, 80)),
    portfolioUrl: clampString(params.portfolioUrl, 300),
    referralCode: clampString(referralCode, 32),
    referredByCode: clampString(params.referredByCode, 32),
    tier: 'Produtor IA' as CreatorTier,
    verificationStatus: 'Em verificação pela equipe',
    strikes: 0,
    availableForSamples: true,
    whatsappOptIn: params.whatsappOptIn ?? true,
    validVideosTotal: 0,
    dailyVideosToday: 0,
    dailyPointsToday: 0,
    gmvTotalBrl: 0,
    onboardingPending: params.onboardingPending ?? false,
    onboardingFocus: clampString(params.onboardingFocus, 200),
    onboardingObjectives: clampString(params.onboardingObjectives, 600),
    createdAt: now,
    updatedAt: now,
  };

  const privatePayload: Record<string, unknown> = {
    uid,
    email: clampString(params.email, 160),
    whatsapp: clampString(params.whatsapp, 40),
    cpf: clampString(params.cpf || '', 24),
    uf: clampString(params.uf || 'SP', 4),
    pixType: clampString(params.pixType || '', 24),
    pixKey: clampString(params.pixKey || '', 160),
    createdAt: now,
    updatedAt: now,
  };

  const scorePayload = {
    creatorUid: uid,
    overallScore: 500,
    levelId: 'prata' as ScoreLevelId,
    videoQuality: 50,
    consistency: 50,
    commercial: 50,
    compliance: 100,
    liveQuality: 50,
    createdAt: now,
    updatedAt: now,
  };

  const walletPayload = {
    creatorUid: uid,
    creditBalanceCC: 0,
    walletVideosBrl: 0,
    walletReferralsLivesBrl: 0,
    totalWithdrawnBrl: 0,
    createdAt: now,
    updatedAt: now,
  };

  batch.set(creatorRef, creatorPayload);
  batch.set(privateRef, privatePayload);
  batch.set(scoreRef, scorePayload);
  batch.set(walletRef, walletPayload);

  try {
    await batch.commit();
    return { referralCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `creators/${uid}`);
  }
}

export async function updateRealCreatorProfileInFirestore(
  uid: string,
  patch: Partial<CreatorRecord>
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const opUpdate: Record<string, unknown> = { updatedAt: now };
  if (patch.name !== undefined) opUpdate.name = clampString(patch.name, 120);
  if (patch.tiktokHandle !== undefined) opUpdate.tiktokHandle = clampString(patch.tiktokHandle, 80);
  if (patch.tiktokUrl !== undefined) opUpdate.tiktokUrl = clampString(patch.tiktokUrl, 300);
  if (patch.followers !== undefined) opUpdate.followers = clampNumber(patch.followers, 0, 500000000);
  if (patch.sampleVideoLinks !== undefined) {
    opUpdate.sampleVideoLinks = patch.sampleVideoLinks
      .map((s) => clampString(s, 300))
      .filter(Boolean)
      .slice(0, 5);
  }
  if (patch.inTiktokShop !== undefined) opUpdate.inTiktokShop = Boolean(patch.inTiktokShop);
  if (patch.hasAffiliateAccess !== undefined) {
    opUpdate.hasAffiliateAccess = Boolean(patch.hasAffiliateAccess);
  }
  if (patch.proofFileName !== undefined) opUpdate.proofFileName = clampString(patch.proofFileName, 200);
  if (patch.referredByCode !== undefined) {
    opUpdate.referredByCode = clampString(patch.referredByCode, 32);
  }
  if (patch.niches !== undefined) opUpdate.niches = patch.niches.slice(0, 10).map((s) => clampString(s, 80));
  if (patch.aiTools !== undefined) opUpdate.aiTools = patch.aiTools.slice(0, 12).map((s) => clampString(s, 80));
  if (patch.portfolioUrl !== undefined) opUpdate.portfolioUrl = clampString(patch.portfolioUrl, 300);
  if (patch.availableForSamples !== undefined) opUpdate.availableForSamples = Boolean(patch.availableForSamples);
  if (patch.whatsappOptIn !== undefined) opUpdate.whatsappOptIn = Boolean(patch.whatsappOptIn);
  if (patch.onboardingPending !== undefined) opUpdate.onboardingPending = Boolean(patch.onboardingPending);
  if (patch.onboardingFocus !== undefined) opUpdate.onboardingFocus = clampString(patch.onboardingFocus, 200);
  if (patch.onboardingObjectives !== undefined) opUpdate.onboardingObjectives = clampString(patch.onboardingObjectives, 600);

  if (Object.keys(opUpdate).length > 1) {
    batch.update(doc(db, 'creators', uid), opUpdate);
  }

  const piiUpdate: Record<string, unknown> = { updatedAt: now };
  if (patch.email !== undefined) piiUpdate.email = clampString(patch.email, 160);
  if (patch.whatsapp !== undefined) piiUpdate.whatsapp = clampString(patch.whatsapp, 40);
  if (patch.cpf !== undefined) piiUpdate.cpf = clampString(patch.cpf, 24);
  if (patch.uf !== undefined) piiUpdate.uf = clampString(patch.uf, 4);
  if (patch.pixType !== undefined) piiUpdate.pixType = clampString(patch.pixType, 24);
  if (patch.pixKey !== undefined) piiUpdate.pixKey = clampString(patch.pixKey, 160);

  if (Object.keys(piiUpdate).length > 1) {
    batch.update(doc(db, 'creators', uid, 'private', 'contact'), piiUpdate);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `creators/${uid}`);
  }
}

export async function fetchCreatorPrivateContact(uid: string): Promise<{
  email: string;
  whatsapp: string;
  cpf: string;
  uf: string;
  pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
  pixKey?: string;
} | null> {
  try {
    const snap = await getDoc(doc(db, 'creators', uid, 'private', 'contact'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      email: String(d.email || ''),
      whatsapp: String(d.whatsapp || ''),
      cpf: String(d.cpf || ''),
      uf: String(d.uf || 'SP'),
      pixType: (d.pixType as 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória') || 'CPF',
      pixKey: String(d.pixKey || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `creators/${uid}/private/contact`);
  }
}

export async function getExistingCreatorSummaryInFirestore(uid: string): Promise<{
  exists: boolean;
  name?: string;
  tiktokHandle?: string;
  onboardingPending?: boolean;
}> {
  try {
    const snap = await getDoc(doc(db, 'creators', uid));
    if (!snap.exists()) return { exists: false };
    const d = snap.data();
    return {
      exists: true,
      name: String(d.name || 'Criador Mansory'),
      tiktokHandle: String(d.tiktokHandle || '@criador'),
      onboardingPending: Boolean(d.onboardingPending),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `creators/${uid}`);
  }
}

export async function getExistingOwnedStoreSummaryInFirestore(uid: string): Promise<{
  exists: boolean;
  storeName?: string;
  verificationStatus?: string;
}> {
  try {
    const q = query(collection(db, 'stores'), where('ownerUid', '==', uid));
    const snap = await getDocs(q);
    if (snap.empty) return { exists: false };
    const first = snap.docs[0].data();
    return {
      exists: true,
      storeName: String(first.name || 'Loja TikTok Shop'),
      verificationStatus: String(first.verificationStatus || 'Em verificação pela equipe'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stores');
  }
}

export async function submitRealVideoInFirestore(params: {
  creatorUid: string;
  creatorName: string;
  storeId?: string;
  productId: string;
  productName: string;
  tiktokUrl: string;
  fileName?: string;
  notes?: string;
}): Promise<{ ok: boolean; message: string; videoId?: string }> {
  const norm = normalizeTikTokVideoUrl(params.tiktokUrl);
  if (!norm.valid) {
    return { ok: false, message: norm.reason || 'Link do TikTok inválido.' };
  }

  const videoId = sanitizeDocId('vid');
  const lockRef = doc(db, 'videoLinkLocks', norm.linkLockId);
  const videoRef = doc(db, 'videoSubmissions', videoId);
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(lockRef, {
    creatorUid: params.creatorUid,
    videoSubmissionId: videoId,
    canonicalUrl: norm.canonicalUrl,
    createdAt: now,
  });

  batch.set(videoRef, {
    id: videoId,
    creatorUid: params.creatorUid,
    creatorName: clampString(params.creatorName, 120) || 'Criador',
    storeId: clampString(params.storeId, 128),
    productId: clampString(params.productId, 128),
    productName: clampString(params.productName, 200),
    tiktokUrl: clampString(params.tiktokUrl, 600),
    canonicalUrl: norm.canonicalUrl,
    linkLockId: norm.linkLockId,
    fileName: clampString(params.fileName || 'video_tiktok.mp4', 200),
    status: 'revisao_humana',
    qualityScore: 0,
    creditsAwarded: 0,
    dailyPointsAwarded: 0,
    feedback: clampString(
      params.notes
        ? `Enviado pelo criador (${params.notes}). Aguardando revisão manual do Admin.`
        : 'Link registrado com trava anti-duplicidade. Aguardando revisão manual do Admin.',
      600
    ),
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return {
      ok: true,
      videoId,
      message:
        'Vídeo enviado com sucesso! O link foi salvo na fila de revisão manual do Admin e os pontos serão liberados após aprovação.',
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('already')) {
      return {
        ok: false,
        message:
          'Este link de vídeo do TikTok já foi enviado anteriormente ou seu perfil ainda está sincronizando. Envie um vídeo inédito.',
      };
    }
    handleFirestoreError(error, OperationType.CREATE, `videoSubmissions/${videoId}`);
  }
}

export async function adminTriageCreatorInFirestore(params: {
  adminEmail: string;
  creatorId: string;
  creatorName: string;
  approve: boolean;
  tier: CreatorTier;
  rejectionReason?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'creators', params.creatorId), {
    verificationStatus: params.approve ? 'Aprovado' : 'Recusado',
    tier: params.tier,
    rejectionReason: params.approve ? '' : clampString(params.rejectionReason || 'Ajuste cadastral necessário', 300),
    updatedAt: now,
  });

  const logId = sanitizeDocId('audit');
  batch.set(doc(db, 'adminAuditLogs', logId), {
    actorEmail: clampString(params.adminEmail, 160),
    action: params.approve ? 'Triagem aprovada' : 'Triagem recusada',
    details: clampString(
      `${params.creatorName} (${params.tier})${!params.approve && params.rejectionReason ? ` · Motivo: ${params.rejectionReason}` : ''}`,
      600
    ),
    targetId: params.creatorId,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `creators/${params.creatorId}`);
  }
}

export async function adminReviewVideoInFirestore(params: {
  adminEmail: string;
  video: VideoSubmission;
  creator: CreatorRecord;
  currentWallet: FirestoreCreatorWallet | null;
  decision: 'aprovado' | 'reprovado' | 'strike';
  qualityScore: number;
  creditsAwarded: number;
  dailyPointsAwarded: number;
  feedback: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const safeQuality = clampNumber(params.qualityScore, 0, 100);
  const safeCredits = params.decision === 'aprovado' ? clampNumber(params.creditsAwarded, 0, 10000) : 0;
  const safeDailyPts = params.decision === 'aprovado' ? clampNumber(params.dailyPointsAwarded, 0, 10000) : 0;

  batch.update(doc(db, 'videoSubmissions', params.video.id), {
    status: params.decision,
    qualityScore: safeQuality,
    creditsAwarded: safeCredits,
    dailyPointsAwarded: safeDailyPts,
    feedback: clampString(params.feedback, 600),
    reviewedByEmail: clampString(params.adminEmail, 160),
    reviewedAt: now,
    updatedAt: now,
  });

  const nextIndicators: ScoreIndicators = { ...params.creator.scoreIndicators };
  let scoreDelta = 0;
  let indicatorKey: keyof ScoreIndicators = 'videoQuality';

  if (params.decision === 'aprovado') {
    scoreDelta = safeQuality >= 90 ? 4 : 2;
    indicatorKey = 'videoQuality';
    nextIndicators.videoQuality = clampNumber(nextIndicators.videoQuality + scoreDelta, 0, 100);
    nextIndicators.consistency = clampNumber(nextIndicators.consistency + 2, 0, 100);

    batch.update(doc(db, 'creators', params.creator.id), {
      validVideosTotal: clampNumber((params.creator.validVideosTotal || 0) + 1, 0, 100000),
      dailyVideosToday: clampNumber((params.creator.dailyVideosToday || 0) + 1, 0, 500),
      dailyPointsToday: clampNumber((params.creator.dailyPointsToday || 0) + safeDailyPts, 0, 100000),
      updatedAt: now,
    });

    const prevCC = params.currentWallet?.creditBalanceCC ?? 0;
    batch.update(doc(db, 'creatorWallets', params.creator.id), {
      creditBalanceCC: clampNumber(prevCC + safeCredits, 0, 10000000),
      updatedAt: now,
    });

    const txId = sanitizeDocId('tx');
    batch.set(doc(db, 'walletTransactions', txId), {
      creatorUid: params.creator.id,
      kind: 'CC',
      type: 'video',
      amount: safeCredits,
      description: clampString(`Vídeo aprovado manualmente · ${params.video.productName}`, 300),
      referenceId: params.video.id,
      status: 'creditado',
      createdAt: now,
    });
  } else if (params.decision === 'strike') {
    scoreDelta = -12;
    indicatorKey = 'compliance';
    nextIndicators.compliance = clampNumber(nextIndicators.compliance - 12, 0, 100);

    batch.update(doc(db, 'creators', params.creator.id), {
      strikes: clampNumber((params.creator.strikes || 0) + 1, 0, 50),
      updatedAt: now,
    });
  } else {
    scoreDelta = -2;
    indicatorKey = 'videoQuality';
    nextIndicators.videoQuality = clampNumber(nextIndicators.videoQuality - 2, 0, 100);
  }

  const nextOverall = computeCreatorScore(nextIndicators, DEFAULT_SCORE_WEIGHTS);
  const nextLevel = getScoreLevel(nextOverall, DEFAULT_SCORE_LEVELS);

  batch.update(doc(db, 'creatorScores', params.creator.id), {
    overallScore: nextOverall,
    levelId: nextLevel.id,
    videoQuality: nextIndicators.videoQuality,
    consistency: nextIndicators.consistency,
    commercial: nextIndicators.commercial,
    compliance: nextIndicators.compliance,
    liveQuality: nextIndicators.liveQuality,
    updatedAt: now,
  });

  const eventId = sanitizeDocId('sev');
  batch.set(doc(db, 'scoreEvents', eventId), {
    creatorUid: params.creator.id,
    creatorName: clampString(params.creator.name, 120),
    indicatorKey,
    delta: scoreDelta,
    reason: clampString(
      params.decision === 'aprovado'
        ? `Vídeo aprovado (${safeQuality}/100) · +${safeCredits} CC · ${params.video.productName}`
        : params.decision === 'strike'
        ? `Strike aplicado na revisão do vídeo · ${params.feedback}`
        : `Vídeo reprovado na revisão manual · ${params.feedback}`,
      400
    ),
    source: params.decision === 'strike' ? 'strike' : 'video',
    contestationStatus: 'none',
    createdAt: now,
    updatedAt: now,
  });

  const logId = sanitizeDocId('audit');
  batch.set(doc(db, 'adminAuditLogs', logId), {
    actorEmail: clampString(params.adminEmail, 160),
    action:
      params.decision === 'aprovado'
        ? 'Vídeo aprovado (revisão manual)'
        : params.decision === 'strike'
        ? 'Strike aplicado em vídeo'
        : 'Vídeo reprovado (revisão manual)',
    details: clampString(
      `${params.creator.name} · ${params.video.productName} · Nota ${safeQuality}/100 · +${safeCredits} CC`,
      600
    ),
    targetId: params.video.id,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `videoSubmissions/${params.video.id}`);
  }
}

export async function adminAdjustCreatorScoreInFirestore(params: {
  adminEmail: string;
  creator: CreatorRecord;
  indicatorKey: keyof ScoreIndicators;
  delta: number;
  reason: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const nextIndicators: ScoreIndicators = { ...params.creator.scoreIndicators };
  nextIndicators[params.indicatorKey] = clampNumber(
    nextIndicators[params.indicatorKey] + params.delta,
    0,
    100
  );
  const nextOverall = computeCreatorScore(nextIndicators, DEFAULT_SCORE_WEIGHTS);
  const nextLevel = getScoreLevel(nextOverall, DEFAULT_SCORE_LEVELS);

  batch.update(doc(db, 'creatorScores', params.creator.id), {
    overallScore: nextOverall,
    levelId: nextLevel.id,
    videoQuality: nextIndicators.videoQuality,
    consistency: nextIndicators.consistency,
    commercial: nextIndicators.commercial,
    compliance: nextIndicators.compliance,
    liveQuality: nextIndicators.liveQuality,
    updatedAt: now,
  });

  const eventId = sanitizeDocId('sev');
  batch.set(doc(db, 'scoreEvents', eventId), {
    creatorUid: params.creator.id,
    creatorName: clampString(params.creator.name, 120),
    indicatorKey: params.indicatorKey,
    delta: clampNumber(params.delta, -100, 100),
    reason: clampString(params.reason, 400),
    source: 'admin',
    contestationStatus: 'none',
    createdAt: now,
    updatedAt: now,
  });

  const logId = sanitizeDocId('audit');
  batch.set(doc(db, 'adminAuditLogs', logId), {
    actorEmail: clampString(params.adminEmail, 160),
    action: 'Ajuste manual de pontuação',
    details: clampString(
      `${params.creator.name} · ${params.indicatorKey} (${params.delta >= 0 ? '+' : ''}${params.delta}) · ${params.reason}`,
      600
    ),
    targetId: params.creator.id,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `creatorScores/${params.creator.id}`);
  }
}

export async function contestRealScoreEventInFirestore(
  eventId: string,
  reason: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'scoreEvents', eventId), {
      contestationStatus: 'pendente',
      contestationReason: clampString(reason, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scoreEvents/${eventId}`);
  }
}

export async function adminResolveRealContestationInFirestore(
  adminEmail: string,
  eventId: string,
  accept: boolean
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'scoreEvents', eventId), {
    contestationStatus: accept ? 'deferida' : 'mantida',
    updatedAt: now,
  });

  const logId = sanitizeDocId('audit');
  batch.set(doc(db, 'adminAuditLogs', logId), {
    actorEmail: clampString(adminEmail, 160),
    action: accept ? 'Contestação deferida' : 'Contestação mantida',
    details: `Evento de pontuação ${eventId}`,
    targetId: eventId,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scoreEvents/${eventId}`);
  }
}

const DEFAULT_BANNER_BY_CATEGORY: Record<string, string> = {
  ...DASHBOARD_STORE_BANNERS_BY_CATEGORY,
};

const DEFAULT_PRODUCT_IMAGE_BY_CATEGORY: Record<string, string> = {
  ...DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY,
};

function sanitizeAssetOrHttpUrl(raw: string | undefined, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  if (trimmed.length > 600) return fallback;
  if (trimmed.startsWith('/assets/aistudio/')) return trimmed;
  if (trimmed.startsWith('/src/assets/')) {
    return resolveDashboardMediaUrl(trimmed, fallback);
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return fallback;
}

/**
 * Commercial terms are defined ONLY by the Mansory administration.
 * Sellers always start on these defaults (also enforced in firestore.rules).
 */
export const DEFAULT_AGENCY_FEE_PCT = 3;
export const DEFAULT_SELLER_PLAN_ID: SellerPlanId = 'starter';

export async function registerRealStoreInFirestore(params: {
  ownerUid: string;
  name: string;
  tiktokShopUrl: string;
  tiktokHandle?: string;
  category: string;
  planId?: SellerPlanId;
  description?: string;
  bannerImageUrl?: string;
  avgCommissionPct: number;
  agencyFeePct: number;
  sampleStockTotal: number;
  minScoreRequired: number;
  acceptsAiVideos: boolean;
  acceptsLives: boolean;
  cnpj: string;
  contactName: string;
  contactEmail: string;
  contactWhatsapp: string;
  operationFocus?: string;
  operationObjectives?: string;
  isAdminDirectApprove?: boolean;
  adminEmail?: string;
}): Promise<{ storeId: string; verificationStatus: StoreVerificationStatus }> {
  const cleanName = clampString(params.name, 160);
  const cleanUrl = clampString(params.tiktokShopUrl, 600);
  const cleanCnpj = clampString(params.cnpj, 24);
  const cleanContactName = clampString(params.contactName, 120);
  const cleanContactEmail = clampString(params.contactEmail, 160);
  const cleanContactWhatsapp = clampString(params.contactWhatsapp, 40);

  if (cleanName.length < 2) {
    throw new Error('Informe o nome oficial da loja no TikTok Shop.');
  }
  if (!/^https?:\/\//i.test(cleanUrl) || cleanUrl.length < 10) {
    throw new Error('Informe um link oficial válido do TikTok Shop começando com https://.');
  }
  if (cleanCnpj.replace(/\D/g, '').length < 11) {
    throw new Error('Informe um CNPJ (14 dígitos) ou CPF empresarial válido para triagem.');
  }
  if (cleanContactName.length < 2 || cleanContactEmail.length < 3 || cleanContactWhatsapp.length < 8) {
    throw new Error('Preencha nome do responsável, e-mail e WhatsApp comercial.');
  }

  const storeId = sanitizeDocId('store');
  const avgPct = clampNumber(Number(params.avgCommissionPct || 15), 1, 60);
  // Non-admin sellers cannot choose the Mansory fee or the plan.
  const agencyPct = params.isAdminDirectApprove
    ? clampNumber(Number(params.agencyFeePct ?? DEFAULT_AGENCY_FEE_PCT), 0, 20)
    : DEFAULT_AGENCY_FEE_PCT;
  const planId: SellerPlanId = params.isAdminDirectApprove
    ? params.planId || DEFAULT_SELLER_PLAN_ID
    : DEFAULT_SELLER_PLAN_ID;
  const creatorNetPct = clampNumber(Number((avgPct - agencyPct).toFixed(1)), 0, 60);
  const category = clampString(params.category || 'Beleza & Skincare', 80);
  const banner = sanitizeAssetOrHttpUrl(
    params.bannerImageUrl,
    DEFAULT_BANNER_BY_CATEGORY[category] || DASHBOARD_MEDIA.storeBeauty
  );

  const verificationStatus: StoreVerificationStatus = params.isAdminDirectApprove
    ? 'Aprovada'
    : 'Em verificação pela equipe';
  const active = Boolean(params.isAdminDirectApprove);

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const storeRef = doc(db, 'stores', storeId);
  const privateRef = doc(db, 'stores', storeId, 'private', 'contact');

  const storePayload: Record<string, unknown> = {
    id: storeId,
    ownerUid: params.ownerUid,
    name: cleanName,
    tiktokHandle: clampString(params.tiktokHandle, 80),
    category,
    planId,
    tiktokShopUrl: cleanUrl,
    description: clampString(
      params.description || `Loja oficial ${cleanName} no TikTok Shop.`,
      600
    ),
    bannerImageUrl: banner,
    avgCommissionPct: avgPct,
    agencyFeePct: agencyPct,
    creatorNetCommissionPct: creatorNetPct,
    sampleStockTotal: clampNumber(Number(params.sampleStockTotal || 0), 0, 100000),
    minScoreRequired: clampNumber(Number(params.minScoreRequired || 0), 0, 1000),
    acceptsAiVideos: Boolean(params.acceptsAiVideos),
    acceptsLives: Boolean(params.acceptsLives),
    verificationStatus,
    operationFocus: clampString(params.operationFocus, 200),
    operationObjectives: clampString(params.operationObjectives, 600),
    active,
    isSponsoredHighlight: false,
    createdAt: now,
    updatedAt: now,
  };

  if (params.isAdminDirectApprove && params.adminEmail) {
    storePayload.reviewedByEmail = clampString(params.adminEmail, 160);
    storePayload.reviewedAt = now;
  }

  batch.set(storeRef, storePayload);
  batch.set(privateRef, {
    storeId,
    ownerUid: params.ownerUid,
    cnpj: cleanCnpj,
    contactName: cleanContactName,
    contactEmail: cleanContactEmail,
    contactWhatsapp: cleanContactWhatsapp,
    createdAt: now,
    updatedAt: now,
  });

  if (params.isAdminDirectApprove && params.adminEmail) {
    batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
      actorEmail: clampString(params.adminEmail, 160),
      action: 'Loja real cadastrada e aprovada pelo Admin',
      details: clampString(`${cleanName} · ${cleanUrl}`, 600),
      targetId: storeId,
      createdAt: now,
    });
  }

  try {
    await batch.commit();
    return { storeId, verificationStatus };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stores/${storeId}`);
  }
}

export async function updateRealStoreInFirestore(params: {
  storeId: string;
  ownerUid: string;
  patch: {
    name?: string;
    tiktokHandle?: string;
    category?: string;
    planId?: SellerPlanId;
    tiktokShopUrl?: string;
    description?: string;
    bannerImageUrl?: string;
    avgCommissionPct?: number;
    agencyFeePct?: number;
    sampleStockTotal?: number;
    minScoreRequired?: number;
    acceptsAiVideos?: boolean;
    acceptsLives?: boolean;
    cnpj?: string;
    contactName?: string;
    contactEmail?: string;
    contactWhatsapp?: string;
  };
  resubmitRejected?: boolean;
  /** Only the administration may change planId / agencyFeePct. */
  actorIsAdmin?: boolean;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const actorIsAdmin = Boolean(params.actorIsAdmin);

  const storeUpdate: Record<string, unknown> = { updatedAt: now };
  if (params.patch.name !== undefined) storeUpdate.name = clampString(params.patch.name, 160);
  if (params.patch.tiktokHandle !== undefined) {
    storeUpdate.tiktokHandle = clampString(params.patch.tiktokHandle, 80);
  }
  if (params.patch.category !== undefined) {
    storeUpdate.category = clampString(params.patch.category, 80);
  }
  if (actorIsAdmin && params.patch.planId !== undefined) storeUpdate.planId = params.patch.planId;
  if (params.patch.tiktokShopUrl !== undefined) {
    storeUpdate.tiktokShopUrl = clampString(params.patch.tiktokShopUrl, 600);
  }
  if (params.patch.description !== undefined) {
    storeUpdate.description = clampString(params.patch.description, 600);
  }
  if (params.patch.bannerImageUrl !== undefined) {
    const cat = params.patch.category || 'Beleza & Skincare';
    storeUpdate.bannerImageUrl = sanitizeAssetOrHttpUrl(
      params.patch.bannerImageUrl,
      DEFAULT_BANNER_BY_CATEGORY[cat] || DASHBOARD_MEDIA.storeBeauty
    );
  }
  const adminChangesFee = actorIsAdmin && params.patch.agencyFeePct !== undefined;
  if (params.patch.avgCommissionPct !== undefined || adminChangesFee) {
    // Read the current terms so a seller edit never resets the fee set by the admin.
    const current = await getDoc(doc(db, 'stores', params.storeId)).catch(() => null);
    const currentData = current?.exists() ? (current.data() as Record<string, unknown>) : {};
    const avgPct = clampNumber(
      Number(params.patch.avgCommissionPct ?? currentData.avgCommissionPct ?? 15),
      1,
      60
    );
    const agencyPct = adminChangesFee
      ? clampNumber(Number(params.patch.agencyFeePct), 0, 20)
      : clampNumber(Number(currentData.agencyFeePct ?? DEFAULT_AGENCY_FEE_PCT), 0, 20);
    storeUpdate.avgCommissionPct = avgPct;
    if (adminChangesFee) storeUpdate.agencyFeePct = agencyPct;
    storeUpdate.creatorNetCommissionPct = clampNumber(
      Number((avgPct - agencyPct).toFixed(1)),
      0,
      60
    );
  }
  if (params.patch.sampleStockTotal !== undefined) {
    storeUpdate.sampleStockTotal = clampNumber(Number(params.patch.sampleStockTotal), 0, 100000);
  }
  if (params.patch.minScoreRequired !== undefined) {
    storeUpdate.minScoreRequired = clampNumber(Number(params.patch.minScoreRequired), 0, 1000);
  }
  if (params.patch.acceptsAiVideos !== undefined) {
    storeUpdate.acceptsAiVideos = Boolean(params.patch.acceptsAiVideos);
  }
  if (params.patch.acceptsLives !== undefined) {
    storeUpdate.acceptsLives = Boolean(params.patch.acceptsLives);
  }
  if (params.resubmitRejected) {
    storeUpdate.verificationStatus = 'Em verificação pela equipe';
    storeUpdate.rejectionReason = '';
  }

  batch.update(doc(db, 'stores', params.storeId), storeUpdate);

  const piiUpdate: Record<string, unknown> = { updatedAt: now };
  if (params.patch.cnpj !== undefined) piiUpdate.cnpj = clampString(params.patch.cnpj, 24);
  if (params.patch.contactName !== undefined) {
    piiUpdate.contactName = clampString(params.patch.contactName, 120);
  }
  if (params.patch.contactEmail !== undefined) {
    piiUpdate.contactEmail = clampString(params.patch.contactEmail, 160);
  }
  if (params.patch.contactWhatsapp !== undefined) {
    piiUpdate.contactWhatsapp = clampString(params.patch.contactWhatsapp, 40);
  }

  if (Object.keys(piiUpdate).length > 1) {
    const privRef = doc(db, 'stores', params.storeId, 'private', 'contact');
    const privSnap = await getDoc(privRef).catch(() => null);
    if (privSnap?.exists()) {
      batch.update(privRef, piiUpdate);
    } else if (
      params.patch.cnpj &&
      params.patch.contactName &&
      params.patch.contactEmail &&
      params.patch.contactWhatsapp
    ) {
      batch.set(privRef, {
        storeId: params.storeId,
        ownerUid: params.ownerUid,
        cnpj: clampString(params.patch.cnpj, 24),
        contactName: clampString(params.patch.contactName, 120),
        contactEmail: clampString(params.patch.contactEmail, 160),
        contactWhatsapp: clampString(params.patch.contactWhatsapp, 40),
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${params.storeId}`);
  }
}

export async function fetchStorePrivateContact(
  storeId: string
): Promise<FirestoreStorePrivateContact | null> {
  try {
    const snap = await getDoc(doc(db, 'stores', storeId, 'private', 'contact'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      storeId: String(d.storeId || storeId),
      ownerUid: String(d.ownerUid || ''),
      cnpj: String(d.cnpj || ''),
      contactName: String(d.contactName || ''),
      contactEmail: String(d.contactEmail || ''),
      contactWhatsapp: String(d.contactWhatsapp || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `stores/${storeId}/private/contact`);
  }
}

export async function adminTriageStoreInFirestore(params: {
  adminEmail: string;
  storeId: string;
  storeName: string;
  decision: 'Aprovada' | 'Recusada' | 'Suspensa';
  rejectionReason?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const isApproved = params.decision === 'Aprovada';
  batch.update(doc(db, 'stores', params.storeId), {
    verificationStatus: params.decision,
    active: isApproved,
    rejectionReason: isApproved
      ? ''
      : clampString(params.rejectionReason || 'Ajuste cadastral ou verificação de CNPJ pendente.', 400),
    reviewedByEmail: clampString(params.adminEmail, 160),
    reviewedAt: now,
    updatedAt: now,
  });

  const actionLabel =
    params.decision === 'Aprovada'
      ? 'Loja TikTok Shop aprovada (painel liberado)'
      : params.decision === 'Suspensa'
      ? 'Loja TikTok Shop suspensa'
      : 'Cadastro de loja TikTok Shop recusado';

  batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
    actorEmail: clampString(params.adminEmail, 160),
    action: actionLabel,
    details: clampString(
      `${params.storeName}${params.rejectionReason ? ` · Motivo: ${params.rejectionReason}` : ''}`,
      600
    ),
    targetId: params.storeId,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${params.storeId}`);
  }
}

export async function adminUpdateStoreCommercialInFirestore(params: {
  adminEmail: string;
  storeId: string;
  storeName: string;
  creatorNetCommissionPct: number;
  agencyFeePct: number;
  isSponsoredHighlight: boolean;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const creatorNet = clampNumber(params.creatorNetCommissionPct, 0, 60);
  const agencyFee = clampNumber(params.agencyFeePct, 0, 20);
  const avgPct = clampNumber(Number((creatorNet + agencyFee).toFixed(1)), 1, 60);

  batch.update(doc(db, 'stores', params.storeId), {
    avgCommissionPct: avgPct,
    agencyFeePct: agencyFee,
    creatorNetCommissionPct: creatorNet,
    isSponsoredHighlight: Boolean(params.isSponsoredHighlight),
    updatedAt: now,
  });

  batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
    actorEmail: clampString(params.adminEmail, 160),
    action: 'Comissão e destaque da loja atualizados',
    details: clampString(
      `${params.storeName} · Criador ${creatorNet}% + Agência ${agencyFee}% · Destaque ${
        params.isSponsoredHighlight ? 'Ativo' : 'Orgânico'
      }`,
      600
    ),
    targetId: params.storeId,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${params.storeId}`);
  }
}

export async function adminSetStorePlanInFirestore(params: {
  adminEmail: string;
  storeId: string;
  storeName: string;
  planId: SellerPlanId;
  planName: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  batch.update(doc(db, 'stores', params.storeId), { planId: params.planId, updatedAt: now });
  batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
    actorEmail: clampString(params.adminEmail, 160),
    action: 'Plano da loja definido pela administração',
    details: clampString(`${params.storeName} → ${params.planName}`, 600),
    targetId: params.storeId,
    createdAt: now,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${params.storeId}`);
  }
}

export async function adminDeleteStoreInFirestore(
  storeId: string,
  storeName: string,
  adminEmail: string
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  batch.delete(doc(db, 'stores', storeId, 'private', 'contact'));
  batch.delete(doc(db, 'stores', storeId));
  batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
    actorEmail: clampString(adminEmail, 160),
    action: 'Loja real removida pelo Admin',
    details: clampString(`${storeName} (${storeId})`, 600),
    targetId: storeId,
    createdAt: now,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stores/${storeId}`);
  }
}

export async function createRealProductInFirestore(params: {
  ownerUid: string;
  storeId: string;
  sellerName: string;
  name: string;
  category: string;
  priceBrl: number;
  imageUrl?: string;
  description?: string;
  tiktokShopUrl: string;
  canonicalUrl?: string;
  tiktokProductId?: string;
  baseCommissionPct: number;
  elevatedCommissionPct: number;
  dailyLimit: number;
  targetValidVideos: number;
  minScoreRequired: number;
  samplesAvailable: number;
  acceptsAiVideos: boolean;
  acceptsLives: boolean;
  extractionStatus?: 'extracted' | 'partial' | 'captcha_protected' | 'manual';
}): Promise<{ productId: string }> {
  const productId = sanitizeDocId('prod');
  const category = clampString(params.category || 'Beleza & Skincare', 80);
  const safeImage = sanitizeAssetOrHttpUrl(
    params.imageUrl,
    DEFAULT_PRODUCT_IMAGE_BY_CATEGORY[category] || DASHBOARD_MEDIA.productSerum
  );
  const cleanUrl = clampString(params.tiktokShopUrl, 600);
  const now = serverTimestamp();

  const payload: Record<string, unknown> = {
    id: productId,
    storeId: params.storeId,
    ownerUid: params.ownerUid,
    name: clampString(params.name, 220),
    sellerName: clampString(params.sellerName, 160),
    category,
    priceBrl: clampNumber(Number(params.priceBrl || 0), 0, 500000),
    imageUrl: safeImage,
    description: clampString(params.description, 800),
    tiktokShopUrl: cleanUrl,
    canonicalUrl: clampString(params.canonicalUrl || cleanUrl, 600),
    tiktokProductId: clampString(params.tiktokProductId, 80),
    affiliateLink: cleanUrl,
    baseCommissionPct: clampNumber(Number(params.baseCommissionPct || 10), 1, 60),
    elevatedCommissionPct: clampNumber(Number(params.elevatedCommissionPct || 15), 1, 60),
    dailyLimit: clampNumber(Number(params.dailyLimit || 3), 1, 500),
    targetValidVideos: clampNumber(Number(params.targetValidVideos || 15), 1, 1000),
    validVideosCount: 0,
    upgraded15Confirmed: false,
    minScoreRequired: clampNumber(Number(params.minScoreRequired || 0), 0, 1000),
    samplesAvailable: clampNumber(Number(params.samplesAvailable || 0), 0, 100000),
    acceptsAiVideos: Boolean(params.acceptsAiVideos),
    acceptsLives: Boolean(params.acceptsLives),
    extractionStatus: params.extractionStatus || 'manual',
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'products', productId), payload);
    return { productId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${productId}`);
  }
}

export async function updateRealProductInFirestore(
  productId: string,
  patch: Partial<{
    name: string;
    category: string;
    priceBrl: number;
    imageUrl: string;
    description: string;
    baseCommissionPct: number;
    elevatedCommissionPct: number;
    dailyLimit: number;
    targetValidVideos: number;
    upgraded15Confirmed: boolean;
    minScoreRequired: number;
    samplesAvailable: number;
    acceptsAiVideos: boolean;
    acceptsLives: boolean;
    active: boolean;
  }>
): Promise<void> {
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) updateData.name = clampString(patch.name, 220);
  if (patch.category !== undefined) updateData.category = clampString(patch.category, 80);
  if (patch.priceBrl !== undefined) updateData.priceBrl = clampNumber(patch.priceBrl, 0, 500000);
  if (patch.imageUrl !== undefined) {
    updateData.imageUrl = sanitizeAssetOrHttpUrl(
      patch.imageUrl,
      DASHBOARD_MEDIA.productSerum
    );
  }
  if (patch.description !== undefined) updateData.description = clampString(patch.description, 800);
  if (patch.baseCommissionPct !== undefined) {
    updateData.baseCommissionPct = clampNumber(patch.baseCommissionPct, 1, 60);
  }
  if (patch.elevatedCommissionPct !== undefined) {
    updateData.elevatedCommissionPct = clampNumber(patch.elevatedCommissionPct, 1, 60);
  }
  if (patch.dailyLimit !== undefined) updateData.dailyLimit = clampNumber(patch.dailyLimit, 1, 500);
  if (patch.targetValidVideos !== undefined) {
    updateData.targetValidVideos = clampNumber(patch.targetValidVideos, 1, 1000);
  }
  if (patch.upgraded15Confirmed !== undefined) {
    updateData.upgraded15Confirmed = Boolean(patch.upgraded15Confirmed);
  }
  if (patch.minScoreRequired !== undefined) {
    updateData.minScoreRequired = clampNumber(patch.minScoreRequired, 0, 1000);
  }
  if (patch.samplesAvailable !== undefined) {
    updateData.samplesAvailable = clampNumber(patch.samplesAvailable, 0, 100000);
  }
  if (patch.acceptsAiVideos !== undefined) {
    updateData.acceptsAiVideos = Boolean(patch.acceptsAiVideos);
  }
  if (patch.acceptsLives !== undefined) updateData.acceptsLives = Boolean(patch.acceptsLives);
  if (patch.active !== undefined) updateData.active = Boolean(patch.active);

  try {
    await updateDoc(doc(db, 'products', productId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function adminToggleProductActiveInFirestore(params: {
  adminEmail: string;
  productId: string;
  productName: string;
  active: boolean;
}): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'products', params.productId), {
    active: Boolean(params.active),
    updatedAt: now,
  });

  batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
    actorEmail: clampString(params.adminEmail, 160),
    action: params.active ? 'Produto real reativado' : 'Produto real pausado pelo Admin',
    details: clampString(`${params.productName} (${params.productId})`, 600),
    targetId: params.productId,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `products/${params.productId}`);
  }
}

export async function deleteRealProductInFirestore(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
  }
}

export async function syncRealStoreToFirestore(store: StoreProfile): Promise<void> {
  if (!store.ownerUid) return;
  await updateRealStoreInFirestore({
    storeId: store.id,
    ownerUid: store.ownerUid,
    patch: {
      name: store.name,
      category: store.category,
      planId: store.planId,
      tiktokShopUrl: store.tiktokShopUrl,
      avgCommissionPct: store.avgCommissionPct,
      agencyFeePct: store.agencyFeePct,
      minScoreRequired: store.minScoreRequired,
    },
  });
}

export async function syncRealProductToFirestore(product: ProductItem): Promise<void> {
  await updateRealProductInFirestore(product.id, {
    name: product.name,
    category: product.category,
    priceBrl: product.priceBrl,
    imageUrl: product.imageUrl,
    baseCommissionPct: product.baseCommissionPct,
    elevatedCommissionPct: product.elevatedCommissionPct,
    minScoreRequired: product.minScoreRequired,
    active: product.active,
  });
}

// =============================================================================
// EXTERNAL TIKTOK SHOP OPERATIONS (COMMISSIONS, OFFICIAL COUPONS, FREE SAMPLES)
// Strictly Seller-owned mutations + atomic externalOperations ledger sync
// =============================================================================

function sanitizeHistoryList(
  list: ExternalOperationHistoryItem[],
  nextEntry?: ExternalOperationHistoryItem
): ExternalOperationHistoryItem[] {
  const combined = nextEntry ? [...list, nextEntry] : [...list];
  return combined.slice(-40).map((item) => ({
    timestamp: clampString(item.timestamp || new Date().toISOString(), 64),
    actor: clampString(item.actor || 'Seller', 160),
    actorRole: item.actorRole,
    action: clampString(item.action, 200),
    ...(item.fromInternal ? { fromInternal: clampString(item.fromInternal, 120) } : {}),
    ...(item.toInternal ? { toInternal: clampString(item.toInternal, 120) } : {}),
    ...(item.fromExternal ? { fromExternal: clampString(item.fromExternal, 120) } : {}),
    ...(item.toExternal ? { toExternal: clampString(item.toExternal, 120) } : {}),
    ...(item.evidence ? { evidence: clampString(item.evidence, 400) } : {}),
  }));
}

function sampleRequestStatusLabels(status: SampleRequestTrackingStatus): {
  internal: string;
  external: string;
} {
  switch (status) {
    case 'amostra_solicitada':
      return {
        internal: 'Amostra solicitada',
        external: 'Solicitação recebida no TikTok Shop (pendente de aprovação)',
      };
    case 'amostra_aprovada':
      return {
        internal: 'Amostra aprovada',
        external: 'Amostra aprovada no TikTok Shop pelo Seller',
      };
    case 'amostra_recusada':
      return {
        internal: 'Amostra recusada',
        external: 'Solicitação recusada no TikTok Shop pelo Seller',
      };
    case 'aguardando_envio':
      return {
        internal: 'Pedido aguardando envio',
        external: 'Amostra aprovada no TikTok Shop · Aguardando envio',
      };
    case 'enviada':
      return {
        internal: 'Pedido enviado',
        external: 'Pedido de amostra enviado no TikTok Shop',
      };
    case 'concluida':
      return {
        internal: 'Entregue / Concluída',
        external: 'Amostra entregue e confirmada no TikTok Shop',
      };
  }
}

export async function createCommissionCampaignInFirestore(params: {
  ownerUid: string;
  actorName: string;
  storeId: string;
  storeName: string;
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
  officialLink?: string;
  initialStatus?: 'Rascunho' | 'Aguardando configuração no TikTok';
}): Promise<{ campaignId: string; operationId: string }> {
  const linkCheck = validateOfficialTikTokLink(params.officialLink || '', false);
  if (!linkCheck.valid) {
    throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');
  }

  const campaignId = sanitizeDocId('ccamp');
  const operationId = sanitizeDocId('extop');
  const now = serverTimestamp();
  const isoNow = new Date().toISOString();

  const hasLink = Boolean(linkCheck.normalized);
  const internalStatus: CommissionInternalStatus = hasLink
    ? 'Link recebido'
    : params.initialStatus || 'Aguardando configuração no TikTok';
  const externalStatusConfirmed: CommissionExternalStatusConfirmed = hasLink
    ? 'Configuração pendente de confirmação'
    : 'Não configurado no TikTok';
  const externalId = extractExternalRefFromUrl(linkCheck.normalized);
  const creatorVisible = hasLink;

  const cleanIds = params.targetCreatorIds.slice(0, 40).map((v) => clampString(v, 128));
  const cleanNames = params.targetCreatorNames.slice(0, 40).map((v) => clampString(v, 120));

  const batch = writeBatch(db);
  batch.set(doc(db, 'commissionCampaigns', campaignId), {
    id: campaignId,
    operationId,
    storeId: clampString(params.storeId, 128),
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    productId: clampString(params.productId, 128),
    productName: clampString(params.productName, 220),
    campaignName: clampString(params.campaignName, 200),
    collaborationMode: params.collaborationMode,
    targetScope: params.targetScope,
    targetCreatorIds: cleanIds,
    targetCreatorNames: cleanNames,
    currentCommissionPct: clampNumber(params.currentCommissionPct, 0, 80),
    desiredCommissionPct: clampNumber(params.desiredCommissionPct, 1, 80),
    startDate: clampString(params.startDate, 32),
    endDate: clampString(params.endDate, 32),
    commercialRules: clampString(params.commercialRules, 1000),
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
  });

  const initialHistory = sanitizeHistoryList([
    {
      timestamp: isoNow,
      actor: params.actorName,
      actorRole: 'Seller',
      action: hasLink
        ? 'Campanha de comissão criada com link oficial TikTok Shop'
        : 'Campanha de comissão criada na Mansory aguardando configuração no TikTok Shop',
      toInternal: internalStatus,
      toExternal: externalStatusConfirmed,
      evidence: externalId ? `Ref. externa: ${externalId}` : undefined,
    },
  ]);

  batch.set(doc(db, 'externalOperations', operationId), {
    id: operationId,
    externalId,
    storeId: clampString(params.storeId, 128),
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    productId: clampString(params.productId, 128),
    productName: clampString(params.productName, 220),
    creatorId: cleanIds[0] || '',
    creatorName: cleanNames.join(', ').slice(0, 160) || 'Grupo elegível',
    operationType: 'comissao',
    referenceId: campaignId,
    referenceTitle: clampString(params.campaignName, 220),
    officialLink: linkCheck.normalized,
    internalStatus,
    externalStatusConfirmed,
    divergenceFlag: false,
    divergenceNote: '',
    confirmedBy: '',
    confirmationEvidence: '',
    confirmationSource: 'pending',
    creatorVisible,
    history: initialHistory,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return { campaignId, operationId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `commissionCampaigns/${campaignId}`);
  }
}

export async function updateCommissionCampaignInFirestore(params: {
  campaign: CommissionCampaign;
  existingHistory: ExternalOperationHistoryItem[];
  actorName: string;
  actionLabel: string;
  patch: {
    officialLink?: string;
    externalId?: string;
    internalStatus?: CommissionInternalStatus;
    externalStatusConfirmed?: CommissionExternalStatusConfirmed;
    confirmedBy?: string;
    confirmationEvidence?: string;
    confirmationSource?: ExternalConfirmationSource;
    creatorVisible?: boolean;
  };
}): Promise<void> {
  const nextLinkRaw =
    params.patch.officialLink !== undefined
      ? params.patch.officialLink
      : params.campaign.officialLink;
  const linkCheck = validateOfficialTikTokLink(nextLinkRaw, false);
  if (!linkCheck.valid) {
    throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');
  }

  const nextInternal = params.patch.internalStatus ?? params.campaign.internalStatus;
  const nextExternal =
    params.patch.externalStatusConfirmed ?? params.campaign.externalStatusConfirmed;
  const nextExternalId =
    params.patch.externalId !== undefined
      ? clampString(params.patch.externalId, 128)
      : params.campaign.externalId || extractExternalRefFromUrl(linkCheck.normalized);
  const nextSource = params.patch.confirmationSource ?? params.campaign.confirmationSource;
  const nextCreatorVisible =
    params.patch.creatorVisible !== undefined
      ? params.patch.creatorVisible
      : Boolean(linkCheck.normalized) &&
        !['Rascunho', 'Cancelada', 'Erro de validação'].includes(nextInternal);
  const nextConfirmedBy = clampString(
    params.patch.confirmedBy ?? params.campaign.confirmedBy ?? params.actorName,
    160
  );
  const nextEvidence = clampString(
    params.patch.confirmationEvidence ?? params.campaign.confirmationEvidence ?? '',
    400
  );
  const isoNow = new Date().toISOString();
  const now = serverTimestamp();

  const nextHistory = sanitizeHistoryList(params.existingHistory, {
    timestamp: isoNow,
    actor: nextConfirmedBy || params.actorName,
    actorRole: 'Seller',
    action: params.actionLabel,
    fromInternal: params.campaign.internalStatus,
    toInternal: nextInternal,
    fromExternal: params.campaign.externalStatusConfirmed,
    toExternal: nextExternal,
    evidence: nextEvidence || (nextExternalId ? `Ref. ${nextExternalId}` : undefined),
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'commissionCampaigns', params.campaign.id), {
    officialLink: linkCheck.normalized,
    externalId: nextExternalId,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    confirmedBy: nextConfirmedBy,
    confirmedAt: isoNow,
    confirmationEvidence: nextEvidence,
    confirmationSource: nextSource,
    creatorVisible: nextCreatorVisible,
    updatedAt: now,
  });

  batch.update(doc(db, 'externalOperations', params.campaign.operationId), {
    externalId: nextExternalId,
    officialLink: linkCheck.normalized,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    divergenceFlag: nextExternal === 'Divergência detectada',
    confirmedBy: nextConfirmedBy,
    confirmationEvidence: nextEvidence,
    confirmationSource: nextSource,
    creatorVisible: nextCreatorVisible,
    history: nextHistory,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `commissionCampaigns/${params.campaign.id}`);
  }
}

export async function createOfficialCouponInFirestore(params: {
  ownerUid: string;
  actorName: string;
  storeId: string;
  storeName: string;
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
}): Promise<{ couponId: string; operationId: string }> {
  const linkCheck = validateOfficialTikTokLink(params.officialLink || '', false);
  if (!linkCheck.valid) {
    throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');
  }

  const couponId = sanitizeDocId('ocpn');
  const operationId = sanitizeDocId('extop');
  const now = serverTimestamp();
  const isoNow = new Date().toISOString();
  const hasLink = Boolean(linkCheck.normalized);
  const confirmed = Boolean(params.confirmedInTikTok);

  const internalStatus: OfficialCouponInternalStatus = confirmed
    ? 'Disponível para Creators'
    : hasLink
    ? 'Link recebido'
    : 'Aguardando configuração no TikTok';
  const externalStatusConfirmed: OfficialCouponExternalStatusConfirmed = confirmed
    ? 'Cupom confirmado no TikTok Shop'
    : 'Não confirmado no TikTok';
  const extId = clampString(
    params.externalId || extractExternalRefFromUrl(linkCheck.normalized),
    128
  );
  const creatorVisible = confirmed || hasLink;

  const batch = writeBatch(db);
  batch.set(doc(db, 'officialCoupons', couponId), {
    id: couponId,
    operationId,
    storeId: clampString(params.storeId, 128),
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    couponName: clampString(params.couponName, 200),
    eligibleProducts: clampString(params.eligibleProducts, 400),
    discountType: params.discountType,
    discountValue: clampNumber(params.discountValue, 0.01, 50000),
    minPurchaseBrl: clampNumber(params.minPurchaseBrl, 0, 500000),
    availableQuantity: clampNumber(Math.round(params.availableQuantity), 0, 1000000),
    validUntil: clampString(params.validUntil, 32),
    officialLink: linkCheck.normalized,
    couponCodeRef: clampString(params.couponCodeRef, 80),
    externalId: extId,
    internalStatus,
    externalStatusConfirmed,
    confirmedBy: confirmed ? clampString(params.actorName, 160) : '',
    confirmedAt: confirmed ? isoNow : '',
    confirmationEvidence: clampString(params.confirmationEvidence, 400),
    creatorVisible,
    createdAt: now,
    updatedAt: now,
  });

  const history = sanitizeHistoryList([
    {
      timestamp: isoNow,
      actor: params.actorName,
      actorRole: 'Seller',
      action: confirmed
        ? 'Cupom oficial TikTok Shop registrado com confirmação do Seller'
        : 'Cupom registrado aguardando configuração/confirmação no TikTok Shop',
      toInternal: internalStatus,
      toExternal: externalStatusConfirmed,
      evidence: clampString(params.confirmationEvidence || extId, 400) || undefined,
    },
  ]);

  batch.set(doc(db, 'externalOperations', operationId), {
    id: operationId,
    externalId: extId,
    storeId: clampString(params.storeId, 128),
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    productId: '',
    productName: clampString(params.eligibleProducts, 220),
    creatorId: '',
    creatorName: 'Todos os Creators elegíveis',
    operationType: 'cupom',
    referenceId: couponId,
    referenceTitle: clampString(params.couponName, 220),
    officialLink: linkCheck.normalized,
    internalStatus,
    externalStatusConfirmed,
    divergenceFlag: false,
    divergenceNote: '',
    confirmedBy: confirmed ? clampString(params.actorName, 160) : '',
    confirmationEvidence: clampString(params.confirmationEvidence, 400),
    confirmationSource: confirmed ? 'seller_manual' : 'pending',
    creatorVisible,
    history,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return { couponId, operationId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `officialCoupons/${couponId}`);
  }
}

export async function updateOfficialCouponInFirestore(params: {
  coupon: OfficialTikTokCoupon;
  existingHistory: ExternalOperationHistoryItem[];
  actorName: string;
  actionLabel: string;
  patch: {
    officialLink?: string;
    externalId?: string;
    internalStatus?: OfficialCouponInternalStatus;
    externalStatusConfirmed?: OfficialCouponExternalStatusConfirmed;
    confirmedBy?: string;
    confirmationEvidence?: string;
    creatorVisible?: boolean;
  };
}): Promise<void> {
  const nextLinkRaw =
    params.patch.officialLink !== undefined ? params.patch.officialLink : params.coupon.officialLink;
  const linkCheck = validateOfficialTikTokLink(nextLinkRaw, false);
  if (!linkCheck.valid) {
    throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');
  }

  const nextInternal = params.patch.internalStatus ?? params.coupon.internalStatus;
  const nextExternal =
    params.patch.externalStatusConfirmed ?? params.coupon.externalStatusConfirmed;
  const nextExtId = clampString(
    params.patch.externalId ?? params.coupon.externalId ?? extractExternalRefFromUrl(linkCheck.normalized),
    128
  );
  const nextConfirmedBy = clampString(
    params.patch.confirmedBy ?? params.coupon.confirmedBy ?? params.actorName,
    160
  );
  const nextEvidence = clampString(
    params.patch.confirmationEvidence ?? params.coupon.confirmationEvidence ?? '',
    400
  );
  const nextVisible =
    params.patch.creatorVisible !== undefined
      ? params.patch.creatorVisible
      : !['Rascunho', 'Cancelado', 'Expirado', 'Erro de validação'].includes(nextInternal);
  const isoNow = new Date().toISOString();
  const now = serverTimestamp();

  const nextHistory = sanitizeHistoryList(params.existingHistory, {
    timestamp: isoNow,
    actor: nextConfirmedBy || params.actorName,
    actorRole: 'Seller',
    action: params.actionLabel,
    fromInternal: params.coupon.internalStatus,
    toInternal: nextInternal,
    fromExternal: params.coupon.externalStatusConfirmed,
    toExternal: nextExternal,
    evidence: nextEvidence || undefined,
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'officialCoupons', params.coupon.id), {
    officialLink: linkCheck.normalized,
    externalId: nextExtId,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    confirmedBy: nextConfirmedBy,
    confirmedAt: isoNow,
    confirmationEvidence: nextEvidence,
    creatorVisible: nextVisible,
    updatedAt: now,
  });

  batch.update(doc(db, 'externalOperations', params.coupon.operationId), {
    externalId: nextExtId,
    officialLink: linkCheck.normalized,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    divergenceFlag: nextExternal === 'Divergência detectada',
    confirmedBy: nextConfirmedBy,
    confirmationEvidence: nextEvidence,
    confirmationSource:
      nextExternal === 'Cupom confirmado no TikTok Shop' ? 'seller_manual' : 'pending',
    creatorVisible: nextVisible,
    history: nextHistory,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `officialCoupons/${params.coupon.id}`);
  }
}

export async function createSampleCampaignInFirestore(params: {
  ownerUid: string;
  actorName: string;
  storeId: string;
  storeName: string;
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
  collaborationMode: 'Open Collaboration' | 'Target Collaboration';
  approvalMode: 'manual' | 'automatic';
  officialLink?: string;
  confirmedInTikTok?: boolean;
  confirmationEvidence?: string;
}): Promise<{ campaignId: string; operationId: string }> {
  const linkCheck = validateOfficialTikTokLink(params.officialLink || '', false);
  if (!linkCheck.valid) {
    throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');
  }

  const campaignId = sanitizeDocId('scamp');
  const operationId = sanitizeDocId('extop');
  const now = serverTimestamp();
  const isoNow = new Date().toISOString();
  const hasLink = Boolean(linkCheck.normalized);
  const confirmed = Boolean(params.confirmedInTikTok) && hasLink;

  const internalStatus: SampleCampaignInternalStatus = confirmed
    ? 'Disponível para solicitação no TikTok'
    : hasLink
    ? 'Link recebido'
    : 'Aguardando configuração no TikTok';
  const externalStatusConfirmed: SampleCampaignExternalStatusConfirmed = confirmed
    ? 'Free Samples habilitado e confirmado'
    : 'Não configurado no TikTok';
  const extId = extractExternalRefFromUrl(linkCheck.normalized);
  const creatorVisible = hasLink;

  const safeImg = sanitizeAssetOrHttpUrl(
    params.productImageUrl,
    DASHBOARD_MEDIA.productBbCream
  );

  const batch = writeBatch(db);
  batch.set(doc(db, 'sampleCampaigns', campaignId), {
    id: campaignId,
    operationId,
    storeId: clampString(params.storeId, 128),
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    productId: clampString(params.productId, 128),
    productName: clampString(params.productName, 220),
    productImageUrl: safeImg,
    productDescription: clampString(params.productDescription, 800),
    commissionPct: clampNumber(params.commissionPct, 0, 80),
    sampleQuantity: clampNumber(Math.round(params.sampleQuantity), 0, 100000),
    eligibleCreatorsScope: clampString(params.eligibleCreatorsScope, 200),
    minScoreRequired: clampNumber(Math.round(params.minScoreRequired), 0, 1000),
    deadline: clampString(params.deadline, 32),
    rules: clampString(params.rules, 1000),
    collaborationMode: params.collaborationMode,
    approvalMode: params.approvalMode,
    officialLink: linkCheck.normalized,
    externalId: extId,
    internalStatus,
    externalStatusConfirmed,
    confirmedBy: confirmed ? clampString(params.actorName, 160) : '',
    confirmedAt: confirmed ? isoNow : '',
    confirmationEvidence: clampString(params.confirmationEvidence, 400),
    requests: [],
    creatorVisible,
    createdAt: now,
    updatedAt: now,
  });

  const history = sanitizeHistoryList([
    {
      timestamp: isoNow,
      actor: params.actorName,
      actorRole: 'Seller',
      action: confirmed
        ? 'Campanha de amostras criada com Free Samples confirmado e link oficial'
        : hasLink
        ? 'Campanha de amostras criada com link oficial aguardando confirmação'
        : 'Campanha de amostras criada aguardando habilitação de Free Samples no TikTok Shop',
      toInternal: internalStatus,
      toExternal: externalStatusConfirmed,
      evidence: clampString(params.confirmationEvidence || extId, 400) || undefined,
    },
  ]);

  batch.set(doc(db, 'externalOperations', operationId), {
    id: operationId,
    externalId: extId,
    storeId: clampString(params.storeId, 128),
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    productId: clampString(params.productId, 128),
    productName: clampString(params.productName, 220),
    creatorId: '',
    creatorName: clampString(params.eligibleCreatorsScope, 160),
    operationType: 'amostra',
    referenceId: campaignId,
    referenceTitle: clampString(`Amostras Grátis TikTok Shop — ${params.productName}`, 220),
    officialLink: linkCheck.normalized,
    internalStatus,
    externalStatusConfirmed,
    divergenceFlag: false,
    divergenceNote: '',
    confirmedBy: confirmed ? clampString(params.actorName, 160) : '',
    confirmationEvidence: clampString(params.confirmationEvidence, 400),
    confirmationSource: confirmed ? 'seller_manual' : 'pending',
    creatorVisible,
    history,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return { campaignId, operationId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sampleCampaigns/${campaignId}`);
  }
}

export async function updateSampleCampaignInFirestore(params: {
  campaign: SampleTikTokCampaign;
  existingHistory: ExternalOperationHistoryItem[];
  actorName: string;
  actionLabel: string;
  patch: {
    officialLink?: string;
    externalId?: string;
    internalStatus?: SampleCampaignInternalStatus;
    externalStatusConfirmed?: SampleCampaignExternalStatusConfirmed;
    confirmedBy?: string;
    confirmationEvidence?: string;
    creatorVisible?: boolean;
  };
}): Promise<void> {
  const nextLinkRaw =
    params.patch.officialLink !== undefined
      ? params.patch.officialLink
      : params.campaign.officialLink;
  const linkCheck = validateOfficialTikTokLink(nextLinkRaw, false);
  if (!linkCheck.valid) {
    throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');
  }

  const nextInternal = params.patch.internalStatus ?? params.campaign.internalStatus;
  const nextExternal =
    params.patch.externalStatusConfirmed ?? params.campaign.externalStatusConfirmed;
  const nextExtId = clampString(
    params.patch.externalId ??
      params.campaign.externalId ??
      extractExternalRefFromUrl(linkCheck.normalized),
    128
  );
  const nextConfirmedBy = clampString(
    params.patch.confirmedBy ?? params.campaign.confirmedBy ?? params.actorName,
    160
  );
  const nextEvidence = clampString(
    params.patch.confirmationEvidence ?? params.campaign.confirmationEvidence ?? '',
    400
  );
  const nextVisible =
    params.patch.creatorVisible !== undefined
      ? params.patch.creatorVisible
      : Boolean(linkCheck.normalized) &&
        !['Rascunho', 'Cancelada', 'Erro de validação'].includes(nextInternal);
  const isoNow = new Date().toISOString();
  const now = serverTimestamp();

  const nextHistory = sanitizeHistoryList(params.existingHistory, {
    timestamp: isoNow,
    actor: nextConfirmedBy || params.actorName,
    actorRole: 'Seller',
    action: params.actionLabel,
    fromInternal: params.campaign.internalStatus,
    toInternal: nextInternal,
    fromExternal: params.campaign.externalStatusConfirmed,
    toExternal: nextExternal,
    evidence: nextEvidence || undefined,
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'sampleCampaigns', params.campaign.id), {
    officialLink: linkCheck.normalized,
    externalId: nextExtId,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    confirmedBy: nextConfirmedBy,
    confirmedAt: isoNow,
    confirmationEvidence: nextEvidence,
    creatorVisible: nextVisible,
    updatedAt: now,
  });

  batch.update(doc(db, 'externalOperations', params.campaign.operationId), {
    externalId: nextExtId,
    officialLink: linkCheck.normalized,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    divergenceFlag: nextExternal === 'Divergência detectada',
    confirmedBy: nextConfirmedBy,
    confirmationEvidence: nextEvidence,
    confirmationSource:
      nextExternal === 'Free Samples habilitado e confirmado' ? 'seller_manual' : 'pending',
    creatorVisible: nextVisible,
    history: nextHistory,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sampleCampaigns/${params.campaign.id}`);
  }
}

export async function recordSampleRequestTrackInFirestore(params: {
  campaign: SampleTikTokCampaign;
  ownerUid: string;
  existingRequest?: SampleTikTokRequestTrack;
  existingRequestHistory?: ExternalOperationHistoryItem[];
  creatorId: string;
  creatorName: string;
  externalOrderId: string;
  status: SampleRequestTrackingStatus;
  trackingRef?: string;
  confirmedBy: string;
  evidence: string;
}): Promise<{ requestId: string; operationId: string }> {
  const isoNow = new Date().toISOString();
  const now = serverTimestamp();
  const requestId = params.existingRequest?.requestId || sanitizeDocId('sreq');
  const operationId = params.existingRequest?.operationId || sanitizeDocId('extop');
  const labels = sampleRequestStatusLabels(params.status);

  const trackRecord: SampleTikTokRequestTrack = {
    requestId,
    operationId,
    creatorId: clampString(params.creatorId || 'creator-externo', 128),
    creatorName: clampString(params.creatorName, 160),
    externalOrderId: clampString(params.externalOrderId, 128),
    status: params.status,
    trackingRef: clampString(params.trackingRef, 128),
    confirmedBy: clampString(params.confirmedBy, 160),
    confirmedAt: isoNow,
    evidence: clampString(params.evidence, 400),
    updatedAt: isoNow,
  };

  const nextRequests = params.existingRequest
    ? params.campaign.requests.map((r) => (r.requestId === requestId ? trackRecord : r))
    : [trackRecord, ...params.campaign.requests].slice(0, 60);

  const prevLabels = params.existingRequest
    ? sampleRequestStatusLabels(params.existingRequest.status)
    : undefined;

  const history = sanitizeHistoryList(params.existingRequestHistory || [], {
    timestamp: isoNow,
    actor: trackRecord.confirmedBy,
    actorRole: 'Seller',
    action: params.existingRequest
      ? `Status do pedido de amostra atualizado pelo Seller: ${labels.internal}`
      : `Solicitação/pedido de amostra registrado pelo Seller: ${labels.internal}`,
    fromInternal: prevLabels?.internal,
    toInternal: labels.internal,
    fromExternal: prevLabels?.external,
    toExternal: labels.external,
    evidence: trackRecord.evidence || trackRecord.externalOrderId || undefined,
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'sampleCampaigns', params.campaign.id), {
    requests: nextRequests,
    updatedAt: now,
  });

  if (params.existingRequest?.operationId) {
    batch.update(doc(db, 'externalOperations', operationId), {
      externalId: trackRecord.externalOrderId || '',
      internalStatus: labels.internal,
      externalStatusConfirmed: labels.external,
      confirmedBy: trackRecord.confirmedBy,
      confirmationEvidence: trackRecord.evidence,
      confirmationSource: 'seller_manual',
      history,
      updatedAt: now,
    });
  } else {
    batch.set(doc(db, 'externalOperations', operationId), {
      id: operationId,
      externalId: trackRecord.externalOrderId || '',
      storeId: clampString(params.campaign.storeId, 128),
      storeName: clampString(params.campaign.storeName, 160),
      ownerUid: params.ownerUid,
      productId: clampString(params.campaign.productId, 128),
      productName: clampString(params.campaign.productName, 220),
      creatorId: trackRecord.creatorId,
      creatorName: trackRecord.creatorName,
      operationType: 'pedido_amostra',
      referenceId: params.campaign.id,
      referenceTitle: clampString(
        `Pedido de Amostra — ${trackRecord.creatorName} (${params.campaign.productName})`,
        220
      ),
      officialLink: params.campaign.officialLink || '',
      internalStatus: labels.internal,
      externalStatusConfirmed: labels.external,
      divergenceFlag: false,
      divergenceNote: '',
      confirmedBy: trackRecord.confirmedBy,
      confirmationEvidence: trackRecord.evidence,
      confirmationSource: 'seller_manual',
      creatorVisible: true,
      history,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    return { requestId, operationId };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sampleCampaigns/${params.campaign.id}`);
  }
}

export async function adminFlagExternalOperationDivergenceInFirestore(params: {
  operationId: string;
  adminEmail: string;
  existingHistory: ExternalOperationHistoryItem[];
  divergenceFlag: boolean;
  divergenceNote: string;
}): Promise<void> {
  const isoNow = new Date().toISOString();
  const now = serverTimestamp();
  const cleanNote = clampString(params.divergenceNote, 500);

  const nextHistory = sanitizeHistoryList(params.existingHistory, {
    timestamp: isoNow,
    actor: clampString(params.adminEmail, 160),
    actorRole: 'Admin',
    action: params.divergenceFlag
      ? 'Divergência entre Mansory e TikTok Shop sinalizada para revisão do Seller'
      : 'Sinalização de divergência encerrada na auditoria Admin',
    evidence: cleanNote || undefined,
  });

  const batch = writeBatch(db);
  // Strictly audit-only fields (cannot mutate Seller store config or confirmed TikTok status)
  batch.update(doc(db, 'externalOperations', params.operationId), {
    divergenceFlag: Boolean(params.divergenceFlag),
    divergenceNote: cleanNote,
    history: nextHistory,
    updatedAt: now,
  });

  batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
    actorEmail: clampString(params.adminEmail, 160),
    action: params.divergenceFlag
      ? 'Divergência sinalizada em Operação TikTok Shop'
      : 'Divergência resolvida na auditoria TikTok Shop',
    details: clampString(`${params.operationId} · ${cleanNote || 'Sem observação adicional'}`, 600),
    targetId: params.operationId,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `externalOperations/${params.operationId}`);
  }
}

export const DEFAULT_COMMUNITY_CONFIG: CommunityConfig = {
  id: 'community',
  supportWhatsappUrl: '',
  supportLabel: 'Falar com o Suporte no WhatsApp',
  groups: [
    {
      id: 'avisos',
      title: 'Avisos Gerais e Triagem',
      description: 'Comunicados oficiais da equipe Mansory, novidades da rede e suporte para novos criadores.',
      url: '',
      active: true,
    },
    {
      id: 'briefings',
      title: 'Diretrizes e Produtos em Alta',
      description: 'Alertas de campanhas, produtos com comissão elevada e orientações de roteiro.',
      url: '',
      active: true,
    },
    {
      id: 'lives',
      title: 'Clube ao Vivo e Comunidade',
      description: 'Espaço de troca com outros criadores, convites de lives e avisos de eventos.',
      url: '',
      active: true,
    },
  ],
};

export function normalizeCommunityGroupUrl(raw: string): { valid: boolean; url: string; reason?: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { valid: true, url: '' };
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  if (/^http:\/\//i.test(candidate)) {
    candidate = candidate.replace(/^http:\/\//i, 'https://');
  }
  if (candidate.length < 10 || candidate.length > 400 || /\s/.test(candidate)) {
    return { valid: false, url: '', reason: 'Informe um link HTTPS válido sem espaços (máx. 400 caracteres).' };
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
      return { valid: false, url: '', reason: 'O link do grupo precisa começar com https:// e ter um domínio válido.' };
    }
    return { valid: true, url: candidate.slice(0, 400) };
  } catch {
    return { valid: false, url: '', reason: 'Formato de link inválido. Exemplo: https://chat.whatsapp.com/...' };
  }
}

export function normalizeWhatsappSupportUrl(raw: string): { valid: boolean; url: string; reason?: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { valid: true, url: '' };

  // Accept raw phone numbers (e.g. (11) 99999-9999 or 5511999999999) and convert to https://wa.me/
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!/[a-zA-Z]/.test(trimmed) && digitsOnly.length >= 10 && digitsOnly.length <= 15) {
    const withCountry = digitsOnly.length <= 11 ? `55${digitsOnly}` : digitsOnly;
    return { valid: true, url: `https://wa.me/${withCountry}` };
  }

  return normalizeCommunityGroupUrl(trimmed);
}

export async function saveCommunityConfigInFirestore(params: {
  adminEmail: string;
  supportWhatsappUrl: string;
  supportLabel: string;
  groups: CommunityGroupConfig[];
}): Promise<CommunityConfig> {
  const now = serverTimestamp();

  const normSupport = normalizeWhatsappSupportUrl(params.supportWhatsappUrl);
  if (!normSupport.valid) {
    throw new Error(normSupport.reason || 'Link de suporte WhatsApp inválido.');
  }

  const sanitizedGroups: CommunityGroupConfig[] = [];
  for (let i = 0; i < Math.min(params.groups.length, 10); i += 1) {
    const g = params.groups[i];
    const title = clampString(g.title, 100);
    if (!title) continue;
    const normUrl = normalizeCommunityGroupUrl(g.url);
    if (!normUrl.valid) {
      throw new Error(`Grupo "${title}": ${normUrl.reason || 'link inválido.'}`);
    }
    const cleanId = (g.id || `grp_${i + 1}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48) || `grp_${i + 1}`;
    sanitizedGroups.push({
      id: cleanId,
      title,
      description: clampString(g.description, 260),
      url: normUrl.url,
      active: Boolean(g.active),
    });
  }

  const supportLabel = clampString(params.supportLabel, 80) || 'Falar com o Suporte no WhatsApp';
  const adminEmail = clampString(params.adminEmail, 160);

  const batch = writeBatch(db);
  batch.set(doc(db, 'platformConfig', 'community'), {
    id: 'community',
    supportWhatsappUrl: normSupport.url,
    supportLabel,
    groups: sanitizedGroups,
    updatedByEmail: adminEmail,
    updatedAt: now,
  });

  const activeWithUrlCount = sanitizedGroups.filter((g) => g.active && g.url).length;
  batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
    actorEmail: adminEmail,
    action: 'Links da Comunidade e Suporte atualizados',
    details: clampString(
      `${activeWithUrlCount} grupo(s) ativo(s) com link configurado · Suporte WhatsApp: ${normSupport.url ? 'configurado' : 'não definido'}`,
      600
    ),
    targetId: 'community',
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformConfig/community');
  }

  return {
    id: 'community',
    supportWhatsappUrl: normSupport.url,
    supportLabel,
    groups: sanitizedGroups,
    updatedByEmail: adminEmail,
    updatedAt: new Date().toISOString(),
  };
}

