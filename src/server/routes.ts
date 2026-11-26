import crypto from 'crypto';
import express from 'express';
import {
  AuthRequest,
  hashPassword,
  isAdminClaimed,
  isEnvAdminConfigured,
  requireAuth,
  requireRole,
  signSessionToken,
  verifyAdminPasscodeOrAccount,
  verifyPassword,
} from './auth.ts';
import {
  analyzeVideoSubmission,
  generateCampaignKitSuggestions,
  generateCreativeAngle,
} from './ai.ts';
import { db } from './db.ts';
import { DASHBOARD_MEDIA, resolveDashboardMediaUrl } from '../lib/dashboardMedia.ts';
import {
  extractIdsFromTikTokUrl,
  inspectTikTokShopLink,
  isAllowedTikTokUrl,
  isSafeImageUrl,
  parsePastedSellerCenterText,
} from './tiktokShop.ts';
import {
  approveVideoSubmissionTx,
  computeCreatorLevel,
  evaluateCreatorMissionsAndAchievements,
  getPlatformSettings,
  processReferralReleaseIfEligible,
  recordAuditLog,
  recordNotification,
} from './rewards.ts';
import {
  FirebaseAuthRequest,
  optionalFirebaseUser,
  requireFirebaseAdmin,
  requireFirebaseUser,
} from './firebaseAuth.ts';
import { isProduction, rateLimit } from './security.ts';

export const apiRouter = express.Router();

// --- Abuse brakes (per-process; see docs/SECURITY.md) ---
const limitAuth = rateLimit({ name: 'auth', windowMs: 15 * 60 * 1000, max: 20 });
const limitAi = rateLimit({ name: 'ai', windowMs: 60 * 60 * 1000, max: 30 });
const limitFetch = rateLimit({ name: 'fetch', windowMs: 10 * 60 * 1000, max: 40 });
const limitWrite = rateLimit({ name: 'write', windowMs: 10 * 60 * 1000, max: 60 });

/** Can the caller manage this legacy SQLite store? (owner or Firebase admin) */
function canManageRealStore(req: FirebaseAuthRequest, row: { owner_uid?: string | null }): boolean {
  const user = req.firebaseUser;
  if (!user) return false;
  if (user.isAdmin) return true;
  return Boolean(row.owner_uid) && row.owner_uid === user.uid;
}

function parseSafeJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function isValidHttpUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

// Health & Auth Status
apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true });
});

apiRouter.post('/gemini/angle', requireFirebaseUser, limitAi, async (req, res) => {
  const { productName, category, priceBrl, targetAudience, existingAngles } = req.body ?? {};
  const cleanName = String(productName || '').trim();
  if (!cleanName) {
    return res.status(400).json({ error: 'Informe o nome do produto para gerar o ângulo.' });
  }
  const result = await generateCreativeAngle({
    productName: cleanName,
    category: String(category || 'TikTok Shop'),
    priceBrl: Number(priceBrl || 79.9),
    targetAudience: String(targetAudience || ''),
    existingAngles: Array.isArray(existingAngles) ? existingAngles.map(String) : [],
  });
  res.json(result);
});

apiRouter.get('/auth/status', (_req, res) => {
  res.json({
    adminClaimed: isAdminClaimed(),
    envAdminConfigured: isEnvAdminConfigured(),
  });
});

apiRouter.get('/public/settings', (_req, res) => {
  res.json(getPlatformSettings());
});

apiRouter.get('/public/referral/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const row = db
    .prepare(
      `SELECT rc.code, u.name, cp.public_alias, cp.display_preference
       FROM referral_codes rc
       JOIN users u ON u.id = rc.creator_id
       LEFT JOIN creator_profiles cp ON cp.user_id = u.id
       WHERE rc.code = ?`
    )
    .get(code) as
    | { code: string; name: string; public_alias: string; display_preference: string }
    | undefined;
  if (!row) {
    return res.status(404).json({ error: 'Código de indicação não encontrado.' });
  }
  const settings = getPlatformSettings();
  res.json({
    code: row.code,
    referrerName:
      row.display_preference === 'alias' && row.public_alias ? row.public_alias : row.name,
    referredBonusBrl: settings.referred_bonus_brl,
  });
});

// Auth: Register Creator or Seller
apiRouter.post('/auth/register', limitAuth, (req, res) => {
  const { email, password, name, role, referralCode, storeName } = req.body ?? {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const cleanPass = String(password || '');

  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Informe um e-mail válido.' });
  }
  if (cleanPass.length < 6) {
    return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
  }
  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'Informe seu nome completo.' });
  }
  if (role !== 'creator' && role !== 'seller') {
    return res.status(400).json({ error: 'Perfil inválido para cadastro.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
  }

  const cleanRefCode = String(referralCode || '').trim().toUpperCase();
  let referrerRow: { creator_id: number; code: string } | undefined;
  if (role === 'creator' && cleanRefCode) {
    referrerRow = db
      .prepare('SELECT creator_id, code FROM referral_codes WHERE code = ?')
      .get(cleanRefCode) as { creator_id: number; code: string } | undefined;
    if (!referrerRow) {
      return res.status(400).json({ error: 'Código de indicação inválido.' });
    }
  }

  const passwordHash = hashPassword(cleanPass);
  const settings = getPlatformSettings();

  const userId = db.transaction(() => {
    const uRes = db
      .prepare('INSERT INTO users (email, password_hash, role, name) VALUES (?, ?, ?, ?)')
      .run(cleanEmail, passwordHash, role, cleanName);
    const newId = Number(uRes.lastInsertRowid);

    if (role === 'creator') {
      db.prepare(
        `INSERT INTO creator_profiles (user_id, full_name, public_alias, status, category)
         VALUES (?, ?, ?, 'cadastro_incompleto', 'produtor_ia')`
      ).run(newId, cleanName, cleanName.split(' ')[0]);

      db.prepare('INSERT INTO wallets (creator_id) VALUES (?)').run(newId);

      const baseSlug = cleanName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 7);
      const uniqueCode = `${baseSlug || 'CR'}${String(newId).padStart(2, '0')}${crypto
        .randomBytes(1)
        .toString('hex')
        .toUpperCase()}`;

      db.prepare('INSERT INTO referral_codes (creator_id, code, locked) VALUES (?, ?, 1)').run(
        newId,
        uniqueCode
      );

      if (referrerRow && referrerRow.creator_id !== newId) {
        db.prepare(
          `INSERT INTO referrals (referrer_creator_id, referred_creator_id, code_used, status, referrer_bonus_brl, referred_bonus_brl)
           VALUES (?, ?, ?, 'pendente', ?, ?)`
        ).run(
          referrerRow.creator_id,
          newId,
          referrerRow.code,
          settings.referrer_bonus_brl,
          settings.referred_bonus_brl
        );
      }

      evaluateCreatorMissionsAndAchievements(newId);
    } else {
      db.prepare('INSERT INTO seller_profiles (user_id, store_name) VALUES (?, ?)').run(
        newId,
        String(storeName || cleanName).trim()
      );
    }

    recordAuditLog(newId, role, 'USER_REGISTERED', 'user', String(newId), {
      email: cleanEmail,
      referralUsed: cleanRefCode || null,
    });

    return newId;
  })();

  const token = signSessionToken({ userId, role, email: cleanEmail });
  const user = db
    .prepare('SELECT id, email, role, name, avatar_url, is_demo FROM users WHERE id = ?')
    .get(userId);
  res.status(201).json({ token, user });
});

// Auth: Login Creator / Seller
apiRouter.post('/auth/login', limitAuth, (req, res) => {
  const { email, password } = req.body ?? {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  const user = db
    .prepare('SELECT id, email, password_hash, role, name, avatar_url, is_demo FROM users WHERE email = ?')
    .get(cleanEmail) as
    | {
        id: number;
        email: string;
        password_hash: string | null;
        role: 'creator' | 'seller' | 'admin';
        name: string;
        avatar_url: string;
        is_demo: number;
      }
    | undefined;

  if (!user || !user.password_hash || !verifyPassword(cleanPass, user.password_hash)) {
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }

  const token = signSessionToken({ userId: user.id, role: user.role, email: user.email });
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      avatar_url: user.avatar_url,
      is_demo: user.is_demo,
    },
  });
});

// Auth: Non-admin Demo Role Preview Session (creator@demo.local or seller@demo.local)
apiRouter.post('/auth/demo-session', limitAuth, (req, res) => {
  if (isProduction() && process.env.ALLOW_DEMO_SESSIONS !== 'true') {
    return res.status(404).json({ error: 'Recurso indisponível.' });
  }
  const { role } = req.body ?? {};
  if (role !== 'creator' && role !== 'seller') {
    return res.status(400).json({ error: 'Acesso demonstrativo disponível apenas para Creator ou Seller.' });
  }
  const email = role === 'creator' ? 'creator@demo.local' : 'seller@demo.local';
  const user = db
    .prepare('SELECT id, email, role, name, avatar_url, is_demo FROM users WHERE email = ? AND is_demo = 1')
    .get(email) as
    | {
        id: number;
        email: string;
        role: 'creator' | 'seller';
        name: string;
        avatar_url: string;
        is_demo: number;
      }
    | undefined;

  if (!user) {
    return res.status(404).json({ error: 'Conta de demonstração não encontrada.' });
  }
  const token = signSessionToken({ userId: user.id, role: user.role, email: user.email });
  res.json({ token, user });
});

// Auth: First-Run Admin Claim (when ADMIN_PASSCODE env is unset and no admin exists yet)
apiRouter.post('/auth/admin/claim', limitAuth, (req, res) => {
  // Security: "first visitor becomes admin" must never be reachable on a public deploy.
  if (isProduction() && process.env.ALLOW_ADMIN_CLAIM !== 'true') {
    return res.status(404).json({ error: 'Recurso indisponível.' });
  }
  if (isAdminClaimed()) {
    return res.status(403).json({
      error: 'O acesso administrativo já foi reivindicado ou configurado via variável de ambiente.',
    });
  }
  const { passcode, name } = req.body ?? {};
  const cleanPass = String(passcode || '');
  if (cleanPass.length < 8) {
    return res.status(400).json({ error: 'Defina uma senha administrativa com pelo menos 8 caracteres.' });
  }

  const passwordHash = hashPassword(cleanPass);
  const adminName = String(name || 'Administrador Geral').trim();
  const adminEmail = 'admin@aicreatorrewards.local';

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail) as
    | { id: number }
    | undefined;

  let adminId: number;
  if (existing) {
    db.prepare("UPDATE users SET password_hash = ?, role = 'admin', name = ? WHERE id = ?").run(
      passwordHash,
      adminName,
      existing.id
    );
    adminId = existing.id;
  } else {
    const r = db
      .prepare("INSERT INTO users (email, password_hash, role, name) VALUES (?, ?, 'admin', ?)")
      .run(adminEmail, passwordHash, adminName);
    adminId = Number(r.lastInsertRowid);
  }

  recordAuditLog(adminId, 'admin', 'ADMIN_CLAIMED', 'user', String(adminId), {});
  const token = signSessionToken({ userId: adminId, role: 'admin', email: adminEmail });
  const user = db
    .prepare('SELECT id, email, role, name, avatar_url, is_demo FROM users WHERE id = ?')
    .get(adminId);
  res.status(201).json({ token, user });
});

// Auth: Admin Login
apiRouter.post('/auth/admin/login', limitAuth, (req, res) => {
  if (!isAdminClaimed()) {
    return res.status(400).json({ error: 'Configure a senha administrativa primeiro.' });
  }
  const { passcode } = req.body ?? {};
  const cleanPass = String(passcode || '');
  if (!verifyAdminPasscodeOrAccount(cleanPass)) {
    return res.status(401).json({ error: 'Credencial administrativa inválida.' });
  }

  let admin = db
    .prepare("SELECT id, email, role, name, avatar_url, is_demo FROM users WHERE role = 'admin' LIMIT 1")
    .get() as
    | {
        id: number;
        email: string;
        role: 'admin';
        name: string;
        avatar_url: string;
        is_demo: number;
      }
    | undefined;

  if (!admin) {
    const r = db
      .prepare(
        "INSERT INTO users (email, password_hash, role, name) VALUES ('admin@aicreatorrewards.local', NULL, 'admin', 'Administrador Geral')"
      )
      .run();
    admin = db
      .prepare('SELECT id, email, role, name, avatar_url, is_demo FROM users WHERE id = ?')
      .get(Number(r.lastInsertRowid)) as typeof admin;
  }

  const token = signSessionToken({ userId: admin!.id, role: 'admin', email: admin!.email });
  res.json({ token, user: admin });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

// ==================== CREATOR PORTAL ====================

apiRouter.get('/creator/dashboard', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const settings = getPlatformSettings();

  const profile = db
    .prepare('SELECT * FROM creator_profiles WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;

  const wallet = (db.prepare('SELECT * FROM wallets WHERE creator_id = ?').get(userId) as
    | {
        available_video_brl: number;
        available_referral_brl: number;
        available_commission_brl: number;
        pending_brl: number;
        paid_total_brl: number;
      }
    | undefined) ?? {
    available_video_brl: 0,
    available_referral_brl: 0,
    available_commission_brl: 0,
    pending_brl: 0,
    paid_total_brl: 0,
  };

  const totalAvailable = Number(
    (
      wallet.available_video_brl +
      wallet.available_referral_brl +
      wallet.available_commission_brl
    ).toFixed(2)
  );

  const videoStats = db
    .prepare(
      `SELECT
        COUNT(*) as sent,
        SUM(CASE WHEN status = 'aprovado' THEN 1 ELSE 0 END) as approved,
        SUM(CASE WHEN status = 'reprovado' THEN 1 ELSE 0 END) as rejected
       FROM video_submissions WHERE creator_id = ?`
    )
    .get(userId) as { sent: number; approved: number | null; rejected: number | null };

  const gmvRow = db
    .prepare(
      "SELECT COALESCE(SUM(gmv_brl), 0) as gmv, COUNT(*) as sales_count FROM sales WHERE creator_id = ? AND status != 'estornada'"
    )
    .get(userId) as { gmv: number; sales_count: number };

  const activeCampaignsCount = (
    db.prepare("SELECT COUNT(*) as c FROM campaigns WHERE status = 'ativa'").get() as { c: number }
  ).c;

  const productProgress = db
    .prepare(
      `SELECT cc.*, c.title as campaign_title, c.creator_cap_brl, c.elevated_after_videos, c.elevated_commission_pct,
              p.name as product_name, p.image_url
       FROM creator_campaigns cc
       JOIN campaigns c ON c.id = cc.campaign_id
       JOIN products p ON p.id = cc.product_id
       WHERE cc.creator_id = ?
       ORDER BY cc.approved_videos_count DESC`
    )
    .all(userId);

  const approvedVideos = videoStats.approved ?? 0;
  const levelInfo = computeCreatorLevel(approvedVideos);

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 8')
    .all(userId);

  res.json({
    profile,
    wallet: {
      ...wallet,
      total_available_brl: totalAvailable,
    },
    stats: {
      videos_sent: videoStats.sent ?? 0,
      videos_approved: approvedVideos,
      videos_rejected: videoStats.rejected ?? 0,
      gmv_brl: Number(gmvRow.gmv.toFixed(2)),
      sales_count: gmvRow.sales_count ?? 0,
      active_campaigns: activeCampaignsCount,
    },
    productProgress,
    levelInfo,
    settings,
    notifications,
  });
});

apiRouter.get('/creator/profile', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const row = db
    .prepare('SELECT * FROM creator_profiles WHERE user_id = ?')
    .get(req.authUser!.id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Perfil não encontrado.' });

  res.json({
    ...row,
    sample_videos: parseSafeJsonArray(row.sample_videos_json as string),
    ai_tools: parseSafeJsonArray(row.ai_tools_json as string),
    niches: parseSafeJsonArray(row.niches_json as string),
    ai_examples: parseSafeJsonArray(row.ai_examples_json as string),
  });
});

apiRouter.put('/creator/profile', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const body = req.body ?? {};
  const existing = db.prepare('SELECT * FROM creator_profiles WHERE user_id = ?').get(userId) as
    | { status: string; cpf: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Perfil não encontrado.' });

  const fullName = String(body.full_name || '').trim();
  const publicAlias = String(body.public_alias || '').trim();
  const displayPref = body.display_preference === 'alias' ? 'alias' : 'name';
  const whatsapp = String(body.whatsapp || '').trim();
  const cpf = String(body.cpf || '').trim();
  const country = String(body.country || 'Brasil').trim();
  const state = String(body.state || '').trim();
  const city = String(body.city || '').trim();
  const pixKey = String(body.pix_key || '').trim();
  const tiktokHandle = String(body.tiktok_handle || '').trim();
  const tiktokUrl = String(body.tiktok_url || '').trim();
  const followersCount = Math.max(0, Number(body.followers_count || 0));
  const sampleVideos = Array.isArray(body.sample_videos)
    ? body.sample_videos.map((v: unknown) => String(v).trim()).filter(Boolean)
    : [];
  const inTiktokShop = body.in_tiktok_shop ? 1 : 0;
  const hasAffiliateAccess = body.has_affiliate_access ? 1 : 0;
  const eligibilityEvidence = String(body.eligibility_evidence || '').trim();
  const aiTools = Array.isArray(body.ai_tools)
    ? body.ai_tools.map((v: unknown) => String(v).trim()).filter(Boolean)
    : [];
  const aiExperienceYears = String(body.ai_experience_years || '').trim();
  const portfolioUrl = String(body.portfolio_url || '').trim();
  const niches = Array.isArray(body.niches)
    ? body.niches.map((v: unknown) => String(v).trim()).filter(Boolean)
    : [];
  const aiExamples = Array.isArray(body.ai_examples)
    ? body.ai_examples.map((v: unknown) => String(v).trim()).filter(Boolean)
    : [];
  const lgpdConsent = body.lgpd_consent ? 1 : 0;

  if (cpf) {
    const dupCpf = db
      .prepare('SELECT user_id FROM creator_profiles WHERE cpf = ? AND user_id != ?')
      .get(cpf, userId);
    if (dupCpf) {
      return res.status(409).json({
        error: 'Este CPF já está vinculado a outra conta. Regra antifraude permite 1 CPF por conta.',
      });
    }
  }

  let nextStatus = existing.status;
  if (
    body.submitForReview &&
    existing.status !== 'aprovado' &&
    existing.status !== 'suspenso'
  ) {
    if (!fullName || !whatsapp || !tiktokHandle || sampleVideos.length < 3 || !lgpdConsent) {
      return res.status(400).json({
        error:
          'Para enviar para análise, preencha nome completo, WhatsApp, @ do TikTok, pelo menos 3 links de vídeos e aceite a política LGPD.',
      });
    }
    nextStatus = 'aguardando_analise';
  }

  db.prepare(
    `UPDATE creator_profiles SET
      full_name = ?, public_alias = ?, display_preference = ?, whatsapp = ?, cpf = ?,
      country = ?, state = ?, city = ?, pix_key = ?, tiktok_handle = ?, tiktok_url = ?,
      followers_count = ?, sample_videos_json = ?, in_tiktok_shop = ?, has_affiliate_access = ?,
      eligibility_evidence = ?, ai_tools_json = ?, ai_experience_years = ?, portfolio_url = ?,
      niches_json = ?, ai_examples_json = ?, lgpd_consent = ?, status = ?, updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    fullName,
    publicAlias,
    displayPref,
    whatsapp,
    cpf,
    country,
    state,
    city,
    pixKey,
    tiktokHandle,
    tiktokUrl,
    followersCount,
    JSON.stringify(sampleVideos),
    inTiktokShop,
    hasAffiliateAccess,
    eligibilityEvidence,
    JSON.stringify(aiTools),
    aiExperienceYears,
    portfolioUrl,
    JSON.stringify(niches),
    JSON.stringify(aiExamples),
    lgpdConsent,
    nextStatus,
    userId
  );

  if (fullName) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(fullName, userId);
  }

  recordAuditLog(userId, 'creator', 'PROFILE_UPDATED', 'creator_profile', String(userId), {
    status: nextStatus,
  });

  res.json({ ok: true, status: nextStatus });
});

apiRouter.get('/creator/campaigns', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const profile = db
    .prepare('SELECT category, status, has_affiliate_access FROM creator_profiles WHERE user_id = ?')
    .get(userId) as
    | { category: string; status: string; has_affiliate_access: number }
    | undefined;

  const campaigns = db
    .prepare(
      `SELECT c.*, p.name as product_name, p.category as product_category, p.image_url,
              p.tiktok_shop_url, p.affiliate_link, p.description as product_description,
              p.benefits_json, p.differentials_json, p.target_audience, p.allowed_claims_json,
              sp.store_name as seller_name
       FROM campaigns c
       JOIN products p ON p.id = c.product_id
       LEFT JOIN seller_profiles sp ON sp.user_id = c.seller_id
       WHERE c.status = 'ativa'
       ORDER BY c.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const enriched = campaigns.map((c) => {
    const materials = db
      .prepare('SELECT * FROM campaign_materials WHERE campaign_id = ? ORDER BY id ASC')
      .all(c.id);
    const progress = db
      .prepare('SELECT * FROM creator_campaigns WHERE creator_id = ? AND campaign_id = ?')
      .get(userId, c.id) as
      | {
          approved_videos_count: number;
          total_reward_earned_brl: number;
          current_commission_pct: number;
        }
      | undefined;

    const isCreatorAffiliateEligible =
      profile?.status === 'aprovado' &&
      (profile.category === 'creator_afiliado' ||
        profile.category === 'creator_verificado' ||
        profile.has_affiliate_access === 1);

    const eligibleForCampaign =
      profile?.status === 'aprovado' &&
      (Number(c.requires_affiliate) === 0 || isCreatorAffiliateEligible);

    return {
      ...c,
      benefits: parseSafeJsonArray(c.benefits_json as string),
      differentials: parseSafeJsonArray(c.differentials_json as string),
      allowed_claims: parseSafeJsonArray(c.allowed_claims_json as string),
      materials,
      creator_progress: progress ?? {
        approved_videos_count: 0,
        total_reward_earned_brl: 0,
        current_commission_pct: c.initial_commission_pct,
      },
      eligible: eligibleForCampaign,
    };
  });

  res.json(enriched);
});

apiRouter.get('/creator/videos', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT vs.*, c.title as campaign_title, p.name as product_name,
              vr.amount_brl as reward_amount_brl, vr.tier_label
       FROM video_submissions vs
       JOIN campaigns c ON c.id = vs.campaign_id
       JOIN products p ON p.id = vs.product_id
       LEFT JOIN video_rewards vr ON vr.submission_id = vs.id
       WHERE vs.creator_id = ?
       ORDER BY vs.created_at DESC`
    )
    .all(req.authUser!.id);
  res.json(rows);
});

apiRouter.post('/creator/videos', requireAuth, requireRole(['creator', 'admin']), async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const { campaignId, videoUrl, tiktokAccount, publishedAt, durationSeconds, captionSummary, fileSignature } =
    req.body ?? {};

  const cleanUrl = String(videoUrl || '').trim();
  const cleanAccount = String(tiktokAccount || '').trim();
  const cleanDate = String(publishedAt || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const duration = Math.max(1, Number(durationSeconds || 0));
  const summary = String(captionSummary || '').trim();

  if (!isValidHttpUrl(cleanUrl)) {
    return res.status(400).json({ error: 'Informe um link HTTP/HTTPS válido para o vídeo publicado.' });
  }
  if (!cleanAccount) {
    return res.status(400).json({ error: 'Informe a conta TikTok utilizada.' });
  }

  const profile = db
    .prepare('SELECT status, category, has_affiliate_access FROM creator_profiles WHERE user_id = ?')
    .get(userId) as
    | { status: string; category: string; has_affiliate_access: number }
    | undefined;

  if (!profile || profile.status !== 'aprovado') {
    return res.status(403).json({
      error: 'Seu cadastro precisa estar aprovado para enviar vídeos em campanhas.',
    });
  }

  const campaign = db
    .prepare(
      `SELECT c.*, p.name as product_name, p.description as product_description
       FROM campaigns c JOIN products p ON p.id = c.product_id WHERE c.id = ?`
    )
    .get(Number(campaignId)) as
    | {
        id: number;
        product_id: number;
        title: string;
        requires_affiliate: number;
        status: string;
        publication_rules: string;
        ai_guidelines: string;
        product_name: string;
        product_description: string;
        total_budget_brl: number;
        spent_budget_brl: number;
      }
    | undefined;

  if (!campaign || campaign.status !== 'ativa') {
    return res.status(404).json({ error: 'Campanha ativa não encontrada.' });
  }

  if (
    campaign.requires_affiliate === 1 &&
    profile.category === 'produtor_ia' &&
    profile.has_affiliate_access === 0
  ) {
    return res.status(403).json({
      error:
        'Esta campanha exige creator afiliado habilitado no TikTok Shop. Produtores IA podem participar das campanhas abertas.',
    });
  }

  const fingerprint = crypto
    .createHash('sha256')
    .update(`${cleanUrl.toLowerCase()}|${String(fileSignature || '').trim()}`)
    .digest('hex')
    .slice(0, 24);

  const duplicateRow = db
    .prepare(
      'SELECT id, creator_id FROM video_submissions WHERE video_url = ? OR file_fingerprint = ? LIMIT 1'
    )
    .get(cleanUrl, fingerprint) as { id: number; creator_id: number } | undefined;

  const isDuplicate = Boolean(duplicateRow);

  const aiResult = await analyzeVideoSubmission({
    productName: campaign.product_name,
    productDescription: campaign.product_description,
    publicationRules: campaign.publication_rules,
    aiGuidelines: campaign.ai_guidelines,
    videoUrl: cleanUrl,
    durationSeconds: duration,
    captionSummary: summary,
    isDuplicate,
  });

  const subRes = db
    .prepare(
      `INSERT INTO video_submissions (
        creator_id, campaign_id, product_id, video_url, tiktok_account, published_at, duration_seconds,
        file_fingerprint, caption_summary, status, ai_verdict, ai_feedback
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'em_analise', ?, ?)`
    )
    .run(
      userId,
      campaign.id,
      campaign.product_id,
      cleanUrl,
      cleanAccount,
      cleanDate,
      duration,
      fingerprint,
      summary,
      aiResult.verdict,
      aiResult.feedback
    );
  const subId = Number(subRes.lastInsertRowid);

  db.prepare(
    `INSERT INTO video_reviews (submission_id, reviewer_type, decision, notes)
     VALUES (?, 'ai', ?, ?)`
  ).run(subId, aiResult.verdict, aiResult.feedback);

  if (isDuplicate) {
    db.prepare(
      `INSERT INTO fraud_cases (target_user_id, submission_id, reason_code, description, severity, status)
       VALUES (?, ?, 'DUPLICATE_VIDEO', ?, 'alta', 'aberto')`
    ).run(
      userId,
      subId,
      `Link ou assinatura de vídeo já enviada anteriormente (envio #${duplicateRow!.id}).`
    );
  }

  recordAuditLog(userId, 'creator', 'VIDEO_SUBMITTED', 'video_submission', String(subId), {
    campaignId: campaign.id,
    aiVerdict: aiResult.verdict,
    isDuplicate,
  });

  res.status(201).json({
    id: subId,
    status: 'em_analise',
    ai_verdict: aiResult.verdict,
    ai_feedback: aiResult.feedback,
    isDuplicate,
  });
});

apiRouter.post('/creator/videos/:id/contest', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const subId = Number(req.params.id);
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 10) {
    return res.status(400).json({ error: 'Descreva o motivo da contestação (mínimo 10 caracteres).' });
  }
  const sub = db.prepare('SELECT * FROM video_submissions WHERE id = ?').get(subId) as
    | { id: number; creator_id: number; status: string }
    | undefined;
  if (!sub || (req.authUser!.role !== 'admin' && sub.creator_id !== req.authUser!.id)) {
    return res.status(404).json({ error: 'Publicação não encontrada.' });
  }
  if (sub.status !== 'reprovado' && sub.status !== 'aguardando_correcao') {
    return res.status(400).json({ error: 'Apenas vídeos reprovados ou aguardando correção podem ser contestados.' });
  }

  db.prepare(
    "UPDATE video_submissions SET status = 'em_contestacao', contest_reason = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(reason, subId);

  recordAuditLog(req.authUser!.id, req.authUser!.role, 'VIDEO_CONTESTED', 'video_submission', String(subId), {
    reason,
  });
  res.json({ ok: true });
});

apiRouter.get('/creator/wallet', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const settings = getPlatformSettings();
  const wallet = (db.prepare('SELECT * FROM wallets WHERE creator_id = ?').get(userId) as
    | {
        available_video_brl: number;
        available_referral_brl: number;
        available_commission_brl: number;
        pending_brl: number;
        paid_total_brl: number;
      }
    | undefined) ?? {
    available_video_brl: 0,
    available_referral_brl: 0,
    available_commission_brl: 0,
    pending_brl: 0,
    paid_total_brl: 0,
  };

  const transactions = db
    .prepare(
      `SELECT wt.*, c.title as campaign_title
       FROM wallet_transactions wt
       LEFT JOIN campaigns c ON c.id = wt.campaign_id
       WHERE wt.creator_id = ?
       ORDER BY wt.created_at DESC`
    )
    .all(userId);

  const payouts = db
    .prepare('SELECT * FROM payouts WHERE creator_id = ? ORDER BY created_at DESC')
    .all(userId);

  const sales = db
    .prepare(
      `SELECT s.*, p.name as product_name, c.title as campaign_title
       FROM sales s
       JOIN products p ON p.id = s.product_id
       JOIN campaigns c ON c.id = s.campaign_id
       WHERE s.creator_id = ?
       ORDER BY s.created_at DESC`
    )
    .all(userId);

  res.json({
    wallet: {
      ...wallet,
      total_available_brl: Number(
        (
          wallet.available_video_brl +
          wallet.available_referral_brl +
          wallet.available_commission_brl
        ).toFixed(2)
      ),
    },
    weeklyMinPayoutBrl: settings.weekly_min_payout_brl,
    transactions,
    payouts,
    sales,
  });
});

apiRouter.get('/creator/referrals', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const settings = getPlatformSettings();
  const codeRow = db
    .prepare('SELECT code, locked FROM referral_codes WHERE creator_id = ?')
    .get(userId) as { code: string; locked: number } | undefined;

  const referrals = db
    .prepare(
      `SELECT r.*, u.name as referred_name, cp.tiktok_handle as referred_tiktok, cp.status as referred_account_status
       FROM referrals r
       JOIN users u ON u.id = r.referred_creator_id
       LEFT JOIN creator_profiles cp ON cp.user_id = r.referred_creator_id
       WHERE r.referrer_creator_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(userId) as Array<{
    id: number;
    status: string;
    referrer_bonus_brl: number;
  }>;

  const totalReferrals = referrals.length;
  const approvedReferrals = referrals.filter((r) => r.status === 'concluida').length;
  const generatedBrl = referrals
    .filter((r) => r.status === 'concluida')
    .reduce((acc, r) => acc + r.referrer_bonus_brl, 0);
  const pendingBrl = referrals
    .filter((r) => r.status === 'pendente' || r.status === 'elegivel')
    .reduce((acc, r) => acc + r.referrer_bonus_brl, 0);

  res.json({
    code: codeRow?.code ?? '',
    locked: Boolean(codeRow?.locked),
    stats: {
      total_referrals: totalReferrals,
      approved_referrals: approvedReferrals,
      generated_brl: Number(generatedBrl.toFixed(2)),
      pending_brl: Number(pendingBrl.toFixed(2)),
    },
    rules: {
      referrer_bonus_brl: settings.referrer_bonus_brl,
      referred_bonus_brl: settings.referred_bonus_brl,
    },
    referrals,
  });
});

apiRouter.post('/creator/referrals/:id/contest', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const refId = Number(req.params.id);
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 10) {
    return res.status(400).json({ error: 'Descreva o motivo da contestação (mínimo 10 caracteres).' });
  }
  const refRow = db.prepare('SELECT * FROM referrals WHERE id = ?').get(refId) as
    | { id: number; referrer_creator_id: number; status: string }
    | undefined;
  if (!refRow || (req.authUser!.role !== 'admin' && refRow.referrer_creator_id !== req.authUser!.id)) {
    return res.status(404).json({ error: 'Indicação não encontrada.' });
  }
  if (refRow.status !== 'recusada') {
    return res.status(400).json({ error: 'Somente indicações recusadas podem ser contestadas.' });
  }

  db.prepare("UPDATE referrals SET status = 'em_contestacao', contest_reason = ? WHERE id = ?").run(
    reason,
    refId
  );
  recordAuditLog(req.authUser!.id, req.authUser!.role, 'REFERRAL_CONTESTED', 'referral', String(refId), {
    reason,
  });
  res.json({ ok: true });
});

apiRouter.get('/creator/gamification', requireAuth, requireRole(['creator', 'admin']), (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  evaluateCreatorMissionsAndAchievements(userId);

  const approvedCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM video_submissions WHERE creator_id = ? AND status = 'aprovado'")
      .get(userId) as { c: number }
  ).c;

  const levelInfo = computeCreatorLevel(approvedCount);

  const missions = db
    .prepare(
      `SELECT m.*, COALESCE(cm.progress_value, 0) as progress_value,
              COALESCE(cm.status, 'disponivel') as creator_status,
              cm.completed_at
       FROM missions m
       LEFT JOIN creator_missions cm ON cm.mission_id = m.id AND cm.creator_id = ?
       WHERE m.active = 1
       ORDER BY m.id ASC`
    )
    .all(userId);

  const achievements = db
    .prepare('SELECT * FROM creator_achievements WHERE creator_id = ? ORDER BY unlocked_at DESC')
    .all(userId);

  res.json({
    levelInfo,
    missions,
    achievements,
  });
});

apiRouter.get('/ranking', requireAuth, (req: AuthRequest, res) => {
  const period = String(req.query.period || 'all');
  const campaignId = req.query.campaignId ? Number(req.query.campaignId) : null;
  const productId = req.query.productId ? Number(req.query.productId) : null;
  const sortBy = String(req.query.sortBy || 'score');

  let dateClause = '';
  if (period === 'week') {
    dateClause = "AND vs.created_at >= datetime('now', '-7 days')";
  } else if (period === 'month') {
    dateClause = "AND vs.created_at >= datetime('now', '-30 days')";
  }

  const campaignClause = campaignId ? 'AND vs.campaign_id = ?' : '';
  const productClause = productId ? 'AND vs.product_id = ?' : '';
  const filterParams: number[] = [];
  if (campaignId) filterParams.push(campaignId);
  if (productId) filterParams.push(productId);

  const creators = db
    .prepare(
      `SELECT u.id, u.name, u.avatar_url, cp.public_alias, cp.display_preference, cp.tiktok_handle, cp.category
       FROM users u
       JOIN creator_profiles cp ON cp.user_id = u.id
       WHERE u.role = 'creator' AND cp.status = 'aprovado'`
    )
    .all() as Array<{
    id: number;
    name: string;
    avatar_url: string;
    public_alias: string;
    display_preference: string;
    tiktok_handle: string;
    category: string;
  }>;

  const rows = creators.map((c) => {
    const vidRow = db
      .prepare(
        `SELECT COUNT(*) as c FROM video_submissions vs
         WHERE vs.creator_id = ? AND vs.status = 'aprovado' ${dateClause} ${campaignClause} ${productClause}`
      )
      .get(c.id, ...filterParams) as { c: number };

    const saleFilterClause =
      (campaignId ? 'AND s.campaign_id = ?' : '') + (productId ? 'AND s.product_id = ?' : '');
    const saleDateClause =
      period === 'week'
        ? "AND s.created_at >= datetime('now', '-7 days')"
        : period === 'month'
          ? "AND s.created_at >= datetime('now', '-30 days')"
          : '';

    const saleRow = db
      .prepare(
        `SELECT COUNT(*) as sales_count, COALESCE(SUM(s.gmv_brl), 0) as gmv
         FROM sales s
         WHERE s.creator_id = ? AND s.status != 'estornada' ${saleDateClause} ${saleFilterClause}`
      )
      .get(c.id, ...filterParams) as { sales_count: number; gmv: number };

    const refRow = db
      .prepare(
        "SELECT COUNT(*) as c FROM referrals WHERE referrer_creator_id = ? AND status = 'concluida'"
      )
      .get(c.id) as { c: number };

    const achievements = db
      .prepare('SELECT title FROM creator_achievements WHERE creator_id = ?')
      .all(c.id) as Array<{ title: string }>;

    const approvedVideos = vidRow.c ?? 0;
    const salesCount = saleRow.sales_count ?? 0;
    const gmv = Number((saleRow.gmv ?? 0).toFixed(2));
    const referralsCount = refRow.c ?? 0;
    const score = approvedVideos * 10 + salesCount * 35 + Math.floor(gmv / 50) + referralsCount * 25;

    return {
      creator_id: c.id,
      display_name:
        c.display_preference === 'alias' && c.public_alias ? c.public_alias : c.name,
      avatar_url: c.avatar_url,
      tiktok_handle: c.tiktok_handle,
      category: c.category,
      approved_videos: approvedVideos,
      sales_count: salesCount,
      gmv_brl: gmv,
      referrals_count: referralsCount,
      score,
      achievements: achievements.map((a) => a.title),
    };
  });

  rows.sort((a, b) => {
    if (sortBy === 'videos') return b.approved_videos - a.approved_videos;
    if (sortBy === 'sales') return b.sales_count - a.sales_count;
    if (sortBy === 'gmv') return b.gmv_brl - a.gmv_brl;
    if (sortBy === 'referrals') return b.referrals_count - a.referrals_count;
    return b.score - a.score;
  });

  const campaignsList = db.prepare('SELECT id, title FROM campaigns').all();
  const productsList = db.prepare('SELECT id, name FROM products').all();

  res.json({
    ranking: rows.map((r, idx) => ({ ...r, position: idx + 1 })),
    filters: { campaigns: campaignsList, products: productsList },
  });
});

apiRouter.get('/notifications', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(req.authUser!.id);
  res.json(rows);
});

apiRouter.post('/notifications/read', requireAuth, (req: AuthRequest, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.authUser!.id);
  res.json({ ok: true });
});

apiRouter.get('/support/tickets', requireAuth, (req: AuthRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.authUser!.id);
  res.json(rows);
});

apiRouter.post('/support/tickets', requireAuth, (req: AuthRequest, res) => {
  const { subject, category, message } = req.body ?? {};
  if (!String(subject || '').trim() || !String(message || '').trim()) {
    return res.status(400).json({ error: 'Preencha assunto e mensagem.' });
  }
  const r = db
    .prepare(
      'INSERT INTO support_tickets (user_id, subject, category, message) VALUES (?, ?, ?, ?)'
    )
    .run(
      req.authUser!.id,
      String(subject).trim(),
      String(category || 'Geral').trim(),
      String(message).trim()
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

// ==================== SELLER PORTAL ====================

apiRouter.get('/seller/dashboard', requireAuth, requireRole(['seller', 'admin']), (req: AuthRequest, res) => {
  const sellerId = req.authUser!.id;
  const isAdmin = req.authUser!.role === 'admin';

  const products = (
    isAdmin
      ? db.prepare('SELECT * FROM products ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM products WHERE seller_id = ? ORDER BY created_at DESC').all(sellerId)
  ) as Array<Record<string, unknown>>;

  const campaigns = (
    isAdmin
      ? db
          .prepare(
            `SELECT c.*, p.name as product_name, p.image_url
             FROM campaigns c JOIN products p ON p.id = c.product_id ORDER BY c.created_at DESC`
          )
          .all()
      : db
          .prepare(
            `SELECT c.*, p.name as product_name, p.image_url
             FROM campaigns c JOIN products p ON p.id = c.product_id WHERE c.seller_id = ? ORDER BY c.created_at DESC`
          )
          .all(sellerId)
  ) as Array<Record<string, unknown>>;

  const enrichedCampaigns = campaigns.map((c) => {
    const materials = db
      .prepare('SELECT * FROM campaign_materials WHERE campaign_id = ? ORDER BY id ASC')
      .all(c.id);
    const participants = db
      .prepare(
        `SELECT cc.*, u.name as creator_name, cp.tiktok_handle
         FROM creator_campaigns cc
         JOIN users u ON u.id = cc.creator_id
         LEFT JOIN creator_profiles cp ON cp.user_id = cc.creator_id
         WHERE cc.campaign_id = ?`
      )
      .all(c.id);
    return { ...c, materials, participants };
  });

  const videos = isAdmin
    ? db
        .prepare(
          `SELECT vs.*, u.name as creator_name, cp.tiktok_handle, c.title as campaign_title, p.name as product_name
           FROM video_submissions vs
           JOIN users u ON u.id = vs.creator_id
           LEFT JOIN creator_profiles cp ON cp.user_id = vs.creator_id
           JOIN campaigns c ON c.id = vs.campaign_id
           JOIN products p ON p.id = vs.product_id
           ORDER BY vs.created_at DESC`
        )
        .all()
    : db
        .prepare(
          `SELECT vs.*, u.name as creator_name, cp.tiktok_handle, c.title as campaign_title, p.name as product_name
           FROM video_submissions vs
           JOIN users u ON u.id = vs.creator_id
           LEFT JOIN creator_profiles cp ON cp.user_id = vs.creator_id
           JOIN campaigns c ON c.id = vs.campaign_id
           JOIN products p ON p.id = vs.product_id
           WHERE c.seller_id = ?
           ORDER BY vs.created_at DESC`
        )
        .all(sellerId);

  const sales = isAdmin
    ? db
        .prepare(
          `SELECT s.*, u.name as creator_name, p.name as product_name, c.title as campaign_title
           FROM sales s
           JOIN users u ON u.id = s.creator_id
           JOIN products p ON p.id = s.product_id
           JOIN campaigns c ON c.id = s.campaign_id
           ORDER BY s.created_at DESC`
        )
        .all()
    : db
        .prepare(
          `SELECT s.*, u.name as creator_name, p.name as product_name, c.title as campaign_title
           FROM sales s
           JOIN users u ON u.id = s.creator_id
           JOIN products p ON p.id = s.product_id
           JOIN campaigns c ON c.id = s.campaign_id
           WHERE c.seller_id = ?
           ORDER BY s.created_at DESC`
        )
        .all(sellerId);

  const approvedCreators = db
    .prepare(
      `SELECT u.id, u.name, cp.tiktok_handle FROM users u
       JOIN creator_profiles cp ON cp.user_id = u.id
       WHERE u.role = 'creator' AND cp.status = 'aprovado'`
    )
    .all();

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 8')
    .all(sellerId);

  res.json({
    products: products.map((p) => ({
      ...p,
      benefits: parseSafeJsonArray(p.benefits_json as string),
      differentials: parseSafeJsonArray(p.differentials_json as string),
      allowed_claims: parseSafeJsonArray(p.allowed_claims_json as string),
    })),
    campaigns: enrichedCampaigns,
    videos,
    sales,
    approvedCreators,
    notifications,
  });
});

apiRouter.post('/seller/products', requireAuth, requireRole(['seller', 'admin']), (req: AuthRequest, res) => {
  const b = req.body ?? {};
  const name = String(b.name || '').trim();
  const category = String(b.category || 'Geral').trim();
  if (!name) return res.status(400).json({ error: 'Nome do produto é obrigatório.' });

  const r = db
    .prepare(
      `INSERT INTO products (
        seller_id, name, category, image_url, tiktok_shop_url, affiliate_link, description,
        benefits_json, differentials_json, target_audience, allowed_claims_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.authUser!.id,
      name,
      category,
      String(b.image_url || '').trim(),
      String(b.tiktok_shop_url || '').trim(),
      String(b.affiliate_link || '').trim(),
      String(b.description || '').trim(),
      JSON.stringify(Array.isArray(b.benefits) ? b.benefits : []),
      JSON.stringify(Array.isArray(b.differentials) ? b.differentials : []),
      String(b.target_audience || '').trim(),
      JSON.stringify(Array.isArray(b.allowed_claims) ? b.allowed_claims : [])
    );

  recordAuditLog(req.authUser!.id, req.authUser!.role, 'PRODUCT_CREATED', 'product', String(r.lastInsertRowid), {
    name,
  });
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

apiRouter.put('/seller/products/:id', requireAuth, requireRole(['seller', 'admin']), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT seller_id FROM products WHERE id = ?').get(id) as
    | { seller_id: number }
    | undefined;
  if (!existing || (req.authUser!.role !== 'admin' && existing.seller_id !== req.authUser!.id)) {
    return res.status(404).json({ error: 'Produto não encontrado.' });
  }
  const b = req.body ?? {};
  db.prepare(
    `UPDATE products SET name = ?, category = ?, tiktok_shop_url = ?, affiliate_link = ?, description = ?, target_audience = ? WHERE id = ?`
  ).run(
    String(b.name || '').trim(),
    String(b.category || '').trim(),
    String(b.tiktok_shop_url || '').trim(),
    String(b.affiliate_link || '').trim(),
    String(b.description || '').trim(),
    String(b.target_audience || '').trim(),
    id
  );
  res.json({ ok: true });
});

apiRouter.post('/seller/campaigns', requireAuth, requireRole(['seller', 'admin']), (req: AuthRequest, res) => {
  const b = req.body ?? {};
  const productId = Number(b.product_id);
  const product = db.prepare('SELECT id, seller_id FROM products WHERE id = ?').get(productId) as
    | { id: number; seller_id: number }
    | undefined;
  if (!product || (req.authUser!.role !== 'admin' && product.seller_id !== req.authUser!.id)) {
    return res.status(404).json({ error: 'Produto não encontrado.' });
  }

  const title = String(b.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Título da campanha é obrigatório.' });

  const r = db
    .prepare(
      `INSERT INTO campaigns (
        product_id, seller_id, title, requires_affiliate, initial_commission_pct, elevated_commission_pct,
        elevated_after_videos, elevated_duration_type, max_paid_videos_total, creator_cap_brl,
        daily_limit_per_creator, total_budget_brl, start_date, end_date, publication_rules, ai_guidelines
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      productId,
      req.authUser!.id,
      title,
      b.requires_affiliate ? 1 : 0,
      Number(b.initial_commission_pct ?? 7.5),
      Number(b.elevated_commission_pct ?? 15.0),
      Number(b.elevated_after_videos ?? 15),
      String(b.elevated_duration_type || 'campaign_duration'),
      Number(b.max_paid_videos_total ?? 500),
      Number(b.creator_cap_brl ?? 50.0),
      Number(b.daily_limit_per_creator ?? 3),
      Number(b.total_budget_brl ?? 3000.0),
      String(b.start_date || new Date().toISOString().slice(0, 10)),
      String(b.end_date || '2026-12-31'),
      String(b.publication_rules || '').trim(),
      String(b.ai_guidelines || '').trim()
    );

  const cpgId = Number(r.lastInsertRowid);
  recordAuditLog(req.authUser!.id, req.authUser!.role, 'CAMPAIGN_CREATED', 'campaign', String(cpgId), {
    title,
  });
  res.status(201).json({ id: cpgId });
});

apiRouter.post('/seller/campaigns/:id/materials', requireAuth, requireRole(['seller', 'admin']), (req: AuthRequest, res) => {
  const cpgId = Number(req.params.id);
  const cpg = db.prepare('SELECT id, product_id, seller_id FROM campaigns WHERE id = ?').get(cpgId) as
    | { id: number; product_id: number; seller_id: number }
    | undefined;
  if (!cpg || (req.authUser!.role !== 'admin' && cpg.seller_id !== req.authUser!.id)) {
    return res.status(404).json({ error: 'Campanha não encontrada.' });
  }
  const { material_type, title, content, asset_url } = req.body ?? {};
  if (!title || !content) {
    return res.status(400).json({ error: 'Título e conteúdo do material são obrigatórios.' });
  }
  const r = db
    .prepare(
      'INSERT INTO campaign_materials (campaign_id, product_id, material_type, title, content, asset_url) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      cpgId,
      cpg.product_id,
      String(material_type || 'prompt'),
      String(title).trim(),
      String(content).trim(),
      String(asset_url || '').trim()
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

apiRouter.post('/seller/campaigns/:id/ai-kit', requireAuth, requireRole(['seller', 'admin']), async (req: AuthRequest, res) => {
  const cpgId = Number(req.params.id);
  const cpg = db
    .prepare(
      `SELECT c.id, c.product_id, c.seller_id, p.name, p.category, p.description, p.target_audience
       FROM campaigns c JOIN products p ON p.id = c.product_id WHERE c.id = ?`
    )
    .get(cpgId) as
    | {
        id: number;
        product_id: number;
        seller_id: number;
        name: string;
        category: string;
        description: string;
        target_audience: string;
      }
    | undefined;

  if (!cpg || (req.authUser!.role !== 'admin' && cpg.seller_id !== req.authUser!.id)) {
    return res.status(404).json({ error: 'Campanha não encontrada.' });
  }

  try {
    const generated = await generateCampaignKitSuggestions({
      productName: cpg.name,
      category: cpg.category,
      description: cpg.description,
      targetAudience: cpg.target_audience,
    });

    const insertMat = db.prepare(
      'INSERT INTO campaign_materials (campaign_id, product_id, material_type, title, content, asset_url) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertMat.run(cpgId, cpg.product_id, 'prompt', 'Prompt IA Gerado', generated.prompt, '');
    insertMat.run(cpgId, cpg.product_id, 'gancho', 'Gancho 3s Gerado', generated.gancho, '');
    insertMat.run(cpgId, cpg.product_id, 'roteiro', 'Roteiro IA Gerado', generated.roteiro, '');
    insertMat.run(cpgId, cpg.product_id, 'cta', 'CTA Sugerido', generated.cta, '');
    insertMat.run(cpgId, cpg.product_id, 'legenda', 'Legenda Sugerida', generated.legenda, '');

    res.json({ ok: true, generated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao gerar kit com IA.';
    res.status(400).json({ error: message });
  }
});

apiRouter.post('/seller/sales', requireAuth, requireRole(['seller', 'admin']), (req: AuthRequest, res) => {
  const { creatorId, campaignId, orderRef, gmvBrl } = req.body ?? {};
  const gmv = Number(gmvBrl || 0);
  const cleanRef = String(orderRef || `TTK-ORD-${Date.now().toString().slice(-6)}`).trim();

  if (gmv <= 0) return res.status(400).json({ error: 'GMV deve ser maior que zero.' });

  const cpg = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(Number(campaignId)) as
    | { id: number; product_id: number; seller_id: number; initial_commission_pct: number; title: string }
    | undefined;
  if (!cpg || (req.authUser!.role !== 'admin' && cpg.seller_id !== req.authUser!.id)) {
    return res.status(404).json({ error: 'Campanha não encontrada.' });
  }

  const cId = Number(creatorId);
  const cc = db
    .prepare('SELECT current_commission_pct FROM creator_campaigns WHERE creator_id = ? AND campaign_id = ?')
    .get(cId, cpg.id) as { current_commission_pct: number } | undefined;

  const pct = cc?.current_commission_pct ?? cpg.initial_commission_pct;
  const commBrl = Number(((gmv * pct) / 100).toFixed(2));

  try {
    db.transaction(() => {
      const sRes = db
        .prepare(
          `INSERT INTO sales (creator_id, campaign_id, product_id, order_ref, gmv_brl, commission_pct_applied, commission_brl, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmada')`
        )
        .run(cId, cpg.id, cpg.product_id, cleanRef, gmv, pct, commBrl);
      const saleId = Number(sRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO commissions (sale_id, creator_id, campaign_id, amount_brl, pct_applied, status)
         VALUES (?, ?, ?, ?, ?, 'confirmada')`
      ).run(saleId, cId, cpg.id, commBrl, pct);

      db.prepare('INSERT OR IGNORE INTO wallets (creator_id) VALUES (?)').run(cId);
      db.prepare(
        "UPDATE wallets SET available_commission_brl = available_commission_brl + ?, updated_at = datetime('now') WHERE creator_id = ?"
      ).run(commBrl, cId);

      db.prepare(
        `INSERT INTO wallet_transactions (id, creator_id, category, amount_brl, status, origin_description, campaign_id, reference_id)
         VALUES (?, ?, 'comissao', ?, 'disponivel_pagamento', ?, ?, ?)`
      ).run(
        `TX-COM-${saleId}`,
        cId,
        commBrl,
        `Comissão ${pct}% sobre venda R$ ${gmv.toFixed(2).replace('.', ',')} (${cleanRef})`,
        cpg.id,
        cleanRef
      );

      recordNotification(
        cId,
        'Comissão confirmada!',
        `Venda ${cleanRef} atribuída gerou R$ ${commBrl.toFixed(2).replace('.', ',')} (${pct}%) na campanha "${cpg.title}".`,
        'comissao'
      );

      evaluateCreatorMissionsAndAchievements(cId);
    })();

    res.status(201).json({ ok: true, orderRef: cleanRef, commissionPct: pct, commissionBrl: commBrl });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao registrar venda.';
    res.status(400).json({ error: msg });
  }
});

// ==================== ADMIN PORTAL ====================

apiRouter.get('/admin/overview', requireAuth, requireRole(['admin']), (_req, res) => {
  const settings = getPlatformSettings();

  const creators = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.created_at, cp.*, rc.code as referral_code,
              w.available_video_brl, w.available_referral_brl, w.available_commission_brl, w.pending_brl, w.paid_total_brl
       FROM users u
       JOIN creator_profiles cp ON cp.user_id = u.id
       LEFT JOIN referral_codes rc ON rc.creator_id = u.id
       LEFT JOIN wallets w ON w.creator_id = u.id
       WHERE u.role = 'creator'
       ORDER BY u.created_at DESC`
    )
    .all();

  const campaigns = db
    .prepare(
      `SELECT c.*, p.name as product_name, sp.store_name as seller_name
       FROM campaigns c
       JOIN products p ON p.id = c.product_id
       LEFT JOIN seller_profiles sp ON sp.user_id = c.seller_id
       ORDER BY c.created_at DESC`
    )
    .all();

  const videos = db
    .prepare(
      `SELECT vs.*, u.name as creator_name, cp.tiktok_handle, c.title as campaign_title, p.name as product_name,
              vr.amount_brl as reward_amount_brl
       FROM video_submissions vs
       JOIN users u ON u.id = vs.creator_id
       LEFT JOIN creator_profiles cp ON cp.user_id = vs.creator_id
       JOIN campaigns c ON c.id = vs.campaign_id
       JOIN products p ON p.id = vs.product_id
       LEFT JOIN video_rewards vr ON vr.submission_id = vs.id
       ORDER BY
         CASE vs.status WHEN 'em_contestacao' THEN 1 WHEN 'em_analise' THEN 2 WHEN 'enviado' THEN 3 ELSE 4 END,
         vs.created_at DESC`
    )
    .all();

  const referrals = db
    .prepare(
      `SELECT r.*, u1.name as referrer_name, u2.name as referred_name, cp2.cpf as referred_cpf, cp2.status as referred_status
       FROM referrals r
       JOIN users u1 ON u1.id = r.referrer_creator_id
       JOIN users u2 ON u2.id = r.referred_creator_id
       LEFT JOIN creator_profiles cp2 ON cp2.user_id = r.referred_creator_id
       ORDER BY r.created_at DESC`
    )
    .all();

  const payouts = db
    .prepare(
      `SELECT py.*, u.name as creator_name, u.email as creator_email
       FROM payouts py
       JOIN users u ON u.id = py.creator_id
       ORDER BY py.created_at DESC`
    )
    .all();

  const transactions = db
    .prepare(
      `SELECT wt.*, u.name as creator_name, c.title as campaign_title
       FROM wallet_transactions wt
       JOIN users u ON u.id = wt.creator_id
       LEFT JOIN campaigns c ON c.id = wt.campaign_id
       ORDER BY wt.created_at DESC LIMIT 60`
    )
    .all();

  const fraudCases = db
    .prepare(
      `SELECT fc.*, u.name as target_name, u.email as target_email
       FROM fraud_cases fc
       JOIN users u ON u.id = fc.target_user_id
       ORDER BY fc.created_at DESC`
    )
    .all();

  const missions = db.prepare('SELECT * FROM missions ORDER BY id ASC').all();
  const tickets = db
    .prepare(
      `SELECT st.*, u.name as user_name, u.email as user_email
       FROM support_tickets st JOIN users u ON u.id = st.user_id ORDER BY st.created_at DESC`
    )
    .all();
  const auditLogs = db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50')
    .all();

  res.json({
    settings,
    creators,
    campaigns,
    videos,
    referrals,
    payouts,
    transactions,
    fraudCases,
    missions,
    tickets,
    auditLogs,
  });
});

apiRouter.put('/admin/settings', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const b = req.body ?? {};
  const allowed: Array<[string, string]> = [
    ['referrer_bonus_brl', String(Number(b.referrer_bonus_brl ?? 10).toFixed(2))],
    ['referred_bonus_brl', String(Number(b.referred_bonus_brl ?? 15).toFixed(2))],
    [
      'tier_counting_mode',
      b.tier_counting_mode === 'global_creator' ? 'global_creator' : 'per_product',
    ],
    [
      'cap_handling_mode',
      b.cap_handling_mode === 'full_tier_only' ? 'full_tier_only' : 'proportional_remainder',
    ],
    [
      'default_elevated_commission_duration',
      ['campaign_duration', 'product_active', 'cycle_30_days'].includes(
        b.default_elevated_commission_duration
      )
        ? b.default_elevated_commission_duration
        : 'campaign_duration',
    ],
    ['weekly_min_payout_brl', String(Number(b.weekly_min_payout_brl ?? 50).toFixed(2))],
    ['product_reward_cap_brl', String(Number(b.product_reward_cap_brl ?? 50).toFixed(2))],
    ['daily_video_limit_per_product', String(Math.max(1, Number(b.daily_video_limit_per_product ?? 3)))],
  ];

  const upsert = db.prepare(
    `INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  for (const [k, v] of allowed) {
    upsert.run(k, v);
  }

  recordAuditLog(req.authUser!.id, 'admin', 'SETTINGS_UPDATED', 'platform_settings', 'global', b);
  res.json({ ok: true, settings: getPlatformSettings() });
});

apiRouter.put('/admin/creators/:userId/status', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const targetId = Number(req.params.userId);
  const { status, category, rejection_reason } = req.body ?? {};
  const validStatuses = [
    'cadastro_incompleto',
    'aguardando_analise',
    'em_revisao',
    'aprovado',
    'reprovado',
    'suspenso',
  ];
  const validCategories = ['produtor_ia', 'creator_afiliado', 'creator_verificado'];

  if (!validStatuses.includes(status) || !validCategories.includes(category)) {
    return res.status(400).json({ error: 'Status ou categoria inválidos.' });
  }

  db.prepare(
    `UPDATE creator_profiles SET status = ?, category = ?, rejection_reason = ?, updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(status, category, String(rejection_reason || '').trim(), targetId);

  if (status === 'aprovado') {
    recordNotification(
      targetId,
      'Cadastro aprovado!',
      `Sua conta foi aprovada na categoria "${category}". Você já pode participar das campanhas elegíveis.`,
      'cadastro'
    );
    processReferralReleaseIfEligible(targetId);
  } else if (status === 'reprovado' || status === 'suspenso') {
    recordNotification(
      targetId,
      `Atualização cadastral: ${status}`,
      String(rejection_reason || 'Verifique os detalhes em Meu Cadastro.'),
      'cadastro'
    );
  }

  recordAuditLog(req.authUser!.id, 'admin', 'CREATOR_STATUS_UPDATED', 'creator_profile', String(targetId), {
    status,
    category,
  });
  res.json({ ok: true });
});

apiRouter.post('/admin/videos/:id/approve', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  try {
    const result = approveVideoSubmissionTx(
      Number(req.params.id),
      req.authUser!.id,
      'admin',
      String(req.body?.notes || 'Aprovado pela revisão administrativa.')
    );
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao aprovar vídeo.';
    res.status(400).json({ error: msg });
  }
});

apiRouter.post('/admin/videos/:id/reject', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const subId = Number(req.params.id);
  const reason = String(req.body?.reason || '').trim();
  const nextStatus = req.body?.needsCorrection ? 'aguardando_correcao' : 'reprovado';
  if (!reason) return res.status(400).json({ error: 'Informe o motivo da reprovação.' });

  const sub = db.prepare('SELECT creator_id, status FROM video_submissions WHERE id = ?').get(subId) as
    | { creator_id: number; status: string }
    | undefined;
  if (!sub) return res.status(404).json({ error: 'Vídeo não encontrado.' });
  if (sub.status === 'aprovado') {
    return res.status(400).json({ error: 'Vídeo já aprovado. Use estorno financeiro se necessário.' });
  }

  db.prepare(
    "UPDATE video_submissions SET status = ?, rejection_reason = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(nextStatus, reason, subId);

  db.prepare(
    "INSERT INTO video_reviews (submission_id, reviewer_user_id, reviewer_type, decision, notes) VALUES (?, ?, 'admin', ?, ?)"
  ).run(subId, req.authUser!.id, nextStatus, reason);

  recordNotification(sub.creator_id, 'Vídeo não aprovado', `Motivo: ${reason}`, 'video');
  recordAuditLog(req.authUser!.id, 'admin', 'VIDEO_REJECTED', 'video_submission', String(subId), {
    nextStatus,
    reason,
  });

  res.json({ ok: true });
});

apiRouter.post('/admin/referrals/:id/decision', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const refId = Number(req.params.id);
  const { decision, reason } = req.body ?? {};
  const ref = db.prepare('SELECT * FROM referrals WHERE id = ?').get(refId) as
    | { id: number; referred_creator_id: number; status: string }
    | undefined;
  if (!ref) return res.status(404).json({ error: 'Indicação não encontrada.' });

  if (decision === 'aprovar') {
    db.prepare("UPDATE referrals SET status = 'elegivel', rejection_reason = '' WHERE id = ?").run(refId);
    processReferralReleaseIfEligible(ref.referred_creator_id);
  } else if (decision === 'recusar') {
    db.prepare("UPDATE referrals SET status = 'recusada', rejection_reason = ? WHERE id = ?").run(
      String(reason || 'Recusada na verificação antifraude.'),
      refId
    );
  } else {
    return res.status(400).json({ error: 'Decisão inválida.' });
  }

  recordAuditLog(req.authUser!.id, 'admin', 'REFERRAL_DECISION', 'referral', String(refId), {
    decision,
    reason,
  });
  res.json({ ok: true });
});

apiRouter.post('/admin/payouts/generate-batch', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const settings = getPlatformSettings();
  const minPayout = settings.weekly_min_payout_brl;
  const batchCode = `LOTE-${new Date().toISOString().slice(0, 10)}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;

  const eligibleWallets = db
    .prepare(
      `SELECT w.*, cp.pix_key FROM wallets w
       JOIN creator_profiles cp ON cp.user_id = w.creator_id
       WHERE (w.available_video_brl + w.available_referral_brl + w.available_commission_brl) >= ?`
    )
    .all(minPayout) as Array<{
    creator_id: number;
    available_video_brl: number;
    available_referral_brl: number;
    available_commission_brl: number;
    pix_key: string;
  }>;

  if (eligibleWallets.length === 0) {
    return res.status(400).json({
      error: `Nenhum creator possui saldo disponível igual ou superior ao mínimo de R$ ${minPayout.toFixed(2).replace('.', ',')}.`,
    });
  }

  let createdCount = 0;
  db.transaction(() => {
    for (const w of eligibleWallets) {
      const total = Number(
        (w.available_video_brl + w.available_referral_brl + w.available_commission_brl).toFixed(2)
      );
      if (total < minPayout) continue;

      const pRes = db
        .prepare(
          `INSERT INTO payouts (batch_code, creator_id, amount_brl, pix_key, status, scheduled_date)
           VALUES (?, ?, ?, ?, 'processando', date('now'))`
        )
        .run(batchCode, w.creator_id, total, w.pix_key || 'PIX não informado');

      db.prepare(
        `UPDATE wallets SET
          available_video_brl = 0, available_referral_brl = 0, available_commission_brl = 0,
          updated_at = datetime('now')
         WHERE creator_id = ?`
      ).run(w.creator_id);

      db.prepare(
        `INSERT INTO wallet_transactions (id, creator_id, category, amount_brl, status, origin_description, reference_id)
         VALUES (?, ?, 'pagamento', ?, 'processando', ?, ?)`
      ).run(
        `TX-PAY-${pRes.lastInsertRowid}`,
        w.creator_id,
        -total,
        `Lote semanal ${batchCode} em processamento via PIX`,
        batchCode
      );
      createdCount++;
    }
  })();

  recordAuditLog(req.authUser!.id, 'admin', 'PAYOUT_BATCH_GENERATED', 'payout', batchCode, {
    createdCount,
  });
  res.json({ ok: true, batchCode, createdCount });
});

apiRouter.post('/admin/payouts/:id/mark-paid', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const payoutId = Number(req.params.id);
  const payout = db.prepare('SELECT * FROM payouts WHERE id = ?').get(payoutId) as
    | { id: number; creator_id: number; amount_brl: number; batch_code: string; status: string }
    | undefined;
  if (!payout || payout.status !== 'processando') {
    return res.status(400).json({ error: 'Pagamento não encontrado ou já processado.' });
  }

  db.transaction(() => {
    db.prepare("UPDATE payouts SET status = 'pago', paid_at = datetime('now') WHERE id = ?").run(
      payoutId
    );
    db.prepare(
      "UPDATE wallets SET paid_total_brl = paid_total_brl + ?, updated_at = datetime('now') WHERE creator_id = ?"
    ).run(payout.amount_brl, payout.creator_id);

    db.prepare(
      "UPDATE wallet_transactions SET status = 'pago' WHERE reference_id = ? AND creator_id = ? AND category = 'pagamento'"
    ).run(payout.batch_code, payout.creator_id);

    recordNotification(
      payout.creator_id,
      'Pagamento processado!',
      `Seu pagamento semanal de R$ ${payout.amount_brl.toFixed(2).replace('.', ',')} (${payout.batch_code}) foi concluído.`,
      'pagamento'
    );
  })();

  res.json({ ok: true });
});

apiRouter.post('/admin/transactions/:id/refund', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const txId = String(req.params.id);
  const reason = String(req.body?.reason || 'Estorno administrativo').trim();
  const tx = db.prepare('SELECT * FROM wallet_transactions WHERE id = ?').get(txId) as
    | {
        id: string;
        creator_id: number;
        category: string;
        amount_brl: number;
        status: string;
        campaign_id: number | null;
      }
    | undefined;

  if (!tx || tx.amount_brl <= 0 || tx.status === 'estornado') {
    return res.status(400).json({ error: 'Transação não elegível para estorno.' });
  }

  db.transaction(() => {
    db.prepare("UPDATE wallet_transactions SET status = 'estornado' WHERE id = ?").run(txId);
    const estornoId = `TX-EST-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    db.prepare(
      `INSERT INTO wallet_transactions (id, creator_id, category, amount_brl, status, origin_description, campaign_id, reference_id)
       VALUES (?, ?, 'estorno', ?, 'estornado', ?, ?, ?)`
    ).run(estornoId, tx.creator_id, -tx.amount_brl, `Estorno de ${tx.id}: ${reason}`, tx.campaign_id, tx.id);

    if (tx.category === 'video' || tx.category === 'missao') {
      db.prepare(
        'UPDATE wallets SET available_video_brl = MAX(0, available_video_brl - ?) WHERE creator_id = ?'
      ).run(tx.amount_brl, tx.creator_id);
    } else if (tx.category === 'indicacao') {
      db.prepare(
        'UPDATE wallets SET available_referral_brl = MAX(0, available_referral_brl - ?) WHERE creator_id = ?'
      ).run(tx.amount_brl, tx.creator_id);
    } else if (tx.category === 'comissao') {
      db.prepare(
        'UPDATE wallets SET available_commission_brl = MAX(0, available_commission_brl - ?) WHERE creator_id = ?'
      ).run(tx.amount_brl, tx.creator_id);
    }

    recordAuditLog(req.authUser!.id, 'admin', 'TRANSACTION_REFUNDED', 'wallet_transaction', txId, {
      reason,
      amount: tx.amount_brl,
    });
  })();

  res.json({ ok: true });
});

apiRouter.put('/admin/campaigns/:id/status', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!['ativa', 'pausada', 'encerrada'].includes(status)) {
    return res.status(400).json({ error: 'Status inválido.' });
  }
  db.prepare('UPDATE campaigns SET status = ? WHERE id = ?').run(status, id);
  recordAuditLog(req.authUser!.id, 'admin', 'CAMPAIGN_STATUS_UPDATED', 'campaign', String(id), {
    status,
  });
  res.json({ ok: true });
});

apiRouter.post('/admin/fraud/:id/resolve', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { action, notes } = req.body ?? {};
  const fc = db.prepare('SELECT * FROM fraud_cases WHERE id = ?').get(id) as
    | { id: number; target_user_id: number }
    | undefined;
  if (!fc) return res.status(404).json({ error: 'Caso não encontrado.' });

  if (action === 'warn') {
    db.prepare(
      "UPDATE fraud_cases SET status = 'resolvido_advertencia', resolution_notes = ?, resolved_at = datetime('now') WHERE id = ?"
    ).run(String(notes || 'Advertência formal aplicada.'), id);
    db.prepare('UPDATE creator_profiles SET warning_count = warning_count + 1 WHERE user_id = ?').run(
      fc.target_user_id
    );
    recordNotification(
      fc.target_user_id,
      'Advertência antifraude',
      String(notes || 'Detectamos irregularidade em envio recente. Revise as regras da campanha.'),
      'seguranca'
    );
  } else if (action === 'suspend') {
    db.prepare(
      "UPDATE fraud_cases SET status = 'resolvido_suspensao', resolution_notes = ?, resolved_at = datetime('now') WHERE id = ?"
    ).run(String(notes || 'Conta suspensa por violação antifraude.'), id);
    db.prepare("UPDATE creator_profiles SET status = 'suspenso' WHERE user_id = ?").run(
      fc.target_user_id
    );
  } else {
    db.prepare(
      "UPDATE fraud_cases SET status = 'descartado', resolution_notes = ?, resolved_at = datetime('now') WHERE id = ?"
    ).run(String(notes || 'Falso positivo descartado.'), id);
  }

  recordAuditLog(req.authUser!.id, 'admin', 'FRAUD_RESOLVED', 'fraud_case', String(id), {
    action,
    notes,
  });
  res.json({ ok: true });
});

apiRouter.post('/admin/missions', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const b = req.body ?? {};
  const r = db
    .prepare(
      `INSERT INTO missions (title, description, scope, metric_type, target_value, reward_brl, start_date, end_date, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      String(b.title || '').trim(),
      String(b.description || '').trim(),
      b.scope === 'coletiva' ? 'coletiva' : 'individual',
      String(b.metric_type || 'videos_aprovados'),
      Math.max(1, Number(b.target_value || 1)),
      Math.max(0, Number(b.reward_brl || 10)),
      String(b.start_date || '2026-11-01'),
      String(b.end_date || '2026-12-31')
    );
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

apiRouter.post('/admin/support/:id/reply', requireAuth, requireRole(['admin']), (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const reply = String(req.body?.reply || '').trim();
  if (!reply) return res.status(400).json({ error: 'Informe a resposta.' });
  db.prepare("UPDATE support_tickets SET admin_reply = ?, status = 'resolvido' WHERE id = ?").run(
    reply,
    id
  );
  res.json({ ok: true });
});

apiRouter.get('/admin/export-financial', requireAuth, requireRole(['admin']), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT wt.id, wt.created_at, u.name, u.email, wt.category, wt.amount_brl, wt.status, wt.origin_description, wt.reference_id
       FROM wallet_transactions wt JOIN users u ON u.id = wt.creator_id ORDER BY wt.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const header = 'ID;Data;Creator;Email;Categoria;Valor_BRL;Status;Origem;Referencia';
  const lines = rows.map((r) =>
    [
      r.id,
      r.created_at,
      `"${String(r.name).replace(/"/g, '""')}"`,
      r.email,
      r.category,
      r.amount_brl,
      r.status,
      `"${String(r.origin_description).replace(/"/g, '""')}"`,
      r.reference_id,
    ].join(';')
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="relatorio-financeiro-aicreator.csv"');
  res.send([header, ...lines].join('\n'));
});

// ==================== REAL TIKTOK SHOP STORE & PRODUCT IMPORTER ====================

interface RealStoreRow {
  id: string;
  name: string;
  tiktok_shop_url: string;
  tiktok_handle: string;
  cnpj: string;
  category: string;
  contact_name: string;
  contact_email: string;
  contact_whatsapp: string;
  description: string;
  avg_commission_pct: number;
  agency_fee_pct: number;
  creator_net_commission_pct: number;
  sample_stock_total: number;
  accepts_ai_videos: number;
  accepts_lives: number;
  min_score_required: number;
  banner_image_url: string;
  plan_id: string;
  owner_uid?: string | null;
  created_at: string;
  updated_at: string;
}

interface RealProductRow {
  id: string;
  store_id: string;
  tiktok_product_id: string;
  tiktok_url: string;
  canonical_url: string;
  name: string;
  category: string;
  seller_name: string;
  price_brl: number;
  image_url: string;
  description: string;
  base_commission_pct: number;
  elevated_commission_pct: number;
  agency_commission_pct: number;
  daily_limit: number;
  target_valid_videos: number;
  min_score_required: number;
  samples_available: number;
  accepts_ai_videos: number;
  accepts_lives: number;
  extraction_status: string;
  angles_json: string;
  created_at: string;
}

function mapRealStoreRow(row: RealStoreRow, productsCount: number) {
  const validPlans = new Set(['starter', 'standard', 'pro', 'enterprise']);
  return {
    id: row.id,
    name: row.name,
    category: row.category || 'Beleza & Skincare',
    planId: validPlans.has(row.plan_id) ? row.plan_id : 'starter',
    bannerImageUrl: resolveDashboardMediaUrl(
      row.banner_image_url,
      DASHBOARD_MEDIA.storeBeauty
    ),
    description:
      row.description ||
      'Loja oficial cadastrada com link direto do TikTok Shop para campanhas de afiliados e vídeos na Mansory.',
    productsCount,
    activeCampaignsCount: productsCount,
    organicScore: 86,
    avgCommissionPct: Number(row.avg_commission_pct || 15),
    agencyFeePct: Number(row.agency_fee_pct || 3),
    creatorNetCommissionPct: Number(row.creator_net_commission_pct || 12),
    sampleStockTotal: Number(row.sample_stock_total || 0),
    conversionRatePct: 0,
    creatorSatisfaction: 5,
    acceptsAiVideos: Boolean(row.accepts_ai_videos),
    acceptsLives: Boolean(row.accepts_lives),
    minScoreRequired: Number(row.min_score_required || 0),
    extraRewardsNote: 'Loja real integrada via link TikTok Shop na rede Mansory.',
    isSponsoredHighlight: false,
    onboardingPending: false,
    isRealRegistered: true,
    tiktokHandle: row.tiktok_handle || undefined,
    contactName: row.contact_name || undefined,
    contactEmail: row.contact_email || undefined,
    contactWhatsapp: row.contact_whatsapp || undefined,
    cnpj: row.cnpj || undefined,
    tiktokShopUrl: row.tiktok_shop_url,
    createdAt: row.created_at,
  };
}

function mapRealProductRow(row: RealProductRow) {
  let angles: Array<{
    id: string;
    angleTitle: string;
    hook3s: string;
    script916: string;
    aiVideoPrompt: string;
    isAiGenerated?: boolean;
  }> = [];
  try {
    const parsed = JSON.parse(row.angles_json || '[]');
    if (Array.isArray(parsed)) angles = parsed;
  } catch {
    angles = [];
  }
  if (angles.length === 0) {
    angles = [
      {
        id: `ang-${row.id}`,
        angleTitle: 'Demonstração Direta TikTok Shop + Prova Visual',
        hook3s: `"Olha o produto oficial de ${row.seller_name} que acabou de entrar no TikTok Shop: ${row.name}."`,
        script916:
          '[0-3s] Gancho visual mostrando o produto em destaque.\n[3-14s] Demonstração prática dos principais benefícios.\n[14-20s] Chamada direta para clicar no carrinho oficial do TikTok Shop.',
        aiVideoPrompt: `Vídeo vertical 9:16 comercial autêntico demonstrando ${row.name}, luz natural, detalhes nítidos em close-up, estilo de alta conversão para TikTok Shop.`,
      },
    ];
  }

  return {
    id: row.id,
    storeId: row.store_id,
    tiktokProductId: row.tiktok_product_id || undefined,
    tiktokShopUrl: row.tiktok_url,
    name: row.name,
    category: row.category || 'Beleza & Skincare',
    sellerName: row.seller_name,
    priceBrl: Number(row.price_brl || 0),
    imageUrl: resolveDashboardMediaUrl(row.image_url, DASHBOARD_MEDIA.productSerum),
    affiliateLink: row.tiktok_url,
    description: row.description || undefined,
    dailyLimit: Number(row.daily_limit || 3),
    todayCount: 0,
    validVideosCount: 0,
    targetValidVideos: Number(row.target_valid_videos || 15),
    baseCommissionPct: Number(row.base_commission_pct || 10),
    elevatedCommissionPct: Number(row.elevated_commission_pct || 15),
    agencyCommissionPct: Number(row.agency_commission_pct || 3),
    upgraded15Confirmed: false,
    minScoreRequired: Number(row.min_score_required || 0),
    acceptsAiVideos: Boolean(row.accepts_ai_videos),
    acceptsLives: Boolean(row.accepts_lives),
    samplesAvailable: Number(row.samples_available || 0),
    extraBonusNote: row.tiktok_product_id
      ? `Importado do TikTok Shop · ID ${row.tiktok_product_id}`
      : 'Importado diretamente via link do TikTok Shop',
    active: true,
    isRealImported: true,
    extractionStatus: row.extraction_status as
      | 'extracted'
      | 'partial'
      | 'captcha_protected'
      | 'manual',
    angles,
  };
}

apiRouter.post('/tiktok-shop/inspect-link', requireFirebaseUser, limitFetch, async (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  if (!rawUrl) {
    return res.status(400).json({ error: 'Cole o link da loja ou produto do TikTok Shop.' });
  }
  if (rawUrl.length > 2500) {
    return res.status(400).json({ error: 'URL excede o tamanho máximo suportado.' });
  }

  try {
    const result = await inspectTikTokShopLink(rawUrl);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Não foi possível validar o link do TikTok Shop.';
    res.status(400).json({ error: msg });
  }
});

apiRouter.post('/tiktok-shop/parse-text', requireFirebaseUser, limitFetch, (req, res) => {
  const rawText = String(req.body?.text || '').trim();
  if (!rawText) {
    return res.status(400).json({ error: 'Cole o texto copiado da página do produto.' });
  }
  const extracted = parsePastedSellerCenterText(rawText.slice(0, 12000));
  res.json({ ok: true, extracted });
});

apiRouter.get('/tiktok-shop/audit-status', requireFirebaseUser, requireFirebaseAdmin, (_req, res) => {
  const hasPartnerAppKey = Boolean(process.env.TIKTOK_SHOP_APP_KEY);
  const hasPartnerAppSecret = Boolean(process.env.TIKTOK_SHOP_APP_SECRET);
  const hasWebhookSecret = Boolean(process.env.TIKTOK_SHOP_WEBHOOK_SECRET);
  const partnerApiConfigured = hasPartnerAppKey && hasPartnerAppSecret;

  res.json({
    auditedAt: new Date().toISOString(),
    partnerApiConfigured,
    summary: partnerApiConfigured
      ? 'Credenciais da Partner API detectadas, porém endpoints de mutação direta ainda exigem autorização OAuth da loja.'
      : 'Modo Fluxo Externo Assistido ativo: a Mansory não possui integração oficial TikTok Shop Partner API autenticada para executar alterações diretas na conta do Seller.',
    availableApis: [
      {
        endpoint: 'POST /api/tiktok-shop/inspect-link',
        scope: 'Leitura assistida de metadados públicos e extração de IDs canônicos de links oficiais do TikTok Shop (sujeito à verificação anti-robô do TikTok).',
        status: 'ativo',
      },
      {
        endpoint: 'POST /api/tiktok-shop/parse-text',
        scope: 'Análise assistida de texto copiado da Central do Vendedor para preencher cadastro de produtos.',
        status: 'ativo',
      },
      {
        endpoint: 'TikTok Shop Partner Open API (Affiliate / Promotions / Samples)',
        scope: 'Criação remota de Target/Open Collaboration, cupons de loja e aprovação direta de Free Samples.',
        status: partnerApiConfigured ? 'credencial_sem_oauth' : 'nao_configurada',
      },
    ],
    permissions: partnerApiConfigured
      ? ['Credenciais de aplicativo presentes no servidor (sem token OAuth de loja autorizado)']
      : ['Nenhuma permissão OAuth da TikTok Shop Partner API autorizada'],
    tokensAndAuth: {
      sellerOAuthConnected: false,
      activeTokensCount: 0,
      note: 'Nenhuma conta Seller TikTok Shop possui token OAuth ativo na Mansory. Todas as configurações oficiais devem ser feitas diretamente no TikTok Shop Seller / Affiliate Center.',
    },
    webhooks: {
      configured: hasWebhookSecret,
      activeSubscriptions: [],
      note: 'Nenhum webhook oficial de pedidos, comissões ou amostras do TikTok Shop está conectado no momento.',
    },
    syncableOperations: [
      'Validação de domínio oficial TikTok / TikTok Shop (HTTPS)',
      'Extração de ID de produto e identificador de loja a partir de links oficiais',
      'Leitura de metadados públicos quando não bloqueados por verificação anti-robô',
      'Persistência em tempo real no Firebase Firestore de campanhas, links oficiais, status interno, status externo confirmado e histórico auditável',
    ],
    humanInterventionOperations: [
      'Criar ou alterar Target Collaboration / Open Collaboration para aumento de comissão no TikTok Shop Affiliate Center',
      'Gerar e copiar o link oficial da colaboração para disponibilizar ao Creator na Mansory',
      'Criar, ativar ou encerrar Cupons de Desconto dentro da conta oficial do Seller no TikTok Shop',
      'Habilitar Free Samples, definir estoque e escolher aprovação manual ou automática no TikTok Shop',
      'Solicitação efetiva da amostra pelo Creator diretamente na página oficial do TikTok Shop',
      'Aprovação ou recusa manual da amostra pelo Seller dentro do TikTok Shop e registro do resultado/evidência na Mansory',
      'Confirmação de envio e entrega do pedido de amostra com protocolo/ID oficial do TikTok Shop',
    ],
  });
});

apiRouter.get('/tiktok-shop/stores', optionalFirebaseUser, (req: FirebaseAuthRequest, res) => {
  const storeRows = db
    .prepare('SELECT * FROM tiktok_real_stores ORDER BY created_at DESC')
    .all() as RealStoreRow[];
  const productRows = db
    .prepare('SELECT * FROM tiktok_real_products ORDER BY created_at DESC')
    .all() as RealProductRow[];

  const countByStore = new Map<string, number>();
  for (const p of productRows) {
    countByStore.set(p.store_id, (countByStore.get(p.store_id) || 0) + 1);
  }

  res.json({
    stores: storeRows.map((s) => {
      const mapped = mapRealStoreRow(s, countByStore.get(s.id) || 0);
      if (canManageRealStore(req, s)) return mapped;
      // Seller PII (CNPJ, contact) is only for the owner and the administration.
      const { cnpj: _cnpj, contactName: _cn, contactEmail: _ce, contactWhatsapp: _cw, ...publicFields } =
        mapped as typeof mapped & Record<string, unknown>;
      return publicFields;
    }),
    products: productRows.map(mapRealProductRow),
  });
});

apiRouter.post('/tiktok-shop/stores', requireFirebaseUser, limitWrite, (req: FirebaseAuthRequest, res) => {
  const b = req.body ?? {};
  const name = String(b.name || '').trim().slice(0, 120);
  const tiktokShopUrl = String(b.tiktokShopUrl || '').trim().slice(0, 2200);
  const cnpj = String(b.cnpj || '').trim().slice(0, 32);
  const category = String(b.category || 'Beleza & Skincare').trim().slice(0, 80);
  const contactName = String(b.contactName || '').trim().slice(0, 120);
  const contactEmail = String(b.contactEmail || '').trim().slice(0, 160);
  const contactWhatsapp = String(b.contactWhatsapp || '').trim().slice(0, 40);
  const description = String(b.description || '').trim().slice(0, 800);
  const bannerImageUrl = resolveDashboardMediaUrl(
    String(b.bannerImageUrl || '').trim(),
    DASHBOARD_MEDIA.storeBeauty
  );
  // Commercial terms (plan + Mansory fee) are defined only by the administration.
  const callerIsAdmin = Boolean(req.firebaseUser?.isAdmin);
  const planId =
    callerIsAdmin && ['starter', 'standard', 'pro', 'enterprise'].includes(String(b.planId))
      ? String(b.planId)
      : 'starter';

  if (name.length < 2) {
    return res.status(400).json({ error: 'Informe o nome oficial da loja no TikTok Shop.' });
  }
  const urlCheck = isAllowedTikTokUrl(tiktokShopUrl, true);
  if (!urlCheck.valid) {
    return res.status(400).json({ error: urlCheck.reason || 'Informe um link oficial do TikTok Shop.' });
  }
  if (!isSafeImageUrl(bannerImageUrl)) {
    return res.status(400).json({ error: 'Imagem da loja inválida ou acima do limite permitido.' });
  }

  const ids = extractIdsFromTikTokUrl(tiktokShopUrl);
  const tiktokHandle = String(b.tiktokHandle || ids.shopHandle || '').trim().slice(0, 64);

  const avgCommissionPct = Math.max(1, Math.min(60, Number(b.avgCommissionPct ?? 15)));
  const agencyFeePct = callerIsAdmin ? Math.max(0, Math.min(20, Number(b.agencyFeePct ?? 3))) : 3;
  const creatorNetCommissionPct = Math.max(1, Number((avgCommissionPct - agencyFeePct).toFixed(1)));
  const sampleStockTotal = Math.max(0, Math.min(100000, Math.round(Number(b.sampleStockTotal ?? 0))));
  const minScoreRequired = Math.max(0, Math.min(1000, Math.round(Number(b.minScoreRequired ?? 0))));
  const acceptsAiVideos = b.acceptsAiVideos === false ? 0 : 1;
  const acceptsLives = b.acceptsLives === false ? 0 : 1;

  const id = `real-store-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;

  db.prepare(
    `INSERT INTO tiktok_real_stores (
      id, name, tiktok_shop_url, tiktok_handle, cnpj, category, contact_name, contact_email,
      contact_whatsapp, description, avg_commission_pct, agency_fee_pct, creator_net_commission_pct,
      sample_stock_total, accepts_ai_videos, accepts_lives, min_score_required, banner_image_url, plan_id,
      owner_uid
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    name,
    tiktokShopUrl,
    tiktokHandle,
    cnpj,
    category,
    contactName,
    contactEmail,
    contactWhatsapp,
    description,
    avgCommissionPct,
    agencyFeePct,
    creatorNetCommissionPct,
    sampleStockTotal,
    acceptsAiVideos,
    acceptsLives,
    minScoreRequired,
    bannerImageUrl,
    planId,
    req.firebaseUser!.uid
  );

  const created = db.prepare('SELECT * FROM tiktok_real_stores WHERE id = ?').get(id) as RealStoreRow;
  res.status(201).json({ ok: true, store: mapRealStoreRow(created, 0) });
});

apiRouter.put('/tiktok-shop/stores/:id', requireFirebaseUser, limitWrite, (req: FirebaseAuthRequest, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT * FROM tiktok_real_stores WHERE id = ?').get(id) as
    | RealStoreRow
    | undefined;
  if (existing && !canManageRealStore(req, existing)) {
    return res.status(403).json({ error: 'Você não tem permissão para alterar esta loja.' });
  }
  if (!existing) {
    return res.status(404).json({ error: 'Loja real não encontrada.' });
  }

  const b = req.body ?? {};
  const name = String(b.name ?? existing.name).trim().slice(0, 120);
  const tiktokShopUrl = String(b.tiktokShopUrl ?? existing.tiktok_shop_url).trim().slice(0, 2200);
  const bannerImageUrl = String(b.bannerImageUrl ?? existing.banner_image_url).trim();

  if (name.length < 2) {
    return res.status(400).json({ error: 'Informe um nome válido para a loja.' });
  }
  const urlCheck = isAllowedTikTokUrl(tiktokShopUrl, true);
  if (!urlCheck.valid) {
    return res.status(400).json({ error: urlCheck.reason || 'Link da loja TikTok Shop inválido.' });
  }
  if (!isSafeImageUrl(bannerImageUrl)) {
    return res.status(400).json({ error: 'Imagem da loja inválida.' });
  }

  const avgCommissionPct = Math.max(1, Math.min(60, Number(b.avgCommissionPct ?? existing.avg_commission_pct)));
  const agencyFeePct = req.firebaseUser?.isAdmin
    ? Math.max(0, Math.min(20, Number(b.agencyFeePct ?? existing.agency_fee_pct)))
    : existing.agency_fee_pct;
  const creatorNetCommissionPct = Math.max(1, Number((avgCommissionPct - agencyFeePct).toFixed(1)));

  db.prepare(
    `UPDATE tiktok_real_stores SET
      name = ?, tiktok_shop_url = ?, tiktok_handle = ?, cnpj = ?, category = ?,
      contact_name = ?, contact_email = ?, contact_whatsapp = ?, description = ?,
      avg_commission_pct = ?, agency_fee_pct = ?, creator_net_commission_pct = ?,
      sample_stock_total = ?, accepts_ai_videos = ?, accepts_lives = ?,
      min_score_required = ?, banner_image_url = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    name,
    tiktokShopUrl,
    String(b.tiktokHandle ?? existing.tiktok_handle).trim().slice(0, 64),
    String(b.cnpj ?? existing.cnpj).trim().slice(0, 32),
    String(b.category ?? existing.category).trim().slice(0, 80),
    String(b.contactName ?? existing.contact_name).trim().slice(0, 120),
    String(b.contactEmail ?? existing.contact_email).trim().slice(0, 160),
    String(b.contactWhatsapp ?? existing.contact_whatsapp).trim().slice(0, 40),
    String(b.description ?? existing.description).trim().slice(0, 800),
    avgCommissionPct,
    agencyFeePct,
    creatorNetCommissionPct,
    Math.max(0, Math.round(Number(b.sampleStockTotal ?? existing.sample_stock_total))),
    b.acceptsAiVideos === undefined ? existing.accepts_ai_videos : b.acceptsAiVideos ? 1 : 0,
    b.acceptsLives === undefined ? existing.accepts_lives : b.acceptsLives ? 1 : 0,
    Math.max(0, Math.min(1000, Math.round(Number(b.minScoreRequired ?? existing.min_score_required)))),
    bannerImageUrl,
    id
  );

  db.prepare('UPDATE tiktok_real_products SET seller_name = ? WHERE store_id = ?').run(name, id);

  const updated = db.prepare('SELECT * FROM tiktok_real_stores WHERE id = ?').get(id) as RealStoreRow;
  const countRow = db
    .prepare('SELECT COUNT(*) as c FROM tiktok_real_products WHERE store_id = ?')
    .get(id) as { c: number };
  res.json({ ok: true, store: mapRealStoreRow(updated, countRow.c) });
});

apiRouter.delete('/tiktok-shop/stores/:id', requireFirebaseUser, limitWrite, (req: FirebaseAuthRequest, res) => {
  const id = String(req.params.id || '').trim();
  const target = db.prepare('SELECT owner_uid FROM tiktok_real_stores WHERE id = ?').get(id) as
    | { owner_uid: string | null }
    | undefined;
  if (target && !canManageRealStore(req, target)) {
    return res.status(403).json({ error: 'Você não tem permissão para remover esta loja.' });
  }
  const r = db.prepare('DELETE FROM tiktok_real_stores WHERE id = ?').run(id);
  if (r.changes === 0) {
    return res.status(404).json({ error: 'Loja real não encontrada.' });
  }
  res.json({ ok: true, id });
});

apiRouter.post('/tiktok-shop/products', requireFirebaseUser, limitWrite, async (req: FirebaseAuthRequest, res) => {
  const b = req.body ?? {};
  const storeId = String(b.storeId || '').trim();
  const tiktokUrl = String(b.tiktokUrl || '').trim().slice(0, 2500);
  const name = String(b.name || '').trim().slice(0, 180);
  const category = String(b.category || 'Beleza & Skincare').trim().slice(0, 80);
  const description = String(b.description || '').trim().slice(0, 800);
  const imageUrl = resolveDashboardMediaUrl(
    String(b.imageUrl || '').trim(),
    DASHBOARD_MEDIA.productSerum
  );

  if (!storeId) {
    return res.status(400).json({ error: 'Selecione ou cadastre a loja real antes de importar o produto.' });
  }
  const storeRow = db
    .prepare('SELECT * FROM tiktok_real_stores WHERE id = ?')
    .get(storeId) as RealStoreRow | undefined;
  if (!storeRow) {
    return res.status(404).json({ error: 'Loja real selecionada não foi encontrada no banco.' });
  }
  if (!canManageRealStore(req, storeRow)) {
    return res.status(403).json({ error: 'Você só pode importar produtos para a sua própria loja.' });
  }

  const urlCheck = isAllowedTikTokUrl(tiktokUrl, true);
  if (!urlCheck.valid) {
    return res.status(400).json({ error: urlCheck.reason || 'Informe o link oficial do produto no TikTok Shop.' });
  }
  if (name.length < 3) {
    return res.status(400).json({ error: 'Informe o nome do produto importado (mínimo 3 caracteres).' });
  }
  if (!isSafeImageUrl(imageUrl)) {
    return res.status(400).json({ error: 'Imagem do produto inválida ou muito grande (máx. 1,5 MB).' });
  }

  const ids = extractIdsFromTikTokUrl(tiktokUrl);
  const tiktokProductId = String(b.tiktokProductId || ids.productId || '').trim().slice(0, 40);
  const canonicalUrl = String(b.canonicalUrl || ids.canonicalUrl || tiktokUrl).trim().slice(0, 2500);
  const priceBrl = Math.max(0, Math.min(500000, Number(b.priceBrl ?? 0)));
  const baseCommissionPct = Math.max(1, Math.min(60, Number(b.baseCommissionPct ?? storeRow.creator_net_commission_pct ?? 10)));
  const elevatedCommissionPct = Math.max(
    baseCommissionPct,
    Math.min(60, Number(b.elevatedCommissionPct ?? Math.min(60, baseCommissionPct + 5)))
  );
  const dailyLimit = Math.max(1, Math.min(20, Math.round(Number(b.dailyLimit ?? 3))));
  const targetValidVideos = Math.max(1, Math.min(500, Math.round(Number(b.targetValidVideos ?? 15))));
  const minScoreRequired = Math.max(0, Math.min(1000, Math.round(Number(b.minScoreRequired ?? 0))));
  const samplesAvailable = Math.max(0, Math.min(10000, Math.round(Number(b.samplesAvailable ?? 0))));
  const acceptsAiVideos = b.acceptsAiVideos === false ? 0 : 1;
  const acceptsLives = b.acceptsLives === false ? 0 : 1;
  const extractionStatus = ['extracted', 'partial', 'captcha_protected', 'manual'].includes(
    String(b.extractionStatus)
  )
    ? String(b.extractionStatus)
    : 'manual';

  const id = `real-prod-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;

  // Generate an initial creative angle (uses Gemini if configured, or deterministic fallback)
  let initialAngle = {
    id: `ang-${Date.now().toString(36)}`,
    angleTitle: `Demonstração Real — ${name.slice(0, 42)}`,
    hook3s: `"Testei ${name} direto da loja oficial ${storeRow.name} no TikTok Shop e olha o resultado."`,
    script916:
      `[0-3s] Gancho com close imediato no produto ${name}.\n[3-14s] ${
        description ? description.slice(0, 140) : 'Demonstração prática do principal diferencial no dia a dia.'
      }\n[14-20s] CTA apontando para o carrinho oficial do TikTok Shop (${
        priceBrl > 0 ? `R$ ${priceBrl.toFixed(2).replace('.', ',')}` : 'oferta oficial'
      }).`,
    aiVideoPrompt: `Vídeo vertical 9:16 comercial demonstrando ${name} (${category}), iluminação natural nítida de estúdio, demonstração prática autêntica, estilo TikTok Shop.`,
    isAiGenerated: false,
  };

  if (b.generateAiAngle) {
    try {
      const aiAngle = await generateCreativeAngle({
        productName: name,
        category,
        priceBrl: priceBrl || 79.9,
        targetAudience: description || `Compradores de ${category} no TikTok Shop Brasil`,
        existingAngles: [],
      });
      initialAngle = {
        id: `ang-${Date.now().toString(36)}`,
        angleTitle: aiAngle.angleTitle,
        hook3s: aiAngle.hook3s,
        script916: aiAngle.script916,
        aiVideoPrompt: aiAngle.aiVideoPrompt,
        isAiGenerated: true,
      };
    } catch {
      // Keep clean deterministic angle fallback
    }
  }

  db.prepare(
    `INSERT INTO tiktok_real_products (
      id, store_id, tiktok_product_id, tiktok_url, canonical_url, name, category, seller_name,
      price_brl, image_url, description, base_commission_pct, elevated_commission_pct,
      agency_commission_pct, daily_limit, target_valid_videos, min_score_required,
      samples_available, accepts_ai_videos, accepts_lives, extraction_status, angles_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    storeId,
    tiktokProductId,
    tiktokUrl,
    canonicalUrl,
    name,
    category,
    storeRow.name,
    priceBrl,
    imageUrl,
    description,
    baseCommissionPct,
    elevatedCommissionPct,
    storeRow.agency_fee_pct,
    dailyLimit,
    targetValidVideos,
    minScoreRequired,
    samplesAvailable,
    acceptsAiVideos,
    acceptsLives,
    extractionStatus,
    JSON.stringify([initialAngle])
  );

  const created = db
    .prepare('SELECT * FROM tiktok_real_products WHERE id = ?')
    .get(id) as RealProductRow;
  res.status(201).json({ ok: true, product: mapRealProductRow(created) });
});

apiRouter.delete('/tiktok-shop/products/:id', requireFirebaseUser, limitWrite, (req: FirebaseAuthRequest, res) => {
  const id = String(req.params.id || '').trim();
  const parent = db
    .prepare(
      'SELECT s.owner_uid FROM tiktok_real_products p JOIN tiktok_real_stores s ON s.id = p.store_id WHERE p.id = ?'
    )
    .get(id) as { owner_uid: string | null } | undefined;
  if (parent && !canManageRealStore(req, parent)) {
    return res.status(403).json({ error: 'Você não tem permissão para remover este produto.' });
  }
  const r = db.prepare('DELETE FROM tiktok_real_products WHERE id = ?').run(id);
  if (r.changes === 0) {
    return res.status(404).json({ error: 'Produto importado não encontrado.' });
  }
  res.json({ ok: true, id });
});
