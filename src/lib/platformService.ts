/**
 * Mansory data service (Supabase). Replaces the Firestore service.
 *
 * Security lives in the database (supabase/migrations): RLS decides who sees
 * and writes each row, and private.guard_* triggers enforce business rules
 * (only admins change fees/plans/approvals, scores, wallets...). This module
 * only shapes payloads and turns database errors into Portuguese messages.
 */
import { sanitizeFilterRules } from './campaignFilterRules.ts';
import type { CampaignCreatorFilterRules } from '../state/types.ts';
import { PostalAddress, addressFromRow, addressToRow } from './address.ts';
import { supabase } from './supabase.ts';
import { normalizeTikTokVideoUrl } from './tiktokLinks.ts';
import { dateOrNull, isoOrNull, rowIso, toDb, uuidOrNull } from './rows.ts';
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

// ─── Record types (shared with the auth/data context) ─────────────────────────
export interface CreatorWalletRecord {
  creatorUid: string;
  creditBalanceCC: number;
  walletVideosBrl: number;
  walletReferralsLivesBrl: number;
  totalWithdrawnBrl: number;
  updatedAt?: string;
}

export interface CreatorScoreRecord {
  creatorUid: string;
  overallScore: number;
  levelId: ScoreLevelId;
  videoQuality: number;
  consistency: number;
  commercial: number;
  compliance: number;
  liveQuality: number;
}

export interface WalletTxRecord {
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

export interface AdminAuditLogRecord {
  id: string;
  actorEmail: string;
  action: string;
  details: string;
  targetId?: string;
  createdAt: string;
}

export interface StorePrivateContactRecord {
  storeId: string;
  ownerUid: string;
  cnpj: string;
  contactName: string;
  contactEmail: string;
  contactWhatsapp: string;
}

/** Fired after every successful write so the data context reloads. */
export const DATA_CHANGED_EVENT = 'mansory:data-changed';
function changed() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
}

export function toIso(value: unknown): string {
  return rowIso(value);
}

function clampString(value: string | undefined | null, max: number): string {
  return (value || '').trim().slice(0, max);
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

// ─── Errors ───────────────────────────────────────────────────────────────────
interface DbError {
  code?: string;
  message?: string;
  details?: string;
}

/** Turns a Postgres/PostgREST error into a Portuguese message and throws it. */
function fail(error: DbError | null | undefined, context: string): never {
  const code = error?.code || '';
  const text = `${error?.message || ''} ${error?.details || ''}`;
  let message = `Não foi possível concluir (${context}). Tente novamente.`;
  if (code === '23505') {
    if (/tiktok_handle/i.test(text)) message = 'Este @ do TikTok já está cadastrado na Mansory.';
    else if (/creators_pkey/i.test(text)) message = 'Você já tem um perfil de creator nesta conta.';
    else if (/canonical/i.test(text)) message = 'Este link de vídeo do TikTok já foi enviado. Envie um vídeo inédito.';
    else if (/idempotency/i.test(text)) message = 'Este lançamento já foi registrado.';
    else message = 'Registro duplicado: este dado já existe.';
  } else if (code === '42501') {
    // Messages raised by our guard triggers are already in Portuguese.
    message = /[À-ú]/.test(error?.message || '') && !/row-level security/i.test(text)
      ? String(error?.message)
      : 'Você não tem permissão para esta ação.';
  } else if (code === '23514' || code === '22P02' || code === '22023') {
    message = 'Algum campo está fora do formato permitido. Confira os dados e tente de novo.';
  } else if (code === 'PGRST301' || /JWT/i.test(text)) {
    message = 'Sua sessão expirou. Entre novamente.';
  } else if (/Failed to fetch|NetworkError/i.test(text)) {
    message = 'Sem conexão com o servidor. Verifique sua internet.';
  }
  const err = new Error(message) as Error & { code?: string };
  err.code = code;
  throw err;
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) throw new Error('Faça login para continuar.');
  return uid;
}

async function audit(action: string, details: string, targetId: string, targetType = '') {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return;
  // Best effort: an audit failure never hides the result of the main action.
  await supabase.from('admin_audit_logs').insert({
    actor_id: user.id,
    actor_email: clampString(user.email, 160),
    action: clampString(action, 160),
    details: clampString(details, 600) || '-',
    target_type: clampString(targetType, 40),
    target_id: clampString(targetId, 128),
  });
}

// ─── Column allowlists (must match supabase/migrations) ────────────────────────
const CREATOR_COLS = [
  'name', 'tiktok_handle', 'tiktok_url', 'followers', 'sample_video_links', 'in_tiktok_shop',
  'has_affiliate_access', 'proof_file_name', 'niches', 'ai_tools', 'portfolio_url', 'referred_by_code',
  'available_for_samples', 'whatsapp_opt_in', 'onboarding_pending', 'onboarding_focus', 'onboarding_objectives',
] as const;
const CREATOR_PRIVATE_COLS = ['email', 'whatsapp', 'cpf', 'uf', 'pix_type', 'pix_key'] as const;
const STORE_COLS = [
  'owner_id', 'name', 'tiktok_handle', 'category', 'plan_id', 'tiktok_shop_url', 'description', 'banner_image_url',
  'avg_commission_pct', 'agency_fee_pct', 'creator_net_commission_pct', 'sample_stock_total', 'min_score_required',
  'accepts_ai_videos', 'accepts_lives', 'verification_status', 'rejection_reason', 'operation_focus',
  'operation_objectives', 'active', 'is_sponsored_highlight', 'reviewed_by', 'reviewed_at',
] as const;
const PRODUCT_COLS = [
  'store_id', 'name', 'seller_name', 'category', 'price_brl', 'image_url', 'description', 'tiktok_shop_url',
  'canonical_url', 'tiktok_product_id', 'affiliate_link', 'base_commission_pct', 'elevated_commission_pct',
  'daily_limit', 'target_valid_videos', 'valid_videos_count', 'upgraded_15_confirmed', 'min_score_required',
  'samples_available', 'accepts_ai_videos', 'accepts_lives', 'extraction_status', 'active', 'creator_filter_rules',
] as const;
const EXTOP_COLS = [
  'owner_id', 'store_id', 'store_name', 'product_id', 'product_name', 'creator_id', 'creator_name', 'operation_type',
  'reference_id', 'reference_title', 'external_id', 'official_link', 'internal_status', 'external_status_confirmed',
  'divergence_flag', 'divergence_note', 'confirmed_by', 'confirmation_evidence', 'confirmation_source',
  'creator_visible', 'history',
] as const;
const COMMISSION_COLS = [
  'operation_id', 'owner_id', 'store_id', 'store_name', 'product_id', 'product_name', 'campaign_name',
  'collaboration_mode', 'target_scope', 'target_creator_ids', 'target_creator_names', 'current_commission_pct',
  'desired_commission_pct', 'start_date', 'end_date', 'commercial_rules', 'official_link', 'external_id',
  'internal_status', 'external_status_confirmed', 'confirmed_by', 'confirmed_at', 'confirmation_evidence',
  'confirmation_source', 'creator_visible',
] as const;
const COUPON_COLS = [
  'operation_id', 'owner_id', 'store_id', 'store_name', 'coupon_name', 'eligible_products', 'discount_type',
  'discount_value', 'min_purchase_brl', 'available_quantity', 'valid_until', 'official_link', 'coupon_code_ref',
  'external_id', 'internal_status', 'external_status_confirmed', 'confirmed_by', 'confirmed_at',
  'confirmation_evidence', 'creator_visible',
] as const;
const SAMPLE_COLS = [
  'operation_id', 'owner_id', 'store_id', 'store_name', 'product_id', 'product_name', 'product_image_url',
  'product_description', 'commission_pct', 'sample_quantity', 'eligible_creators_scope', 'min_score_required',
  'deadline', 'rules', 'collaboration_mode', 'approval_mode', 'official_link', 'external_id', 'internal_status',
  'external_status_confirmed', 'confirmed_by', 'confirmed_at', 'confirmation_evidence', 'requests', 'creator_visible',
] as const;
const NULLABLE = [
  'store_id', 'product_id', 'creator_id', 'operation_id', 'start_date', 'end_date', 'valid_until', 'deadline',
  'confirmed_at', 'reviewed_by', 'reviewed_at',
] as const;

/** Normalises uuid/date fields that the UI may send as '' or legacy string ids. */
function fixRefs(o: Record<string, unknown>): Record<string, unknown> {
  const out = { ...o };
  for (const k of ['storeId', 'productId', 'creatorId', 'operationId']) {
    if (k in out) out[k] = uuidOrNull(out[k]);
  }
  for (const k of ['startDate', 'endDate', 'validUntil', 'deadline']) {
    if (k in out) out[k] = dateOrNull(out[k]);
  }
  if ('confirmedAt' in out) out.confirmedAt = isoOrNull(out.confirmedAt);
  return out;
}

// ─── Creators ─────────────────────────────────────────────────────────────────
export async function registerRealCreator(params: {
  uid: string;
  address?: PostalAddress;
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
  const cleanHandle = params.tiktokHandle.trim().startsWith('@')
    ? clampString(params.tiktokHandle, 80)
    : `@${clampString(params.tiktokHandle, 79)}`;
  const cleanName = clampString(params.name, 120) || 'Criador Mansory';

  const row = toDb(
    {
      name: cleanName.length >= 2 ? cleanName : 'Criador Mansory',
      tiktokHandle: cleanHandle.length >= 2 ? cleanHandle : '@criador',
      tiktokUrl: clampString(params.tiktokUrl || `https://www.tiktok.com/${cleanHandle}`, 300),
      followers: clampNumber(Number(params.followers || 0), 0, 500000000),
      sampleVideoLinks: (params.sampleVideoLinks || []).map((s) => clampString(s, 300)).filter(Boolean).slice(0, 5),
      inTiktokShop: params.inTiktokShop ?? true,
      hasAffiliateAccess: params.hasAffiliateAccess ?? false,
      proofFileName: clampString(params.proofFileName, 200),
      niches: (params.niches || []).slice(0, 10).map((s) => clampString(s, 80)),
      aiTools: (params.aiTools || []).slice(0, 12).map((s) => clampString(s, 80)),
      portfolioUrl: clampString(params.portfolioUrl, 300),
      referredByCode: clampString(params.referredByCode, 32),
      availableForSamples: true,
      whatsappOptIn: params.whatsappOptIn ?? true,
      onboardingPending: params.onboardingPending ?? false,
      onboardingFocus: clampString(params.onboardingFocus, 200),
      onboardingObjectives: clampString(params.onboardingObjectives, 600),
    },
    CREATOR_COLS
  );

  const { data, error } = await supabase
    .from('creators')
    .insert({ ...row, user_id: params.uid })
    .select('referral_code')
    .single();
  if (error || !data) fail(error, 'cadastro de creator');

  const { error: privErr } = await supabase.from('creator_private').upsert({
    user_id: params.uid,
    email: clampString(params.email, 160),
    whatsapp: clampString(params.whatsapp, 40),
    cpf: clampString(params.cpf, 24),
    uf: clampString(params.uf || 'SP', 4),
    pix_type: params.pixType || '',
    pix_key: clampString(params.pixKey, 160),
    ...(params.address ? addressToRow(params.address) : {}),
  });
  if (privErr) fail(privErr, 'dados de contato');
  changed();
  return { referralCode: String((data as { referral_code: string }).referral_code) };
}

export async function updateRealCreatorProfile(uid: string, patch: Partial<CreatorRecord>): Promise<void> {
  const p: Record<string, unknown> = {};
  if (patch.name !== undefined) p.name = clampString(patch.name, 120);
  if (patch.tiktokHandle !== undefined) p.tiktokHandle = clampString(patch.tiktokHandle, 80);
  if (patch.tiktokUrl !== undefined) p.tiktokUrl = clampString(patch.tiktokUrl, 300);
  if (patch.followers !== undefined) p.followers = clampNumber(patch.followers, 0, 500000000);
  if (patch.sampleVideoLinks !== undefined) {
    p.sampleVideoLinks = patch.sampleVideoLinks.map((s) => clampString(s, 300)).filter(Boolean).slice(0, 5);
  }
  if (patch.inTiktokShop !== undefined) p.inTiktokShop = Boolean(patch.inTiktokShop);
  if (patch.hasAffiliateAccess !== undefined) p.hasAffiliateAccess = Boolean(patch.hasAffiliateAccess);
  if (patch.proofFileName !== undefined) p.proofFileName = clampString(patch.proofFileName, 200);
  if (patch.referredByCode !== undefined) p.referredByCode = clampString(patch.referredByCode, 32);
  if (patch.niches !== undefined) p.niches = patch.niches.slice(0, 10).map((s) => clampString(s, 80));
  if (patch.aiTools !== undefined) p.aiTools = patch.aiTools.slice(0, 12).map((s) => clampString(s, 80));
  if (patch.portfolioUrl !== undefined) p.portfolioUrl = clampString(patch.portfolioUrl, 300);
  if (patch.availableForSamples !== undefined) p.availableForSamples = Boolean(patch.availableForSamples);
  if (patch.whatsappOptIn !== undefined) p.whatsappOptIn = Boolean(patch.whatsappOptIn);
  if (patch.onboardingPending !== undefined) p.onboardingPending = Boolean(patch.onboardingPending);
  if (patch.onboardingFocus !== undefined) p.onboardingFocus = clampString(patch.onboardingFocus, 200);
  if (patch.onboardingObjectives !== undefined) p.onboardingObjectives = clampString(patch.onboardingObjectives, 600);

  const row = toDb(p, CREATOR_COLS);
  if (Object.keys(row).length) {
    const { error } = await supabase.from('creators').update(row).eq('user_id', uid);
    if (error) fail(error, 'perfil do creator');
  }

  const pii: Record<string, unknown> = {};
  if (patch.email !== undefined) pii.email = clampString(patch.email, 160);
  if (patch.whatsapp !== undefined) pii.whatsapp = clampString(patch.whatsapp, 40);
  if (patch.cpf !== undefined) pii.cpf = clampString(patch.cpf, 24);
  if (patch.uf !== undefined) pii.uf = clampString(patch.uf, 4);
  if (patch.pixType !== undefined) pii.pixType = patch.pixType || '';
  if (patch.pixKey !== undefined) pii.pixKey = clampString(patch.pixKey, 160);
  const piiRow: Record<string, unknown> = {
    ...toDb(pii, CREATOR_PRIVATE_COLS),
    ...(patch.address ? addressToRow(patch.address) : {}),
  };
  if (Object.keys(piiRow).length) {
    const { error } = await supabase.from('creator_private').upsert({ user_id: uid, ...piiRow });
    if (error) fail(error, 'dados de contato');
  }
  changed();
}

export async function fetchCreatorPrivateContact(uid: string): Promise<{
  email: string;
  whatsapp: string;
  cpf: string;
  uf: string;
  pixType?: 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória';
  pixKey?: string;
  address: PostalAddress | null;
} | null> {
  const { data, error } = await supabase.from('creator_private').select('*').eq('user_id', uid).maybeSingle();
  if (error) fail(error, 'contato do creator');
  if (!data) return null;
  const d = data as Record<string, unknown>;
  return {
    email: String(d.email || ''),
    whatsapp: String(d.whatsapp || ''),
    cpf: String(d.cpf || ''),
    uf: String(d.uf || 'SP'),
    pixType: (d.pix_type as 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória') || 'CPF',
    pixKey: String(d.pix_key || ''),
    address: addressFromRow(d),
  };
}

export async function getExistingCreatorSummary(uid: string): Promise<{
  exists: boolean;
  name?: string;
  tiktokHandle?: string;
  onboardingPending?: boolean;
}> {
  const { data, error } = await supabase
    .from('creators')
    .select('name, tiktok_handle, onboarding_pending')
    .eq('user_id', uid)
    .maybeSingle();
  if (error) fail(error, 'perfil do creator');
  if (!data) return { exists: false };
  const d = data as Record<string, unknown>;
  return {
    exists: true,
    name: String(d.name || 'Criador Mansory'),
    tiktokHandle: String(d.tiktok_handle || '@criador'),
    onboardingPending: Boolean(d.onboarding_pending),
  };
}

export async function getExistingOwnedStoreSummary(uid: string): Promise<{
  exists: boolean;
  storeName?: string;
  verificationStatus?: string;
}> {
  const { data, error } = await supabase
    .from('stores')
    .select('name, verification_status')
    .eq('owner_id', uid)
    .order('created_at', { ascending: true })
    .limit(1);
  if (error) fail(error, 'loja');
  const first = (data || [])[0] as Record<string, unknown> | undefined;
  if (!first) return { exists: false };
  return {
    exists: true,
    storeName: String(first.name || 'Loja TikTok Shop'),
    verificationStatus: String(first.verification_status || 'Em verificação pela equipe'),
  };
}

// ─── Videos ───────────────────────────────────────────────────────────────────
export async function submitRealVideo(params: {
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
  if (!norm.valid) return { ok: false, message: norm.reason || 'Link do TikTok inválido.' };

  const { data, error } = await supabase
    .from('video_submissions')
    .insert({
      creator_id: params.creatorUid,
      creator_name: clampString(params.creatorName, 120) || 'Criador',
      store_id: uuidOrNull(params.storeId),
      product_id: uuidOrNull(params.productId),
      product_name: clampString(params.productName, 180),
      tiktok_url: clampString(params.tiktokUrl, 600),
      canonical_url: norm.canonicalUrl,
      file_name: clampString(params.fileName || 'video_tiktok.mp4', 200),
      notes: clampString(params.notes, 1000),
    })
    .select('id')
    .single();
  if (error || !data) {
    if (error?.code === '23505') {
      return { ok: false, message: 'Este link de vídeo do TikTok já foi enviado anteriormente. Envie um vídeo inédito.' };
    }
    if (error?.code === '42501') {
      return { ok: false, message: 'Seu cadastro de creator ainda está em triagem. O envio de vídeos é liberado após a aprovação.' };
    }
    try {
      fail(error, 'envio de vídeo');
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  }
  changed();
  return {
    ok: true,
    videoId: String((data as { id: string }).id),
    message:
      'Vídeo enviado com sucesso! O link foi salvo na fila de revisão manual do Admin e os pontos serão liberados após aprovação.',
  };
}

export async function adminTriageCreator(params: {
  adminEmail: string;
  creatorId: string;
  creatorName: string;
  approve: boolean;
  tier: CreatorTier;
  rejectionReason?: string;
}): Promise<void> {
  const { error } = await supabase
    .from('creators')
    .update({
      verification_status: params.approve ? 'Aprovado' : 'Recusado',
      tier: params.tier,
      rejection_reason: params.approve ? '' : clampString(params.rejectionReason || 'Ajuste cadastral necessário', 300),
    })
    .eq('user_id', params.creatorId);
  if (error) fail(error, 'triagem do creator');
  await audit(
    params.approve ? 'Triagem aprovada' : 'Triagem recusada',
    `${params.creatorName} (${params.tier})${!params.approve && params.rejectionReason ? ` · Motivo: ${params.rejectionReason}` : ''}`,
    params.creatorId,
    'creator'
  );
  changed();
}

export async function adminReviewVideo(params: {
  adminEmail: string;
  video: VideoSubmission;
  creator: CreatorRecord;
  currentWallet: CreatorWalletRecord | null;
  decision: 'aprovado' | 'reprovado' | 'strike';
  qualityScore: number;
  creditsAwarded: number;
  dailyPointsAwarded: number;
  feedback: string;
}): Promise<void> {
  const safeQuality = clampNumber(params.qualityScore, 0, 100);
  const next: ScoreIndicators = { ...params.creator.scoreIndicators };
  let delta = 0;
  let indicatorKey: keyof ScoreIndicators = 'videoQuality';
  if (params.decision === 'aprovado') {
    delta = safeQuality >= 90 ? 4 : 2;
    next.videoQuality = clampNumber(next.videoQuality + delta, 0, 100);
    next.consistency = clampNumber(next.consistency + 2, 0, 100);
  } else if (params.decision === 'strike') {
    delta = -12;
    indicatorKey = 'compliance';
    next.compliance = clampNumber(next.compliance - 12, 0, 100);
  } else {
    delta = -2;
    next.videoQuality = clampNumber(next.videoQuality - 2, 0, 100);
  }
  const overall = computeCreatorScore(next, DEFAULT_SCORE_WEIGHTS);
  const level = getScoreLevel(overall, DEFAULT_SCORE_LEVELS);

  // One transaction in the database: status + counters + wallet + ledger (idempotent) + score + audit.
  const { error } = await supabase.rpc('admin_review_video', {
    p_video_id: params.video.id,
    p_decision: params.decision,
    p_quality: Math.round(safeQuality),
    p_credits: params.decision === 'aprovado' ? clampNumber(params.creditsAwarded, 0, 10000) : 0,
    p_daily_points: params.decision === 'aprovado' ? Math.round(clampNumber(params.dailyPointsAwarded, 0, 10000)) : 0,
    p_feedback: clampString(params.feedback, 1000),
    p_indicators: next,
    p_overall_score: Math.round(overall),
    p_level_id: level.id,
    p_score_delta: delta,
    p_indicator_key: indicatorKey,
  });
  if (error) fail(error, 'revisão do vídeo');
  changed();
}

/** Admin unlocks/locks "Transmissões ao Vivo" for one creator (creators.live_access; guard: admin only). */
export async function adminSetCreatorLiveAccess(params: {
  creatorId: string;
  creatorName: string;
  enabled: boolean;
}): Promise<void> {
  const { error } = await supabase
    .from('creators')
    .update({ live_access: params.enabled })
    .eq('user_id', params.creatorId);
  if (error) fail(error, 'liberação de transmissões ao vivo');
  await audit(
    params.enabled ? 'Transmissões ao Vivo liberadas' : 'Transmissões ao Vivo bloqueadas',
    params.creatorName,
    params.creatorId,
    'creator'
  );
  changed();
}

export async function adminAdjustCreatorScore(params: {
  adminEmail: string;
  creator: CreatorRecord;
  indicatorKey: keyof ScoreIndicators;
  delta: number;
  reason: string;
}): Promise<void> {
  const next: ScoreIndicators = { ...params.creator.scoreIndicators };
  next[params.indicatorKey] = clampNumber(next[params.indicatorKey] + params.delta, 0, 100);
  const overall = computeCreatorScore(next, DEFAULT_SCORE_WEIGHTS);
  const level = getScoreLevel(overall, DEFAULT_SCORE_LEVELS);

  const { error } = await supabase
    .from('creator_scores')
    .update({
      overall_score: Math.round(overall),
      level_id: level.id,
      video_quality: Math.round(next.videoQuality),
      consistency: Math.round(next.consistency),
      commercial: Math.round(next.commercial),
      compliance: Math.round(next.compliance),
      live_quality: Math.round(next.liveQuality),
    })
    .eq('creator_id', params.creator.id);
  if (error) fail(error, 'pontuação');

  const { error: evErr } = await supabase.from('score_events').insert({
    creator_id: params.creator.id,
    creator_name: clampString(params.creator.name, 120),
    indicator_key: params.indicatorKey,
    delta: Math.round(clampNumber(params.delta, -100, 100)),
    reason: clampString(params.reason, 400) || 'Ajuste manual',
    source: 'admin',
  });
  if (evErr) fail(evErr, 'evento de pontuação');
  await audit(
    'Ajuste manual de pontuação',
    `${params.creator.name} · ${params.indicatorKey} (${params.delta >= 0 ? '+' : ''}${params.delta}) · ${params.reason}`,
    params.creator.id,
    'creator'
  );
  changed();
}

export async function contestRealScoreEvent(eventId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('contest_score_event', { p_event_id: eventId, p_reason: clampString(reason, 400) });
  if (error) fail(error, 'contestação');
  changed();
}

export async function adminResolveRealContestation(adminEmail: string, eventId: string, accept: boolean): Promise<void> {
  const { error } = await supabase
    .from('score_events')
    .update({ contestation_status: accept ? 'deferida' : 'mantida' })
    .eq('id', eventId);
  if (error) fail(error, 'contestação');
  await audit(accept ? 'Contestação deferida' : 'Contestação mantida', `Evento de pontuação ${eventId}`, eventId, 'score_event');
  changed();
}

// ─── Stores ───────────────────────────────────────────────────────────────────
const DEFAULT_BANNER_BY_CATEGORY: Record<string, string> = { ...DASHBOARD_STORE_BANNERS_BY_CATEGORY };
const DEFAULT_PRODUCT_IMAGE_BY_CATEGORY: Record<string, string> = { ...DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY };

function sanitizeAssetOrHttpUrl(raw: string | undefined, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > 600) return fallback;
  if (trimmed.startsWith('/assets/aistudio/')) return trimmed;
  if (trimmed.startsWith('/src/assets/')) return resolveDashboardMediaUrl(trimmed, fallback);
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return fallback;
}

/**
 * Commercial terms are defined ONLY by the Mansory administration.
 * Sellers always start on these defaults (also enforced by private.guard_stores).
 */
export const DEFAULT_AGENCY_FEE_PCT = 3;
export const DEFAULT_SELLER_PLAN_ID: SellerPlanId = 'starter';

export async function registerRealStore(params: {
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

  if (cleanName.length < 2) throw new Error('Informe o nome oficial da loja no TikTok Shop.');
  if (!/^https?:\/\//i.test(cleanUrl) || cleanUrl.length < 10) {
    throw new Error('Informe um link oficial válido do TikTok Shop começando com https://.');
  }
  if (cleanCnpj.replace(/\D/g, '').length < 11) {
    throw new Error('Informe um CNPJ (14 dígitos) ou CPF empresarial válido para triagem.');
  }
  if (cleanContactName.length < 2 || cleanContactEmail.length < 3 || cleanContactWhatsapp.length < 8) {
    throw new Error('Preencha nome do responsável, e-mail e WhatsApp comercial.');
  }

  const isAdmin = Boolean(params.isAdminDirectApprove);
  const avgPct = clampNumber(Number(params.avgCommissionPct || 15), 1, 60);
  const agencyPct = isAdmin ? clampNumber(Number(params.agencyFeePct ?? DEFAULT_AGENCY_FEE_PCT), 0, 20) : DEFAULT_AGENCY_FEE_PCT;
  const planId: SellerPlanId = isAdmin ? params.planId || DEFAULT_SELLER_PLAN_ID : DEFAULT_SELLER_PLAN_ID;
  const creatorNetPct = clampNumber(Number((avgPct - agencyPct).toFixed(1)), 0, 60);
  const category = clampString(params.category || 'Beleza & Skincare', 80);
  const banner = sanitizeAssetOrHttpUrl(params.bannerImageUrl, DEFAULT_BANNER_BY_CATEGORY[category] || DASHBOARD_MEDIA.storeBeauty);
  const verificationStatus: StoreVerificationStatus = isAdmin ? 'Aprovada' : 'Em verificação pela equipe';
  const uid = await currentUserId();

  const row = toDb(
    {
      ownerUid: params.ownerUid,
      name: cleanName,
      tiktokHandle: clampString(params.tiktokHandle, 80),
      category,
      planId,
      tiktokShopUrl: cleanUrl,
      description: clampString(params.description || `Loja oficial ${cleanName} no TikTok Shop.`, 600),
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
      active: isAdmin,
      isSponsoredHighlight: false,
      ...(isAdmin ? { reviewedBy: uid, reviewedAt: new Date().toISOString() } : {}),
    },
    STORE_COLS,
    NULLABLE
  );

  const { data, error } = await supabase.from('stores').insert(row).select('id').single();
  if (error || !data) fail(error, 'cadastro da loja');
  const storeId = String((data as { id: string }).id);

  const { error: privErr } = await supabase.from('store_private').upsert({
    store_id: storeId,
    cnpj: cleanCnpj,
    contact_name: cleanContactName,
    contact_email: cleanContactEmail,
    contact_whatsapp: cleanContactWhatsapp,
  });
  if (privErr) fail(privErr, 'dados da empresa');

  if (isAdmin) await audit('Loja real cadastrada e aprovada pelo Admin', `${cleanName} · ${cleanUrl}`, storeId, 'store');
  changed();
  return { storeId, verificationStatus };
}

export async function updateRealStore(params: {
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
  const actorIsAdmin = Boolean(params.actorIsAdmin);
  const p: Record<string, unknown> = {};
  if (params.patch.name !== undefined) p.name = clampString(params.patch.name, 160);
  if (params.patch.tiktokHandle !== undefined) p.tiktokHandle = clampString(params.patch.tiktokHandle, 80);
  if (params.patch.category !== undefined) p.category = clampString(params.patch.category, 80);
  if (actorIsAdmin && params.patch.planId !== undefined) p.planId = params.patch.planId;
  if (params.patch.tiktokShopUrl !== undefined) p.tiktokShopUrl = clampString(params.patch.tiktokShopUrl, 600);
  if (params.patch.description !== undefined) p.description = clampString(params.patch.description, 600);
  if (params.patch.bannerImageUrl !== undefined) {
    const cat = params.patch.category || 'Beleza & Skincare';
    p.bannerImageUrl = sanitizeAssetOrHttpUrl(params.patch.bannerImageUrl, DEFAULT_BANNER_BY_CATEGORY[cat] || DASHBOARD_MEDIA.storeBeauty);
  }
  const adminChangesFee = actorIsAdmin && params.patch.agencyFeePct !== undefined;
  if (params.patch.avgCommissionPct !== undefined || adminChangesFee) {
    // Read the current terms so a seller edit never resets the fee set by the admin.
    const { data: current } = await supabase
      .from('stores')
      .select('avg_commission_pct, agency_fee_pct')
      .eq('id', params.storeId)
      .maybeSingle();
    const cur = (current || {}) as Record<string, unknown>;
    const avgPct = clampNumber(Number(params.patch.avgCommissionPct ?? cur.avg_commission_pct ?? 15), 1, 60);
    const agencyPct = adminChangesFee
      ? clampNumber(Number(params.patch.agencyFeePct), 0, 20)
      : clampNumber(Number(cur.agency_fee_pct ?? DEFAULT_AGENCY_FEE_PCT), 0, 20);
    p.avgCommissionPct = avgPct;
    if (adminChangesFee) p.agencyFeePct = agencyPct;
    p.creatorNetCommissionPct = clampNumber(Number((avgPct - agencyPct).toFixed(1)), 0, 60);
  }
  if (params.patch.sampleStockTotal !== undefined) p.sampleStockTotal = clampNumber(Number(params.patch.sampleStockTotal), 0, 100000);
  if (params.patch.minScoreRequired !== undefined) p.minScoreRequired = clampNumber(Number(params.patch.minScoreRequired), 0, 1000);
  if (params.patch.acceptsAiVideos !== undefined) p.acceptsAiVideos = Boolean(params.patch.acceptsAiVideos);
  if (params.patch.acceptsLives !== undefined) p.acceptsLives = Boolean(params.patch.acceptsLives);
  if (params.resubmitRejected) {
    p.verificationStatus = 'Em verificação pela equipe';
    p.rejectionReason = '';
  }

  const row = toDb(p, STORE_COLS, NULLABLE);
  if (Object.keys(row).length) {
    const { error } = await supabase.from('stores').update(row).eq('id', params.storeId);
    if (error) fail(error, 'dados da loja');
  }

  const pii: Record<string, unknown> = {};
  if (params.patch.cnpj !== undefined) pii.cnpj = clampString(params.patch.cnpj, 24);
  if (params.patch.contactName !== undefined) pii.contact_name = clampString(params.patch.contactName, 120);
  if (params.patch.contactEmail !== undefined) pii.contact_email = clampString(params.patch.contactEmail, 160);
  if (params.patch.contactWhatsapp !== undefined) pii.contact_whatsapp = clampString(params.patch.contactWhatsapp, 40);
  if (Object.keys(pii).length) {
    const { error } = await supabase.from('store_private').upsert({ store_id: params.storeId, ...pii });
    if (error) fail(error, 'dados da empresa');
  }
  changed();
}

export async function fetchStorePrivateContact(storeId: string): Promise<StorePrivateContactRecord | null> {
  const { data, error } = await supabase.from('store_private').select('*').eq('store_id', storeId).maybeSingle();
  if (error) fail(error, 'contato da loja');
  if (!data) return null;
  const d = data as Record<string, unknown>;
  return {
    storeId,
    ownerUid: '',
    cnpj: String(d.cnpj || ''),
    contactName: String(d.contact_name || ''),
    contactEmail: String(d.contact_email || ''),
    contactWhatsapp: String(d.contact_whatsapp || ''),
  };
}

export async function adminTriageStore(params: {
  adminEmail: string;
  storeId: string;
  storeName: string;
  decision: 'Aprovada' | 'Recusada' | 'Suspensa';
  rejectionReason?: string;
}): Promise<void> {
  const uid = await currentUserId();
  const isApproved = params.decision === 'Aprovada';
  const { error } = await supabase
    .from('stores')
    .update({
      verification_status: params.decision,
      active: isApproved,
      rejection_reason: isApproved ? '' : clampString(params.rejectionReason || 'Ajuste cadastral ou verificação de CNPJ pendente.', 400),
      reviewed_by: uid,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', params.storeId);
  if (error) fail(error, 'triagem da loja');
  await audit(
    isApproved
      ? 'Loja TikTok Shop aprovada (painel liberado)'
      : params.decision === 'Suspensa'
        ? 'Loja TikTok Shop suspensa'
        : 'Cadastro de loja TikTok Shop recusado',
    `${params.storeName}${params.rejectionReason ? ` · Motivo: ${params.rejectionReason}` : ''}`,
    params.storeId,
    'store'
  );
  changed();
}

export async function adminUpdateStoreCommercial(params: {
  adminEmail: string;
  storeId: string;
  storeName: string;
  creatorNetCommissionPct: number;
  agencyFeePct: number;
  isSponsoredHighlight: boolean;
}): Promise<void> {
  const creatorNet = clampNumber(params.creatorNetCommissionPct, 0, 60);
  const agencyFee = clampNumber(params.agencyFeePct, 0, 20);
  const avgPct = clampNumber(Number((creatorNet + agencyFee).toFixed(1)), 1, 60);
  const { error } = await supabase
    .from('stores')
    .update({
      avg_commission_pct: avgPct,
      agency_fee_pct: agencyFee,
      creator_net_commission_pct: creatorNet,
      is_sponsored_highlight: Boolean(params.isSponsoredHighlight),
    })
    .eq('id', params.storeId);
  if (error) fail(error, 'condições comerciais');
  await audit(
    'Comissão e destaque da loja atualizados',
    `${params.storeName} · Criador ${creatorNet}% + Agência ${agencyFee}% · Destaque ${params.isSponsoredHighlight ? 'Ativo' : 'Orgânico'}`,
    params.storeId,
    'store'
  );
  changed();
}

export async function adminSetStorePlan(params: {
  adminEmail: string;
  storeId: string;
  storeName: string;
  planId: SellerPlanId;
  planName: string;
}): Promise<void> {
  const { error } = await supabase.from('stores').update({ plan_id: params.planId }).eq('id', params.storeId);
  if (error) fail(error, 'plano da loja');
  await audit('Plano da loja definido pela administração', `${params.storeName} → ${params.planName}`, params.storeId, 'store');
  changed();
}

export async function adminDeleteStore(storeId: string, storeName: string, _adminEmail: string): Promise<void> {
  const { error } = await supabase.from('stores').delete().eq('id', storeId);
  if (error) fail(error, 'remoção da loja');
  await audit('Loja real removida pelo Admin', `${storeName} (${storeId})`, storeId, 'store');
  changed();
}

// ─── Products ─────────────────────────────────────────────────────────────────
export async function createRealProduct(params: {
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
  active?: boolean;
  creatorFilterRules?: CampaignCreatorFilterRules;
}): Promise<{ productId: string }> {
  const category = clampString(params.category || 'Beleza & Skincare', 80);
  const cleanUrl = clampString(params.tiktokShopUrl, 600);
  const row = toDb(
    {
      storeId: params.storeId,
      name: clampString(params.name, 180),
      sellerName: clampString(params.sellerName, 160),
      category,
      priceBrl: clampNumber(Number(params.priceBrl || 0), 0, 500000),
      imageUrl: sanitizeAssetOrHttpUrl(params.imageUrl, DEFAULT_PRODUCT_IMAGE_BY_CATEGORY[category] || DASHBOARD_MEDIA.productSerum),
      description: clampString(params.description, 800),
      tiktokShopUrl: cleanUrl,
      canonicalUrl: clampString(params.canonicalUrl || cleanUrl, 600),
      tiktokProductId: clampString(params.tiktokProductId, 64),
      affiliateLink: cleanUrl,
      baseCommissionPct: clampNumber(Number(params.baseCommissionPct || 10), 1, 60),
      elevatedCommissionPct: clampNumber(Number(params.elevatedCommissionPct || 15), 1, 60),
      dailyLimit: clampNumber(Number(params.dailyLimit || 3), 1, 500),
      targetValidVideos: clampNumber(Number(params.targetValidVideos || 15), 1, 1000),
      minScoreRequired: clampNumber(Number(params.minScoreRequired || 0), 0, 1000),
      samplesAvailable: clampNumber(Number(params.samplesAvailable || 0), 0, 100000),
      acceptsAiVideos: Boolean(params.acceptsAiVideos),
      acceptsLives: Boolean(params.acceptsLives),
      extractionStatus: params.extractionStatus || 'manual',
      active: params.active ?? false,
      creatorFilterRules: params.creatorFilterRules ? sanitizeFilterRules(params.creatorFilterRules) : null,
    },
    PRODUCT_COLS
  );
  const { data, error } = await supabase.from('products').insert(row).select('id').single();
  if (error || !data) fail(error, 'cadastro do produto');
  changed();
  return { productId: String((data as { id: string }).id) };
}

export async function updateRealProduct(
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
    creatorFilterRules: CampaignCreatorFilterRules | null;
  }>
): Promise<void> {
  const p: Record<string, unknown> = {};
  if (patch.name !== undefined) p.name = clampString(patch.name, 180);
  if (patch.category !== undefined) p.category = clampString(patch.category, 80);
  if (patch.priceBrl !== undefined) p.priceBrl = clampNumber(patch.priceBrl, 0, 500000);
  if (patch.imageUrl !== undefined) p.imageUrl = sanitizeAssetOrHttpUrl(patch.imageUrl, DASHBOARD_MEDIA.productSerum);
  if (patch.description !== undefined) p.description = clampString(patch.description, 800);
  if (patch.baseCommissionPct !== undefined) p.baseCommissionPct = clampNumber(patch.baseCommissionPct, 1, 60);
  if (patch.elevatedCommissionPct !== undefined) p.elevatedCommissionPct = clampNumber(patch.elevatedCommissionPct, 1, 60);
  if (patch.dailyLimit !== undefined) p.dailyLimit = clampNumber(patch.dailyLimit, 1, 500);
  if (patch.targetValidVideos !== undefined) p.targetValidVideos = clampNumber(patch.targetValidVideos, 1, 1000);
  if (patch.upgraded15Confirmed !== undefined) p.upgraded15Confirmed = Boolean(patch.upgraded15Confirmed);
  if (patch.minScoreRequired !== undefined) p.minScoreRequired = clampNumber(patch.minScoreRequired, 0, 1000);
  if (patch.samplesAvailable !== undefined) p.samplesAvailable = clampNumber(patch.samplesAvailable, 0, 100000);
  if (patch.acceptsAiVideos !== undefined) p.acceptsAiVideos = Boolean(patch.acceptsAiVideos);
  if (patch.acceptsLives !== undefined) p.acceptsLives = Boolean(patch.acceptsLives);
  if (patch.active !== undefined) p.active = Boolean(patch.active);
  if (patch.creatorFilterRules !== undefined) p.creatorFilterRules = sanitizeFilterRules(patch.creatorFilterRules);
  const row = toDb(p, PRODUCT_COLS);
  if (!Object.keys(row).length) return;
  const { error } = await supabase.from('products').update(row).eq('id', productId);
  if (error) fail(error, 'produto');
  changed();
}

export async function adminToggleProductActive(params: {
  adminEmail: string;
  productId: string;
  productName: string;
  active: boolean;
}): Promise<void> {
  const { error } = await supabase.from('products').update({ active: Boolean(params.active) }).eq('id', params.productId);
  if (error) fail(error, 'produto');
  await audit(
    params.active ? 'Produto real reativado' : 'Produto real pausado pelo Admin',
    `${params.productName} (${params.productId})`,
    params.productId,
    'product'
  );
  changed();
}

export async function deleteRealProduct(productId: string): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) fail(error, 'remoção do produto');
  changed();
}

export async function syncRealStore(store: StoreProfile): Promise<void> {
  if (!store.ownerUid) return;
  await updateRealStore({
    storeId: store.id,
    ownerUid: store.ownerUid,
    patch: {
      name: store.name,
      category: store.category,
      tiktokShopUrl: store.tiktokShopUrl,
      avgCommissionPct: store.avgCommissionPct,
      minScoreRequired: store.minScoreRequired,
    },
  });
}

export async function syncRealProduct(product: ProductItem): Promise<void> {
  await updateRealProduct(product.id, {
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

// ─── External TikTok Shop operations (commissions, coupons, free samples) ──────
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

function sampleRequestStatusLabels(status: SampleRequestTrackingStatus): { internal: string; external: string } {
  switch (status) {
    case 'amostra_solicitada':
      return { internal: 'Amostra solicitada', external: 'Solicitação recebida no TikTok Shop (pendente de aprovação)' };
    case 'amostra_aprovada':
      return { internal: 'Amostra aprovada', external: 'Amostra aprovada no TikTok Shop pelo Seller' };
    case 'amostra_recusada':
      return { internal: 'Amostra recusada', external: 'Solicitação recusada no TikTok Shop pelo Seller' };
    case 'aguardando_envio':
      return { internal: 'Pedido aguardando envio', external: 'Amostra aprovada no TikTok Shop · Aguardando envio' };
    case 'enviada':
      return { internal: 'Pedido enviado', external: 'Pedido de amostra enviado no TikTok Shop' };
    case 'concluida':
      return { internal: 'Entregue / Concluída', external: 'Amostra entregue e confirmada no TikTok Shop' };
  }
}

async function insertExternalOperation(o: Record<string, unknown>): Promise<string> {
  const row = toDb(fixRefs(o), EXTOP_COLS, NULLABLE);
  const { data, error } = await supabase.from('external_operations').insert(row).select('id').single();
  if (error || !data) fail(error, 'operação TikTok Shop');
  return String((data as { id: string }).id);
}

async function updateExternalOperation(id: string, o: Record<string, unknown>) {
  const opId = uuidOrNull(id);
  if (!opId) return;
  const row = toDb(fixRefs(o), EXTOP_COLS, NULLABLE);
  const { error } = await supabase.from('external_operations').update(row).eq('id', opId);
  if (error) fail(error, 'operação TikTok Shop');
}

async function linkOperation(opId: string, referenceId: string) {
  await supabase.from('external_operations').update({ reference_id: referenceId }).eq('id', opId);
}

export async function createCommissionCampaign(params: {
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
  if (!linkCheck.valid) throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');

  const isoNow = new Date().toISOString();
  const hasLink = Boolean(linkCheck.normalized);
  const internalStatus: CommissionInternalStatus = hasLink ? 'Link recebido' : params.initialStatus || 'Aguardando configuração no TikTok';
  const externalStatusConfirmed: CommissionExternalStatusConfirmed = hasLink
    ? 'Configuração pendente de confirmação'
    : 'Não configurado no TikTok';
  const externalId = extractExternalRefFromUrl(linkCheck.normalized);
  const creatorVisible = hasLink;
  const cleanIds = params.targetCreatorIds.slice(0, 40).map((v) => uuidOrNull(v)).filter((v): v is string => Boolean(v));
  const cleanNames = params.targetCreatorNames.slice(0, 40).map((v) => clampString(v, 120));

  const operationId = await insertExternalOperation({
    externalId,
    storeId: params.storeId,
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    productId: params.productId,
    productName: clampString(params.productName, 180),
    creatorId: cleanIds[0] || '',
    creatorName: cleanNames.join(', ').slice(0, 160) || 'Grupo elegível',
    operationType: 'comissao',
    referenceTitle: clampString(params.campaignName, 200),
    officialLink: linkCheck.normalized,
    internalStatus,
    externalStatusConfirmed,
    divergenceFlag: false,
    confirmationSource: 'pending',
    creatorVisible,
    history: sanitizeHistoryList([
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
    ]),
  });

  const row = toDb(
    fixRefs({
      operationId,
      storeId: params.storeId,
      storeName: clampString(params.storeName, 160),
      ownerUid: params.ownerUid,
      productId: params.productId,
      productName: clampString(params.productName, 180),
      campaignName: clampString(params.campaignName, 160),
      collaborationMode: params.collaborationMode,
      targetScope: params.targetScope,
      targetCreatorIds: cleanIds,
      targetCreatorNames: cleanNames,
      currentCommissionPct: clampNumber(params.currentCommissionPct, 0, 80),
      desiredCommissionPct: clampNumber(params.desiredCommissionPct, 1, 80),
      startDate: params.startDate,
      endDate: params.endDate,
      commercialRules: clampString(params.commercialRules, 1000),
      officialLink: linkCheck.normalized,
      externalId,
      internalStatus,
      externalStatusConfirmed,
      confirmationSource: 'pending',
      creatorVisible,
    }),
    COMMISSION_COLS,
    NULLABLE
  );
  const { data, error } = await supabase.from('commission_campaigns').insert(row).select('id').single();
  if (error || !data) fail(error, 'campanha de comissão');
  const campaignId = String((data as { id: string }).id);
  await linkOperation(operationId, campaignId);
  changed();
  return { campaignId, operationId };
}

export async function updateCommissionCampaign(params: {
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
  const linkCheck = validateOfficialTikTokLink(
    params.patch.officialLink !== undefined ? params.patch.officialLink : params.campaign.officialLink,
    false
  );
  if (!linkCheck.valid) throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');

  const nextInternal = params.patch.internalStatus ?? params.campaign.internalStatus;
  const nextExternal = params.patch.externalStatusConfirmed ?? params.campaign.externalStatusConfirmed;
  const nextExternalId =
    params.patch.externalId !== undefined
      ? clampString(params.patch.externalId, 128)
      : params.campaign.externalId || extractExternalRefFromUrl(linkCheck.normalized);
  const nextSource = params.patch.confirmationSource ?? params.campaign.confirmationSource;
  const nextCreatorVisible =
    params.patch.creatorVisible !== undefined
      ? params.patch.creatorVisible
      : Boolean(linkCheck.normalized) && !['Rascunho', 'Cancelada', 'Erro de validação'].includes(nextInternal);
  const nextConfirmedBy = clampString(params.patch.confirmedBy ?? params.campaign.confirmedBy ?? params.actorName, 160);
  const nextEvidence = clampString(params.patch.confirmationEvidence ?? params.campaign.confirmationEvidence ?? '', 400);
  const isoNow = new Date().toISOString();

  const row = toDb(
    fixRefs({
      officialLink: linkCheck.normalized,
      externalId: nextExternalId,
      internalStatus: nextInternal,
      externalStatusConfirmed: nextExternal,
      confirmedBy: nextConfirmedBy,
      confirmedAt: isoNow,
      confirmationEvidence: nextEvidence,
      confirmationSource: nextSource,
      creatorVisible: nextCreatorVisible,
    }),
    COMMISSION_COLS,
    NULLABLE
  );
  const { error } = await supabase.from('commission_campaigns').update(row).eq('id', params.campaign.id);
  if (error) fail(error, 'campanha de comissão');

  await updateExternalOperation(params.campaign.operationId, {
    externalId: nextExternalId,
    officialLink: linkCheck.normalized,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    divergenceFlag: nextExternal === 'Divergência detectada',
    confirmedBy: nextConfirmedBy,
    confirmationEvidence: nextEvidence,
    confirmationSource: nextSource,
    creatorVisible: nextCreatorVisible,
    history: sanitizeHistoryList(params.existingHistory, {
      timestamp: isoNow,
      actor: nextConfirmedBy || params.actorName,
      actorRole: 'Seller',
      action: params.actionLabel,
      fromInternal: params.campaign.internalStatus,
      toInternal: nextInternal,
      fromExternal: params.campaign.externalStatusConfirmed,
      toExternal: nextExternal,
      evidence: nextEvidence || (nextExternalId ? `Ref. ${nextExternalId}` : undefined),
    }),
  });
  changed();
}

export async function createOfficialCoupon(params: {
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
  if (!linkCheck.valid) throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');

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
  const extId = clampString(params.externalId || extractExternalRefFromUrl(linkCheck.normalized), 128);
  const creatorVisible = confirmed || hasLink;
  const eligible = clampString(params.eligibleProducts, 400);

  const operationId = await insertExternalOperation({
    externalId: extId,
    storeId: params.storeId,
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    productName: clampString(params.eligibleProducts, 180),
    creatorName: 'Todos os Creators elegíveis',
    operationType: 'cupom',
    referenceTitle: clampString(params.couponName, 200),
    officialLink: linkCheck.normalized,
    internalStatus,
    externalStatusConfirmed,
    divergenceFlag: false,
    confirmedBy: confirmed ? clampString(params.actorName, 160) : '',
    confirmationEvidence: clampString(params.confirmationEvidence, 400),
    confirmationSource: confirmed ? 'seller_manual' : 'pending',
    creatorVisible,
    history: sanitizeHistoryList([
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
    ]),
  });

  const row = toDb(
    fixRefs({
      operationId,
      storeId: params.storeId,
      storeName: clampString(params.storeName, 160),
      ownerUid: params.ownerUid,
      couponName: clampString(params.couponName, 160),
      eligibleProducts: eligible ? [eligible] : [],
      discountType: params.discountType,
      discountValue: clampNumber(params.discountValue, 0.01, 50000),
      minPurchaseBrl: clampNumber(params.minPurchaseBrl, 0, 500000),
      availableQuantity: clampNumber(Math.round(params.availableQuantity), 0, 1000000),
      validUntil: params.validUntil,
      officialLink: linkCheck.normalized,
      couponCodeRef: clampString(params.couponCodeRef, 64),
      externalId: extId,
      internalStatus,
      externalStatusConfirmed,
      confirmedBy: confirmed ? clampString(params.actorName, 160) : '',
      confirmedAt: confirmed ? isoNow : '',
      confirmationEvidence: clampString(params.confirmationEvidence, 400),
      creatorVisible,
    }),
    COUPON_COLS,
    NULLABLE
  );
  const { data, error } = await supabase.from('official_coupons').insert(row).select('id').single();
  if (error || !data) fail(error, 'cupom');
  const couponId = String((data as { id: string }).id);
  await linkOperation(operationId, couponId);
  changed();
  return { couponId, operationId };
}

export async function updateOfficialCoupon(params: {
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
  const linkCheck = validateOfficialTikTokLink(
    params.patch.officialLink !== undefined ? params.patch.officialLink : params.coupon.officialLink,
    false
  );
  if (!linkCheck.valid) throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');

  const nextInternal = params.patch.internalStatus ?? params.coupon.internalStatus;
  const nextExternal = params.patch.externalStatusConfirmed ?? params.coupon.externalStatusConfirmed;
  const nextExtId = clampString(
    params.patch.externalId ?? params.coupon.externalId ?? extractExternalRefFromUrl(linkCheck.normalized),
    128
  );
  const nextConfirmedBy = clampString(params.patch.confirmedBy ?? params.coupon.confirmedBy ?? params.actorName, 160);
  const nextEvidence = clampString(params.patch.confirmationEvidence ?? params.coupon.confirmationEvidence ?? '', 400);
  const nextVisible =
    params.patch.creatorVisible !== undefined
      ? params.patch.creatorVisible
      : !['Rascunho', 'Cancelado', 'Expirado', 'Erro de validação'].includes(nextInternal);
  const isoNow = new Date().toISOString();

  const row = toDb(
    fixRefs({
      officialLink: linkCheck.normalized,
      externalId: nextExtId,
      internalStatus: nextInternal,
      externalStatusConfirmed: nextExternal,
      confirmedBy: nextConfirmedBy,
      confirmedAt: isoNow,
      confirmationEvidence: nextEvidence,
      creatorVisible: nextVisible,
    }),
    COUPON_COLS,
    NULLABLE
  );
  const { error } = await supabase.from('official_coupons').update(row).eq('id', params.coupon.id);
  if (error) fail(error, 'cupom');

  await updateExternalOperation(params.coupon.operationId, {
    externalId: nextExtId,
    officialLink: linkCheck.normalized,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    divergenceFlag: nextExternal === 'Divergência detectada',
    confirmedBy: nextConfirmedBy,
    confirmationEvidence: nextEvidence,
    confirmationSource: nextExternal === 'Cupom confirmado no TikTok Shop' ? 'seller_manual' : 'pending',
    creatorVisible: nextVisible,
    history: sanitizeHistoryList(params.existingHistory, {
      timestamp: isoNow,
      actor: nextConfirmedBy || params.actorName,
      actorRole: 'Seller',
      action: params.actionLabel,
      fromInternal: params.coupon.internalStatus,
      toInternal: nextInternal,
      fromExternal: params.coupon.externalStatusConfirmed,
      toExternal: nextExternal,
      evidence: nextEvidence || undefined,
    }),
  });
  changed();
}

export async function createSampleCampaign(params: {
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
  if (!linkCheck.valid) throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');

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

  const operationId = await insertExternalOperation({
    externalId: extId,
    storeId: params.storeId,
    storeName: clampString(params.storeName, 160),
    ownerUid: params.ownerUid,
    productId: params.productId,
    productName: clampString(params.productName, 180),
    creatorName: clampString(params.eligibleCreatorsScope, 160),
    operationType: 'amostra',
    referenceTitle: clampString(`Amostras Grátis TikTok Shop — ${params.productName}`, 200),
    officialLink: linkCheck.normalized,
    internalStatus,
    externalStatusConfirmed,
    divergenceFlag: false,
    confirmedBy: confirmed ? clampString(params.actorName, 160) : '',
    confirmationEvidence: clampString(params.confirmationEvidence, 400),
    confirmationSource: confirmed ? 'seller_manual' : 'pending',
    creatorVisible,
    history: sanitizeHistoryList([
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
    ]),
  });

  const row = toDb(
    fixRefs({
      operationId,
      storeId: params.storeId,
      storeName: clampString(params.storeName, 160),
      ownerUid: params.ownerUid,
      productId: params.productId,
      productName: clampString(params.productName, 180),
      productImageUrl: sanitizeAssetOrHttpUrl(params.productImageUrl, DASHBOARD_MEDIA.productBbCream),
      productDescription: clampString(params.productDescription, 800),
      commissionPct: clampNumber(params.commissionPct, 0, 80),
      sampleQuantity: clampNumber(Math.round(params.sampleQuantity), 0, 100000),
      eligibleCreatorsScope: clampString(params.eligibleCreatorsScope, 80),
      minScoreRequired: clampNumber(Math.round(params.minScoreRequired), 0, 1000),
      deadline: params.deadline,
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
    }),
    SAMPLE_COLS,
    NULLABLE
  );
  const { data, error } = await supabase.from('sample_campaigns').insert(row).select('id').single();
  if (error || !data) fail(error, 'campanha de amostras');
  const campaignId = String((data as { id: string }).id);
  await linkOperation(operationId, campaignId);
  changed();
  return { campaignId, operationId };
}

export async function updateSampleCampaign(params: {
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
  const linkCheck = validateOfficialTikTokLink(
    params.patch.officialLink !== undefined ? params.patch.officialLink : params.campaign.officialLink,
    false
  );
  if (!linkCheck.valid) throw new Error(linkCheck.error || 'Link oficial TikTok Shop inválido.');

  const nextInternal = params.patch.internalStatus ?? params.campaign.internalStatus;
  const nextExternal = params.patch.externalStatusConfirmed ?? params.campaign.externalStatusConfirmed;
  const nextExtId = clampString(
    params.patch.externalId ?? params.campaign.externalId ?? extractExternalRefFromUrl(linkCheck.normalized),
    128
  );
  const nextConfirmedBy = clampString(params.patch.confirmedBy ?? params.campaign.confirmedBy ?? params.actorName, 160);
  const nextEvidence = clampString(params.patch.confirmationEvidence ?? params.campaign.confirmationEvidence ?? '', 400);
  const nextVisible =
    params.patch.creatorVisible !== undefined
      ? params.patch.creatorVisible
      : Boolean(linkCheck.normalized) && !['Rascunho', 'Cancelada', 'Erro de validação'].includes(nextInternal);
  const isoNow = new Date().toISOString();

  const row = toDb(
    fixRefs({
      officialLink: linkCheck.normalized,
      externalId: nextExtId,
      internalStatus: nextInternal,
      externalStatusConfirmed: nextExternal,
      confirmedBy: nextConfirmedBy,
      confirmedAt: isoNow,
      confirmationEvidence: nextEvidence,
      creatorVisible: nextVisible,
    }),
    SAMPLE_COLS,
    NULLABLE
  );
  const { error } = await supabase.from('sample_campaigns').update(row).eq('id', params.campaign.id);
  if (error) fail(error, 'campanha de amostras');

  await updateExternalOperation(params.campaign.operationId, {
    externalId: nextExtId,
    officialLink: linkCheck.normalized,
    internalStatus: nextInternal,
    externalStatusConfirmed: nextExternal,
    divergenceFlag: nextExternal === 'Divergência detectada',
    confirmedBy: nextConfirmedBy,
    confirmationEvidence: nextEvidence,
    confirmationSource: nextExternal === 'Free Samples habilitado e confirmado' ? 'seller_manual' : 'pending',
    creatorVisible: nextVisible,
    history: sanitizeHistoryList(params.existingHistory, {
      timestamp: isoNow,
      actor: nextConfirmedBy || params.actorName,
      actorRole: 'Seller',
      action: params.actionLabel,
      fromInternal: params.campaign.internalStatus,
      toInternal: nextInternal,
      fromExternal: params.campaign.externalStatusConfirmed,
      toExternal: nextExternal,
      evidence: nextEvidence || undefined,
    }),
  });
  changed();
}

export async function recordSampleRequestTrack(params: {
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
  const labels = sampleRequestStatusLabels(params.status);
  const prevLabels = params.existingRequest ? sampleRequestStatusLabels(params.existingRequest.status) : undefined;
  const requestId = params.existingRequest?.requestId || `sreq_${crypto.randomUUID()}`;
  const confirmedBy = clampString(params.confirmedBy, 160);
  const evidence = clampString(params.evidence, 400);
  const externalOrderId = clampString(params.externalOrderId, 128);

  const history = sanitizeHistoryList(params.existingRequestHistory || [], {
    timestamp: isoNow,
    actor: confirmedBy,
    actorRole: 'Seller',
    action: params.existingRequest
      ? `Status do pedido de amostra atualizado pelo Seller: ${labels.internal}`
      : `Solicitação/pedido de amostra registrado pelo Seller: ${labels.internal}`,
    fromInternal: prevLabels?.internal,
    toInternal: labels.internal,
    fromExternal: prevLabels?.external,
    toExternal: labels.external,
    evidence: evidence || externalOrderId || undefined,
  });

  let operationId = params.existingRequest?.operationId || '';
  if (operationId && uuidOrNull(operationId)) {
    await updateExternalOperation(operationId, {
      externalId: externalOrderId,
      internalStatus: labels.internal,
      externalStatusConfirmed: labels.external,
      confirmedBy,
      confirmationEvidence: evidence,
      confirmationSource: 'seller_manual',
      history,
    });
  } else {
    operationId = await insertExternalOperation({
      externalId: externalOrderId,
      storeId: params.campaign.storeId,
      storeName: clampString(params.campaign.storeName, 160),
      ownerUid: params.ownerUid,
      productId: params.campaign.productId,
      productName: clampString(params.campaign.productName, 180),
      creatorId: params.creatorId,
      creatorName: clampString(params.creatorName, 160),
      operationType: 'pedido_amostra',
      referenceId: params.campaign.id,
      referenceTitle: clampString(`Pedido de Amostra — ${params.creatorName} (${params.campaign.productName})`, 200),
      officialLink: params.campaign.officialLink || '',
      internalStatus: labels.internal,
      externalStatusConfirmed: labels.external,
      divergenceFlag: false,
      confirmedBy,
      confirmationEvidence: evidence,
      confirmationSource: 'seller_manual',
      creatorVisible: true,
      history,
    });
  }

  const trackRecord: SampleTikTokRequestTrack = {
    requestId,
    operationId,
    creatorId: clampString(params.creatorId || 'creator-externo', 128),
    creatorName: clampString(params.creatorName, 160),
    externalOrderId,
    status: params.status,
    trackingRef: clampString(params.trackingRef, 128),
    confirmedBy,
    confirmedAt: isoNow,
    evidence,
    updatedAt: isoNow,
  };
  const nextRequests = params.existingRequest
    ? params.campaign.requests.map((r) => (r.requestId === requestId ? trackRecord : r))
    : [trackRecord, ...params.campaign.requests].slice(0, 60);

  const { error } = await supabase.from('sample_campaigns').update({ requests: nextRequests }).eq('id', params.campaign.id);
  if (error) fail(error, 'pedido de amostra');
  changed();
  return { requestId, operationId };
}

export async function adminFlagExternalOperationDivergence(params: {
  operationId: string;
  adminEmail: string;
  existingHistory: ExternalOperationHistoryItem[];
  divergenceFlag: boolean;
  divergenceNote: string;
}): Promise<void> {
  const cleanNote = clampString(params.divergenceNote, 500);
  const { error } = await supabase
    .from('external_operations')
    .update({
      divergence_flag: Boolean(params.divergenceFlag),
      divergence_note: cleanNote,
      history: sanitizeHistoryList(params.existingHistory, {
        timestamp: new Date().toISOString(),
        actor: clampString(params.adminEmail, 160),
        actorRole: 'Admin',
        action: params.divergenceFlag
          ? 'Divergência entre Mansory e TikTok Shop sinalizada para revisão do Seller'
          : 'Sinalização de divergência encerrada na auditoria Admin',
        evidence: cleanNote || undefined,
      }),
    })
    .eq('id', params.operationId);
  if (error) fail(error, 'divergência');
  await audit(
    params.divergenceFlag ? 'Divergência sinalizada em Operação TikTok Shop' : 'Divergência resolvida na auditoria TikTok Shop',
    `${params.operationId} · ${cleanNote || 'Sem observação adicional'}`,
    params.operationId,
    'external_operation'
  );
  changed();
}

// ─── Community config ─────────────────────────────────────────────────────────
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
  if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`;
  if (/^http:\/\//i.test(candidate)) candidate = candidate.replace(/^http:\/\//i, 'https://');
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
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!/[a-zA-Z]/.test(trimmed) && digitsOnly.length >= 10 && digitsOnly.length <= 15) {
    const withCountry = digitsOnly.length <= 11 ? `55${digitsOnly}` : digitsOnly;
    return { valid: true, url: `https://wa.me/${withCountry}` };
  }
  return normalizeCommunityGroupUrl(trimmed);
}

/** Parses the stored community config (platform_config.data). */
export function parseCommunityConfig(data: Record<string, unknown> | null | undefined, updatedAt?: string): CommunityConfig {
  if (!data) return DEFAULT_COMMUNITY_CONFIG;
  const rawGroups = Array.isArray(data.groups) ? data.groups : [];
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
  return {
    id: 'community',
    supportWhatsappUrl: String(data.supportWhatsappUrl || ''),
    supportLabel: String(data.supportLabel || DEFAULT_COMMUNITY_CONFIG.supportLabel),
    groups,
    updatedByEmail: data.updatedByEmail ? String(data.updatedByEmail) : undefined,
    updatedAt,
  };
}

export async function saveCommunityConfig(params: {
  adminEmail: string;
  supportWhatsappUrl: string;
  supportLabel: string;
  groups: CommunityGroupConfig[];
}): Promise<CommunityConfig> {
  const normSupport = normalizeWhatsappSupportUrl(params.supportWhatsappUrl);
  if (!normSupport.valid) throw new Error(normSupport.reason || 'Link de suporte WhatsApp inválido.');

  const sanitizedGroups: CommunityGroupConfig[] = [];
  for (let i = 0; i < Math.min(params.groups.length, 10); i += 1) {
    const g = params.groups[i];
    const title = clampString(g.title, 100);
    if (!title) continue;
    const normUrl = normalizeCommunityGroupUrl(g.url);
    if (!normUrl.valid) throw new Error(`Grupo "${title}": ${normUrl.reason || 'link inválido.'}`);
    const cleanId = (g.id || `grp_${i + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || `grp_${i + 1}`;
    sanitizedGroups.push({
      id: cleanId,
      title,
      description: clampString(g.description, 260),
      url: normUrl.url,
      active: Boolean(g.active),
    });
  }

  const data = {
    supportWhatsappUrl: normSupport.url,
    supportLabel: clampString(params.supportLabel, 80) || DEFAULT_COMMUNITY_CONFIG.supportLabel,
    groups: sanitizedGroups,
    updatedByEmail: clampString(params.adminEmail, 160),
  };
  const uid = await currentUserId();
  const { error } = await supabase.from('platform_config').upsert({ id: 'community', data, updated_by: uid });
  if (error) fail(error, 'configuração da comunidade');
  await audit('Configuração da comunidade atualizada', `${sanitizedGroups.length} grupos · suporte ${normSupport.url || '—'}`, 'community', 'config');
  changed();
  return parseCommunityConfig(data, new Date().toISOString());
}

// ---------------------------------------------------------------------------
// Automation consent (Mansory Intelligence publication). Only the store owner
// can give or withdraw it (private.guard_store_automation_consent).
// ---------------------------------------------------------------------------

export async function getStoreAutomationConsent(storeIds: string[]): Promise<Record<string, string | null>> {
  if (!storeIds.length) return {};
  const { data, error } = await supabase.from('stores').select('id, automation_consent_at').in('id', storeIds);
  if (error) throw new Error('Não foi possível ler o aceite da automação.');
  const out: Record<string, string | null> = {};
  for (const r of (data || []) as Array<{ id: string; automation_consent_at: string | null }>) out[r.id] = r.automation_consent_at;
  return out;
}

export async function setStoreAutomationConsent(storeId: string, uid: string, consent: boolean): Promise<void> {
  const { error } = await supabase
    .from('stores')
    .update(consent ? { automation_consent_at: new Date().toISOString(), automation_consent_by: uid } : { automation_consent_at: null, automation_consent_by: null })
    .eq('id', storeId);
  if (error) throw new Error(error.code === '42501' ? 'Só o dono da loja pode dar ou retirar o aceite.' : 'Não foi possível salvar o aceite.');
}
