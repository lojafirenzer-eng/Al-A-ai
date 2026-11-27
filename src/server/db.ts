import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { DASHBOARD_MEDIA, resolveDashboardMediaUrl } from '../lib/dashboardMedia.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'creator_rewards.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      role TEXT NOT NULL CHECK(role IN ('creator', 'seller', 'admin')),
      name TEXT NOT NULL,
      avatar_url TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS creator_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL DEFAULT '',
      public_alias TEXT NOT NULL DEFAULT '',
      display_preference TEXT NOT NULL DEFAULT 'name' CHECK(display_preference IN ('name', 'alias')),
      whatsapp TEXT NOT NULL DEFAULT '',
      cpf TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT 'Brasil',
      state TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      pix_key TEXT NOT NULL DEFAULT '',
      tiktok_handle TEXT NOT NULL DEFAULT '',
      tiktok_url TEXT NOT NULL DEFAULT '',
      followers_count INTEGER NOT NULL DEFAULT 0,
      sample_videos_json TEXT NOT NULL DEFAULT '[]',
      in_tiktok_shop INTEGER NOT NULL DEFAULT 0,
      has_affiliate_access INTEGER NOT NULL DEFAULT 0,
      eligibility_evidence TEXT NOT NULL DEFAULT '',
      ai_tools_json TEXT NOT NULL DEFAULT '[]',
      ai_experience_years TEXT NOT NULL DEFAULT '',
      portfolio_url TEXT NOT NULL DEFAULT '',
      niches_json TEXT NOT NULL DEFAULT '[]',
      ai_examples_json TEXT NOT NULL DEFAULT '[]',
      category TEXT NOT NULL DEFAULT 'produtor_ia' CHECK(category IN ('produtor_ia', 'creator_afiliado', 'creator_verificado')),
      status TEXT NOT NULL DEFAULT 'cadastro_incompleto' CHECK(status IN ('cadastro_incompleto', 'aguardando_analise', 'em_revisao', 'aprovado', 'reprovado', 'suspenso')),
      lgpd_consent INTEGER NOT NULL DEFAULT 0,
      warning_count INTEGER NOT NULL DEFAULT 0,
      rejection_reason TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS seller_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      store_name TEXT NOT NULL,
      cnpj_or_doc TEXT NOT NULL DEFAULT '',
      tiktok_shop_url TEXT NOT NULL DEFAULT '',
      contact_whatsapp TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      tiktok_shop_url TEXT NOT NULL DEFAULT '',
      affiliate_link TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      benefits_json TEXT NOT NULL DEFAULT '[]',
      differentials_json TEXT NOT NULL DEFAULT '[]',
      target_audience TEXT NOT NULL DEFAULT '',
      allowed_claims_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'ativo' CHECK(status IN ('ativo', 'pausado')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      requires_affiliate INTEGER NOT NULL DEFAULT 1,
      initial_commission_pct REAL NOT NULL DEFAULT 7.5,
      elevated_commission_pct REAL NOT NULL DEFAULT 15.0,
      elevated_after_videos INTEGER NOT NULL DEFAULT 15,
      elevated_duration_type TEXT NOT NULL DEFAULT 'campaign_duration' CHECK(elevated_duration_type IN ('campaign_duration', 'product_active', 'cycle_30_days')),
      max_paid_videos_total INTEGER NOT NULL DEFAULT 500,
      creator_cap_brl REAL NOT NULL DEFAULT 50.0,
      daily_limit_per_creator INTEGER NOT NULL DEFAULT 3,
      total_budget_brl REAL NOT NULL DEFAULT 5000.0,
      spent_budget_brl REAL NOT NULL DEFAULT 0.0,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      publication_rules TEXT NOT NULL DEFAULT '',
      ai_guidelines TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ativa' CHECK(status IN ('ativa', 'pausada', 'encerrada')),
      budget_alert_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS campaign_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      material_type TEXT NOT NULL CHECK(material_type IN ('prompt', 'roteiro', 'gancho', 'cena', 'narracao', 'legenda', 'cta', 'imagem_ref', 'video_demo', 'formato')),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      asset_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS creator_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      approved_videos_count INTEGER NOT NULL DEFAULT 0,
      total_reward_earned_brl REAL NOT NULL DEFAULT 0.0,
      current_commission_pct REAL NOT NULL DEFAULT 7.5,
      commission_upgraded_at TEXT,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(creator_id, campaign_id)
    );

    CREATE TABLE IF NOT EXISTS video_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      video_url TEXT NOT NULL,
      tiktok_account TEXT NOT NULL,
      published_at TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 20,
      file_fingerprint TEXT NOT NULL,
      caption_summary TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'em_analise' CHECK(status IN ('enviado', 'em_analise', 'aprovado', 'reprovado', 'aguardando_correcao', 'em_contestacao')),
      rejection_reason TEXT NOT NULL DEFAULT '',
      contest_reason TEXT NOT NULL DEFAULT '',
      ai_verdict TEXT NOT NULL DEFAULT 'revisao_humana' CHECK(ai_verdict IN ('aprovar', 'reprovar', 'revisao_humana')),
      ai_feedback TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS video_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id INTEGER NOT NULL REFERENCES video_submissions(id) ON DELETE CASCADE,
      reviewer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewer_type TEXT NOT NULL CHECK(reviewer_type IN ('ai', 'admin', 'antifraud')),
      decision TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS video_rewards (
      id TEXT PRIMARY KEY,
      submission_id INTEGER NOT NULL UNIQUE REFERENCES video_submissions(id) ON DELETE CASCADE,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      tier_index INTEGER NOT NULL,
      tier_label TEXT NOT NULL,
      amount_brl REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      order_ref TEXT NOT NULL UNIQUE,
      gmv_brl REAL NOT NULL,
      commission_pct_applied REAL NOT NULL,
      commission_brl REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmada' CHECK(status IN ('pendente', 'confirmada', 'estornada')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS commissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL UNIQUE REFERENCES sales(id) ON DELETE CASCADE,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      amount_brl REAL NOT NULL,
      pct_applied REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmada' CHECK(status IN ('pendente', 'confirmada', 'paga', 'estornada')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS referral_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      creator_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      code TEXT NOT NULL UNIQUE,
      locked INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referrer_creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      referred_creator_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      code_used TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pendente' CHECK(status IN ('pendente', 'elegivel', 'concluida', 'recusada', 'em_contestacao')),
      referrer_bonus_brl REAL NOT NULL DEFAULT 10.0,
      referred_bonus_brl REAL NOT NULL DEFAULT 15.0,
      rejection_reason TEXT NOT NULL DEFAULT '',
      contest_reason TEXT NOT NULL DEFAULT '',
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS missions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'individual' CHECK(scope IN ('individual', 'coletiva')),
      metric_type TEXT NOT NULL CHECK(metric_type IN ('videos_aprovados', 'produtos_distintos', 'dias_distintos', 'campanhas_concluidas', 'indicacoes_aprovadas')),
      target_value INTEGER NOT NULL,
      reward_brl REAL NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS creator_missions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mission_id INTEGER NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
      progress_value INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'disponivel' CHECK(status IN ('disponivel', 'em_andamento', 'concluida', 'expirada')),
      rewarded INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      UNIQUE(creator_id, mission_id)
    );

    CREATE TABLE IF NOT EXISTS creator_achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_key TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(creator_id, badge_key)
    );

    CREATE TABLE IF NOT EXISTS wallets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      creator_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      available_video_brl REAL NOT NULL DEFAULT 0.0,
      available_referral_brl REAL NOT NULL DEFAULT 0.0,
      available_commission_brl REAL NOT NULL DEFAULT 0.0,
      pending_brl REAL NOT NULL DEFAULT 0.0,
      paid_total_brl REAL NOT NULL DEFAULT 0.0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK(category IN ('video', 'indicacao', 'comissao', 'missao', 'ajuste', 'estorno', 'pagamento')),
      amount_brl REAL NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pendente', 'em_validacao', 'aprovado', 'disponivel_pagamento', 'processando', 'pago', 'bloqueado_analise', 'estornado')),
      origin_description TEXT NOT NULL,
      campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
      reference_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_code TEXT NOT NULL,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount_brl REAL NOT NULL,
      pix_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'processando' CHECK(status IN ('processando', 'pago', 'estornado')),
      scheduled_date TEXT NOT NULL,
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      submission_id INTEGER REFERENCES video_submissions(id) ON DELETE SET NULL,
      referral_id INTEGER REFERENCES referrals(id) ON DELETE SET NULL,
      reason_code TEXT NOT NULL,
      description TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'media' CHECK(severity IN ('baixa', 'media', 'alta')),
      status TEXT NOT NULL DEFAULT 'aberto' CHECK(status IN ('aberto', 'em_revisao', 'resolvido_advertencia', 'resolvido_suspensao', 'descartado')),
      resolution_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      category TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'aberto' CHECK(status IN ('aberto', 'em_atendimento', 'resolvido')),
      admin_reply TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tiktok_real_stores (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tiktok_shop_url TEXT NOT NULL,
      tiktok_handle TEXT NOT NULL DEFAULT '',
      cnpj TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Beleza & Skincare',
      contact_name TEXT NOT NULL DEFAULT '',
      contact_email TEXT NOT NULL DEFAULT '',
      contact_whatsapp TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      avg_commission_pct REAL NOT NULL DEFAULT 15,
      agency_fee_pct REAL NOT NULL DEFAULT 3,
      creator_net_commission_pct REAL NOT NULL DEFAULT 12,
      sample_stock_total INTEGER NOT NULL DEFAULT 0,
      accepts_ai_videos INTEGER NOT NULL DEFAULT 1,
      accepts_lives INTEGER NOT NULL DEFAULT 1,
      min_score_required INTEGER NOT NULL DEFAULT 0,
      banner_image_url TEXT NOT NULL DEFAULT '${DASHBOARD_MEDIA.storeBeauty}',
      plan_id TEXT NOT NULL DEFAULT 'starter',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tiktok_real_products (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL REFERENCES tiktok_real_stores(id) ON DELETE CASCADE,
      tiktok_product_id TEXT NOT NULL DEFAULT '',
      tiktok_url TEXT NOT NULL,
      canonical_url TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Beleza & Skincare',
      seller_name TEXT NOT NULL,
      price_brl REAL NOT NULL DEFAULT 0,
      image_url TEXT NOT NULL DEFAULT '${DASHBOARD_MEDIA.productSerum}',
      description TEXT NOT NULL DEFAULT '',
      base_commission_pct REAL NOT NULL DEFAULT 10,
      elevated_commission_pct REAL NOT NULL DEFAULT 15,
      agency_commission_pct REAL NOT NULL DEFAULT 3,
      daily_limit INTEGER NOT NULL DEFAULT 3,
      target_valid_videos INTEGER NOT NULL DEFAULT 15,
      min_score_required INTEGER NOT NULL DEFAULT 0,
      samples_available INTEGER NOT NULL DEFAULT 0,
      accepts_ai_videos INTEGER NOT NULL DEFAULT 1,
      accepts_lives INTEGER NOT NULL DEFAULT 1,
      extraction_status TEXT NOT NULL DEFAULT 'manual',
      angles_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData();
  migrateAdditiveColumns();
  migrateLegacyDashboardImages();
}

/**
 * Additive, idempotent column migrations (never drops or rewrites data).
 * owner_uid = Supabase Auth uid of the seller who registered the store.
 * Legacy rows keep NULL and can only be managed by the administration.
 */
function migrateAdditiveColumns() {
  const hasColumn = (table: string, column: string) =>
    (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).some(
      (c) => c.name === column
    );
  if (!hasColumn('tiktok_real_stores', 'owner_uid')) {
    db.exec('ALTER TABLE tiktok_real_stores ADD COLUMN owner_uid TEXT');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_tiktok_real_stores_owner ON tiktok_real_stores(owner_uid)');
}

function migrateLegacyDashboardImages() {
  const migrateTableColumn = (
    table: string,
    idCol: string,
    urlCol: string,
    fallback: string
  ) => {
    const rows = db
      .prepare(`SELECT ${idCol} as id, ${urlCol} as url FROM ${table} WHERE ${urlCol} LIKE '/src/assets/images/%'`)
      .all() as Array<{ id: string | number; url: string }>;
    if (rows.length === 0) return;
    const upd = db.prepare(`UPDATE ${table} SET ${urlCol} = ? WHERE ${idCol} = ?`);
    for (const row of rows) {
      const nextUrl = resolveDashboardMediaUrl(row.url, fallback);
      if (nextUrl !== row.url) {
        upd.run(nextUrl, row.id);
      }
    }
  };

  migrateTableColumn('users', 'id', 'avatar_url', DASHBOARD_MEDIA.creatorUgc);
  migrateTableColumn('products', 'id', 'image_url', DASHBOARD_MEDIA.productSerum);
  migrateTableColumn('tiktok_real_stores', 'id', 'banner_image_url', DASHBOARD_MEDIA.storeBeauty);
  migrateTableColumn('tiktok_real_products', 'id', 'image_url', DASHBOARD_MEDIA.productSerum);
}

function seedInitialData() {
  const settingsCount = db.prepare('SELECT COUNT(*) as c FROM platform_settings').get() as { c: number };
  if (settingsCount.c === 0) {
    const insertSetting = db.prepare('INSERT INTO platform_settings (key, value) VALUES (?, ?)');
    const defaults: Array<[string, string]> = [
      ['referrer_bonus_brl', '10.00'],
      ['referred_bonus_brl', '15.00'],
      ['tier_counting_mode', 'per_product'],
      ['cap_handling_mode', 'proportional_remainder'],
      ['default_elevated_commission_duration', 'campaign_duration'],
      ['weekly_min_payout_brl', '50.00'],
      ['product_reward_cap_brl', '50.00'],
      ['daily_video_limit_per_product', '3'],
    ];
    for (const [k, v] of defaults) {
      insertSetting.run(k, v);
    }
  }

  const usersCount = db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number };
  if (usersCount.c > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (email, password_hash, role, name, avatar_url, is_demo) VALUES (?, ?, ?, ?, ?, ?)'
  );

  // Demo Creator (Jackson Silva)
  const creatorRes = insertUser.run(
    'creator@demo.local',
    null,
    'creator',
    'Jackson Silva',
    DASHBOARD_MEDIA.creatorUgc,
    1
  );
  const creatorId = Number(creatorRes.lastInsertRowid);

  // Demo Seller (Aura Commerce Brasil)
  const sellerRes = insertUser.run(
    'seller@demo.local',
    null,
    'seller',
    'Aura Commerce Brasil',
    '',
    1
  );
  const sellerId = Number(sellerRes.lastInsertRowid);

  // Additional verified creators for authentic ranking & referrals
  const c2Id = Number(
    insertUser.run('camila.ai@demo.local', null, 'creator', 'Camila Nogueira', '', 1).lastInsertRowid
  );
  const c3Id = Number(
    insertUser.run('rafael.studio@demo.local', null, 'creator', 'Rafael Mendes', '', 1).lastInsertRowid
  );
  const c4Id = Number(
    insertUser.run('lucas.reels@demo.local', null, 'creator', 'Lucas Ferreira', '', 1).lastInsertRowid
  );

  const insertCreatorProfile = db.prepare(`
    INSERT INTO creator_profiles (
      user_id, full_name, public_alias, display_preference, whatsapp, cpf, country, state, city, pix_key,
      tiktok_handle, tiktok_url, followers_count, sample_videos_json, in_tiktok_shop, has_affiliate_access,
      eligibility_evidence, ai_tools_json, ai_experience_years, portfolio_url, niches_json, ai_examples_json,
      category, status, lgpd_consent
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertCreatorProfile.run(
    creatorId,
    'Jackson Silva',
    'JacksonAI',
    'name',
    '+55 11 98412-3390',
    '394.812.450-19',
    'Brasil',
    'SP',
    'São Paulo',
    'jackson.silva@pix.demo',
    '@jackson.ia',
    'https://www.tiktok.com/@jackson.ia',
    42800,
    JSON.stringify([
      'https://www.tiktok.com/@jackson.ia/video/741001122',
      'https://www.tiktok.com/@jackson.ia/video/741009944',
      'https://www.tiktok.com/@jackson.ia/video/741015500',
    ]),
    1,
    1,
    'Conta afiliada verificada via TikTok Shop Creator Center',
    JSON.stringify(['Veo / Gemini', 'Kling AI', 'ElevenLabs', 'CapCut Pro']),
    '2 anos em vídeos comerciais',
    'https://portfolio.jacksonia.demo',
    JSON.stringify(['Beleza & Skincare', 'Tech & Áudio', 'Casa Inteligente']),
    JSON.stringify(['https://www.tiktok.com/@jackson.ia/video/741001122']),
    'creator_verificado',
    'aprovado',
    1
  );

  insertCreatorProfile.run(
    c2Id,
    'Camila Nogueira',
    'CamilaStudio',
    'name',
    '+55 21 99123-4411',
    '281.440.910-82',
    'Brasil',
    'RJ',
    'Rio de Janeiro',
    'camila@pix.demo',
    '@camilastudio.ai',
    'https://www.tiktok.com/@camilastudio.ai',
    68500,
    JSON.stringify(['https://www.tiktok.com/@camilastudio.ai/video/1']),
    1,
    1,
    'Afiliada oficial TikTok Shop',
    JSON.stringify(['Runway Gen-3', 'CapCut Pro']),
    '3 anos',
    '',
    JSON.stringify(['Skincare', 'Casa']),
    '[]',
    'creator_verificado',
    'aprovado',
    1
  );

  insertCreatorProfile.run(
    c3Id,
    'Rafael Mendes',
    'RafaIA',
    'alias',
    '+55 31 98211-1109',
    '512.889.201-44',
    'Brasil',
    'MG',
    'Belo Horizonte',
    'rafa@pix.demo',
    '@rafaia.shop',
    'https://www.tiktok.com/@rafaia.shop',
    19400,
    JSON.stringify(['https://www.tiktok.com/@rafaia.shop/video/1']),
    1,
    1,
    'Acesso afiliado ativo',
    JSON.stringify(['Kling AI', 'HeyGen']),
    '1 ano',
    '',
    JSON.stringify(['Tech', 'Fitness']),
    '[]',
    'creator_afiliado',
    'aprovado',
    1
  );

  insertCreatorProfile.run(
    c4Id,
    'Lucas Ferreira',
    'LucasReels',
    'name',
    '+55 41 97721-9032',
    '622.110.334-10',
    'Brasil',
    'PR',
    'Curitiba',
    'lucas@pix.demo',
    '@lucasreels.br',
    'https://www.tiktok.com/@lucasreels.br',
    8200,
    JSON.stringify(['https://www.tiktok.com/@lucasreels.br/video/1']),
    0,
    0,
    'Produtor IA focado em roteiros e UGC sintético',
    JSON.stringify(['Sora / Veo', 'ElevenLabs']),
    '6 meses',
    '',
    JSON.stringify(['Cozinha', 'Utilidades']),
    '[]',
    'produtor_ia',
    'aguardando_analise',
    1
  );

  db.prepare(
    'INSERT INTO seller_profiles (user_id, store_name, cnpj_or_doc, tiktok_shop_url, contact_whatsapp) VALUES (?, ?, ?, ?, ?)'
  ).run(
    sellerId,
    'Aura Commerce Brasil',
    '34.812.901/0001-45',
    'https://shop.tiktok.com/@auracommercebr',
    '+55 11 97123-8800'
  );

  const insertProduct = db.prepare(`
    INSERT INTO products (
      seller_id, name, category, image_url, tiktok_shop_url, affiliate_link, description,
      benefits_json, differentials_json, target_audience, allowed_claims_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ativo')
  `);

  const p1Id = Number(
    insertProduct.run(
      sellerId,
      'Sérum Facial Aura Vitamina C 15% + Ácido Hialurônico',
      'Beleza & Skincare',
      DASHBOARD_MEDIA.productSerum,
      'https://shop.tiktok.com/product/aura-vitamina-c-30ml',
      'https://shop.tiktok.com/affiliate/aura-vitamina-c',
      'Sérum antioxidante concentrado com 15% de Ácido L-Ascórbico estabilizado e Ácido Hialurônico de baixo peso molecular para luminosidade diária.',
      JSON.stringify([
        'Uniformiza o tom da pele em rotinas diárias',
        'Textura leve de rápida absorção sem oleosidade',
        'Hidratação prolongada com ácido hialurônico',
      ]),
      JSON.stringify([
        'Frasco fosco com proteção UV',
        'Fórmula vegana dermatologicamente testada',
        'Envio imediato pelo estoque oficial TikTok Shop SP',
      ]),
      'Mulheres e homens de 20 a 42 anos interessados em skincare acessível e rotina matinal rápida.',
      JSON.stringify([
        'Auxilia na luminosidade e viço da pele',
        'Contém 15% de vitamina C estabilizada',
        'Não promete cura dermatológica médica',
      ])
    ).lastInsertRowid
  );

  const p2Id = Number(
    insertProduct.run(
      sellerId,
      'Fone Bluetooth Aura ANC Pro — Cancelamento Ativo',
      'Eletrônicos & Áudio',
      DASHBOARD_MEDIA.productBbCream,
      'https://shop.tiktok.com/product/aura-anc-pro',
      'https://shop.tiktok.com/affiliate/aura-anc-pro',
      'Fones intra-auriculares com cancelamento ativo de ruído híbrido (-38dB), modo transparência e até 36h de bateria total com estojo USB-C.',
      JSON.stringify([
        'Isolamento acústico real para metrô, academia e home office',
        'Microfone duplo com redução de ruído em chamadas',
        'Conexão Bluetooth 5.3 instantânea',
      ]),
      JSON.stringify([
        'Acabamento grafite fosco premium',
        'Resistência IPX5 contra suor e respingos',
        'Latência ultrabaixa para jogos e vídeos',
      ]),
      'Estudantes, profissionais em home office, corredores e público tech de 18 a 38 anos.',
      JSON.stringify([
        'Cancelamento de ruído ativo de até 38dB',
        'Autonomia combinada de até 36 horas',
        'Compatível com Android e iOS',
      ])
    ).lastInsertRowid
  );

  const p3Id = Number(
    insertProduct.run(
      sellerId,
      'Garrafa Térmica Aura Hydro 750ml Aço Inox',
      'Fitness & Hidratação',
      DASHBOARD_MEDIA.productBodySplash,
      'https://shop.tiktok.com/product/aura-hydro-750',
      'https://shop.tiktok.com/affiliate/aura-hydro-750',
      'Garrafa térmica em aço inoxidável 304 com parede dupla a vácuo, conservando líquidos gelados por até 24h e quentes por 12h.',
      JSON.stringify([
        'Mantém água gelada durante todo o treino e expediente',
        'Tampa hermética antivazamento com alça ergonômica',
        'Livre de BPA e não retém odor',
      ]),
      JSON.stringify([
        'Pintura eletrostática azul marinho antirrisco',
        'Base compatível com porta-copos automotivo',
      ]),
      'Praticantes de academia, ciclistas, estudantes e trabalhadores em escritório.',
      JSON.stringify([
        'Até 24h gelado e 12h quente',
        'Aço inox 304 grau alimentício',
      ])
    ).lastInsertRowid
  );

  const p4Id = Number(
    insertProduct.run(
      sellerId,
      'Mini Liquidificador Portátil Revive USB-C 450ml',
      'Casa & Cozinha',
      DASHBOARD_MEDIA.productSkincare,
      'https://shop.tiktok.com/product/revive-blender-450',
      '',
      'Liquidificador portátil recarregável via USB-C com 6 lâminas em aço inox e copo de vidro borossilicato resistente.',
      JSON.stringify([
        'Prepara shakes, vitaminas e sucos em 30 segundos',
        'Carregamento USB-C universal (até 15 usos por carga)',
        'Fácil higienização com modo autolimpeza',
      ]),
      JSON.stringify([
        'Copo em vidro borossilicato que não pega cheiro',
        'Trava de segurança magnética',
      ]),
      'Público fitness, mães práticas e jovens que moram sozinhos.',
      JSON.stringify([
        '6 lâminas em inox que trituram gelo pequeno e frutas congeladas',
        'Capacidade de 450ml',
      ])
    ).lastInsertRowid
  );

  const insertCampaign = db.prepare(`
    INSERT INTO campaigns (
      product_id, seller_id, title, requires_affiliate, initial_commission_pct, elevated_commission_pct,
      elevated_after_videos, elevated_duration_type, max_paid_videos_total, creator_cap_brl,
      daily_limit_per_creator, total_budget_brl, spent_budget_brl, start_date, end_date,
      publication_rules, ai_guidelines, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ativa')
  `);

  const cpg1Id = Number(
    insertCampaign.run(
      p1Id,
      sellerId,
      'Campanha Verão Luminoso — Sérum Aura Vitamina C',
      1,
      7.5,
      15.0,
      15,
      'campaign_duration',
      600,
      50.0,
      3,
      4000.0,
      820.0,
      '2026-11-01',
      '2026-12-31',
      'Mínimo de 15 segundos; exibir o frasco ou textura do produto; vincular o carrinho oficial do TikTok Shop; proibido prometer tratamento médico.',
      'Vídeos gerados por IA devem declarar uso de conteúdo sintético conforme diretrizes da plataforma e manter fidelidade visual ao rótulo original.'
    ).lastInsertRowid
  );

  const cpg2Id = Number(
    insertCampaign.run(
      p2Id,
      sellerId,
      'Lançamento Tech — Fone Aura ANC Pro',
      1,
      7.5,
      15.0,
      15,
      'cycle_30_days',
      450,
      50.0,
      3,
      3000.0,
      460.0,
      '2026-11-05',
      '2026-12-20',
      'Mínimo 15s; demonstrar cenário de uso (rua, treino ou escritório); proibido comparar diretamente marcas registradas de terceiros.',
      'Áudio claro com legenda sincronizada em português. Permitido uso de avatar IA desde que natural e sem claims falsos.'
    ).lastInsertRowid
  );

  const cpg3Id = Number(
    insertCampaign.run(
      p3Id,
      sellerId,
      'Hidratação Diária — Garrafa Aura Hydro',
      1,
      8.0,
      15.0,
      15,
      'product_active',
      350,
      50.0,
      3,
      2500.0,
      2100.0,
      '2026-10-15',
      '2026-12-15',
      'Mínimo 15s; destacar capacidade de 750ml e conservação térmica.',
      'Cenas dinâmicas com transição rápida nos primeiros 3 segundos.'
    ).lastInsertRowid
  );

  const cpg4Id = Number(
    insertCampaign.run(
      p4Id,
      sellerId,
      'Produção IA Aberta — Mini Liquidificador Revive',
      0,
      7.5,
      15.0,
      15,
      'campaign_duration',
      300,
      50.0,
      3,
      2000.0,
      180.0,
      '2026-11-10',
      '2026-12-30',
      'Campanha aberta para Produtores IA e Afiliados. Mínimo 15s com roteiro demonstrativo.',
      'Ideal para cenas geradas por IA mostrando preparo de smoothie verde matinal.'
    ).lastInsertRowid
  );

  // Materials for Kit de Criação com IA
  const insertMaterial = db.prepare(`
    INSERT INTO campaign_materials (campaign_id, product_id, material_type, title, content, asset_url)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const materialsP1: Array<[string, string, string, string]> = [
    [
      'prompt',
      'Prompt Veo/Kling — Close-up Textura Dourada',
      'Cinematic 9:16 vertical product shot, frosted glass vitamin C serum bottle resting on sunlit travertine stone, morning golden hour window light, gentle water droplets on stone, clean editorial skincare aesthetic, 4k sharp focus.',
      '',
    ],
    [
      'gancho',
      'Gancho 3s — Erro Comum na Rotina Matinal',
      '"Você ainda aplica hidratante antes da Vitamina C? É por isso que sua pele não absorve metade do ativo..."',
      '',
    ],
    [
      'roteiro',
      'Roteiro Completo 25s — Prova Social + Benefícios',
      '[0-3s Gancho] Mostra rosto cansado na luz da manhã.\n[3-12s Demonstração] Aplica 3 gotas do Sérum Aura 15% + Ácido Hialurônico, destacando toque seco.\n[12-20s Diferencial] Explica frasco fosco com proteção UV e fórmula sem oleosidade.\n[20-25s CTA] "O estoque oficial com envio imediato está no link laranja aqui embaixo."',
      '',
    ],
    [
      'cena',
      'Sequência de Cenas Sugerida',
      'Cena 1: Close no conta-gotas caindo na palma da mão (2s). Cena 2: Espalhando no rosto com luz natural lateral (5s). Cena 3: Frasco ao lado do espelho com texto na tela (8s).',
      '',
    ],
    [
      'narracao',
      'Texto para Narração IA (Voz Natural PT-BR)',
      'Sabe aquele viço de pele descansada sem gastar uma fortuna? Esse sérum combina 15% de vitamina C estabilizada com ácido hialurônico. Absorve em segundos e não deixa a pele pegajosa.',
      '',
    ],
    [
      'legenda',
      'Legenda Pronta para Publicação',
      'Minha descoberta de skincare com toque seco real. Vitamina C 15% + Ácido Hialurônico no frasco com proteção UV. Garanta o seu no carrinho oficial antes que acabe o lote.',
      '',
    ],
    [
      'cta',
      'Chamada para Ação (CTA)',
      'Toque no carrinho laranja agora para conferir o desconto da campanha oficial.',
      '',
    ],
    [
      'formato',
      'Formato & Estilo Recomendado',
      'Vertical 9:16 · 1080x1920 · 20 a 32 segundos · Legenda dinâmica centralizada (evitar cobrir área inferior do carrinho).',
      '',
    ],
  ];
  for (const [type, title, content, asset] of materialsP1) {
    insertMaterial.run(cpg1Id, p1Id, type, title, content, asset);
  }

  // Materials for P2, P3, P4
  insertMaterial.run(
    cpg2Id,
    p2Id,
    'prompt',
    'Prompt Cena Urbana — Teste de Ruído no Metrô',
    'Vertical 9:16 lifestyle video of a young commuter wearing sleek matte graphite wireless earbuds in a busy sunlit subway station, shallow depth of field, calm focused expression, modern commercial color grading.',
    ''
  );
  insertMaterial.run(
    cpg2Id,
    p2Id,
    'gancho',
    'Gancho 3s — Antes e Depois do ANC -38dB',
    '"Escuta o barulho do trânsito agora... [clique] ...e agora com o cancelamento ativo de 38 decibéis do Aura ANC Pro."',
    ''
  );
  insertMaterial.run(
    cpg2Id,
    p2Id,
    'roteiro',
    'Roteiro 22s — Home Office & Academia',
    '[0-4s] Simulação de ruído urbano vs silêncio.\n[4-14s] Mostra estojo grafite, Bluetooth 5.3 e 36h de bateria.\n[14-22s] CTA apontando para o carrinho oficial.',
    ''
  );
  insertMaterial.run(
    cpg3Id,
    p3Id,
    'roteiro',
    'Roteiro 18s — Teste de Gelo após 18 Horas',
    '[0-4s Gancho] "Será que o gelo sobreviveu desde ontem?"\n[4-12s] Abre a Aura Hydro 750ml e mostra gelo intacto.\n[12-18s CTA] Link oficial no carrinho.',
    ''
  );
  insertMaterial.run(
    cpg4Id,
    p4Id,
    'prompt',
    'Prompt Smoothie Matinal em Cozinha Clara',
    'Vertical 9:16 bright morning kitchen marble countertop, sage matte portable cordless glass blender spinning fresh green smoothie with spinach and berries, crisp daylight, commercial food photography style.',
    ''
  );

  // Seed Jackson's campaign progress: 25 approved videos on Product 1 -> R$ 36,00! (Matches prompt example!)
  db.prepare(`
    INSERT INTO creator_campaigns (creator_id, campaign_id, product_id, approved_videos_count, total_reward_earned_brl, current_commission_pct, commission_upgraded_at)
    VALUES (?, ?, ?, 25, 36.0, 15.0, datetime('now', '-3 days'))
  `).run(creatorId, cpg1Id, p1Id);

  db.prepare(`
    INSERT INTO creator_campaigns (creator_id, campaign_id, product_id, approved_videos_count, total_reward_earned_brl, current_commission_pct)
    VALUES (?, ?, ?, 8, 8.0, 7.5)
  `).run(creatorId, cpg2Id, p2Id);

  // Seed video submissions & rewards for Jackson (including recent ones + 1 pending + 1 rejected for realistic workflow)
  const insertSub = db.prepare(`
    INSERT INTO video_submissions (
      creator_id, campaign_id, product_id, video_url, tiktok_account, published_at, duration_seconds,
      file_fingerprint, caption_summary, status, rejection_reason, ai_verdict, ai_feedback, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertReward = db.prepare(`
    INSERT INTO video_rewards (id, submission_id, creator_id, campaign_id, product_id, tier_index, tier_label, amount_brl, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Create 25 approved submissions for P1 across past days (matching R$ 36.00 total)
  for (let i = 1; i <= 25; i++) {
    const dayOffset = Math.floor((25 - i) / 3) + 1;
    const dateStr = new Date(Date.now() - dayOffset * 86400000).toISOString().slice(0, 10);
    const subRes = insertSub.run(
      creatorId,
      cpg1Id,
      p1Id,
      `https://www.tiktok.com/@jackson.ia/video/74100${100 + i}`,
      '@jackson.ia',
      dateStr,
      22 + (i % 9),
      `fp_p1_${creatorId}_${i}`,
      `Review e demonstração #${i} do Sérum Aura Vitamina C 15% com ganchos de rotina matinal.`,
      'aprovado',
      '',
      'aprovar',
      'Produto identificado corretamente, duração > 15s, CTA claro e sem duplicidade.',
      `${dateStr} 14:20:00`
    );
    const subId = Number(subRes.lastInsertRowid);
    const amount = i <= 9 ? 1.0 : i <= 19 ? 1.5 : 2.0;
    const tierLabel = i <= 9 ? 'Faixa 1 (1º–9º)' : i <= 19 ? 'Faixa 2 (10º–19º)' : 'Faixa 3 (20º+)';
    insertReward.run(`REW-P1-${i}`, subId, creatorId, cpg1Id, p1Id, i, tierLabel, amount, `${dateStr} 14:25:00`);
  }

  // 8 approved on P2
  for (let i = 1; i <= 8; i++) {
    const dayOffset = Math.floor((8 - i) / 3) + 1;
    const dateStr = new Date(Date.now() - dayOffset * 86400000).toISOString().slice(0, 10);
    const subRes = insertSub.run(
      creatorId,
      cpg2Id,
      p2Id,
      `https://www.tiktok.com/@jackson.ia/video/74200${200 + i}`,
      '@jackson.ia',
      dateStr,
      20 + i,
      `fp_p2_${creatorId}_${i}`,
      `Teste de cancelamento de ruído do Fone Aura ANC Pro #${i}.`,
      'aprovado',
      '',
      'aprovar',
      'Demonstração clara de uso em ambiente urbano, áudio limpo e legenda sincronizada.',
      `${dateStr} 16:00:00`
    );
    insertReward.run(`REW-P2-${i}`, Number(subRes.lastInsertRowid), creatorId, cpg2Id, p2Id, i, 'Faixa 1 (1º–9º)', 1.0, `${dateStr} 16:05:00`);
  }

  // 1 pending review submission for admin queue demo
  const pendingSubRes = insertSub.run(
    creatorId,
    cpg1Id,
    p1Id,
    'https://www.tiktok.com/@jackson.ia/video/749991100',
    '@jackson.ia',
    new Date().toISOString().slice(0, 10),
    26,
    `fp_p1_${creatorId}_pending`,
    'Comparativo de absorção rápida do Sérum Aura antes do protetor solar.',
    'em_analise',
    '',
    'aprovar',
    'Pré-validação de IA: estrutura comercial aderente ao Kit de Criação, duração 26s, sem sinais de duplicidade.',
    new Date().toISOString()
  );

  // 1 rejected submission for contestation demo
  insertSub.run(
    creatorId,
    cpg2Id,
    p2Id,
    'https://www.tiktok.com/@jackson.ia/video/741118899',
    '@jackson.ia',
    new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10),
    12,
    `fp_p2_${creatorId}_rej1`,
    'Clipe curto mostrando apenas foto do fone com música.',
    'reprovado',
    'Duração inferior ao mínimo obrigatório de 15 segundos e ausência de demonstração ou narração explicativa.',
    'reprovar',
    'Vídeo com 12s (mínimo 15s) composto por imagem estática sem contexto comercial.',
    new Date(Date.now() - 2 * 86400000).toISOString()
  );

  // Seed sales & commissions for Jackson
  const insertSale = db.prepare(`
    INSERT INTO sales (creator_id, campaign_id, product_id, order_ref, gmv_brl, commission_pct_applied, commission_brl, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertComm = db.prepare(`
    INSERT INTO commissions (sale_id, creator_id, campaign_id, amount_brl, pct_applied, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const s1 = Number(insertSale.run(creatorId, cpg1Id, p1Id, 'TTK-ORD-99401', 1290.0, 15.0, 193.5, 'confirmada', new Date(Date.now() - 3 * 86400000).toISOString()).lastInsertRowid);
  insertComm.run(s1, creatorId, cpg1Id, 193.5, 15.0, 'confirmada', new Date(Date.now() - 3 * 86400000).toISOString());

  const s2 = Number(insertSale.run(creatorId, cpg2Id, p2Id, 'TTK-ORD-99485', 740.0, 7.5, 55.5, 'confirmada', new Date(Date.now() - 1 * 86400000).toISOString()).lastInsertRowid);
  insertComm.run(s2, creatorId, cpg2Id, 55.5, 7.5, 'confirmada', new Date(Date.now() - 1 * 86400000).toISOString());

  const s3 = Number(insertSale.run(creatorId, cpg1Id, p1Id, 'TTK-ORD-99512', 320.0, 15.0, 48.0, 'pendente', new Date().toISOString()).lastInsertRowid);
  insertComm.run(s3, creatorId, cpg1Id, 48.0, 15.0, 'pendente', new Date().toISOString());

  // Other creators sales for Ranking
  const sC2 = Number(insertSale.run(c2Id, cpg1Id, p1Id, 'TTK-ORD-99201', 3480.0, 15.0, 522.0, 'confirmada', new Date(Date.now() - 4 * 86400000).toISOString()).lastInsertRowid);
  insertComm.run(sC2, c2Id, cpg1Id, 522.0, 15.0, 'confirmada', new Date(Date.now() - 4 * 86400000).toISOString());
  const sC3 = Number(insertSale.run(c3Id, cpg2Id, p2Id, 'TTK-ORD-99310', 1120.0, 7.5, 84.0, 'confirmada', new Date(Date.now() - 2 * 86400000).toISOString()).lastInsertRowid);
  insertComm.run(sC3, c3Id, cpg2Id, 84.0, 7.5, 'confirmada', new Date(Date.now() - 2 * 86400000).toISOString());

  // Seed referral codes & referrals
  db.prepare('INSERT INTO referral_codes (creator_id, code, locked) VALUES (?, ?, 1)').run(creatorId, 'JACKSON25');
  db.prepare('INSERT INTO referral_codes (creator_id, code, locked) VALUES (?, ?, 1)').run(c2Id, 'CAMILA26');
  db.prepare('INSERT INTO referral_codes (creator_id, code, locked) VALUES (?, ?, 1)').run(c3Id, 'RAFAEL26');
  db.prepare('INSERT INTO referral_codes (creator_id, code, locked) VALUES (?, ?, 1)').run(c4Id, 'LUCAS26');

  db.prepare(`
    INSERT INTO referrals (referrer_creator_id, referred_creator_id, code_used, status, referrer_bonus_brl, referred_bonus_brl, completed_at)
    VALUES (?, ?, 'JACKSON25', 'concluida', 10.0, 15.0, datetime('now', '-5 days'))
  `).run(creatorId, c2Id);

  db.prepare(`
    INSERT INTO referrals (referrer_creator_id, referred_creator_id, code_used, status, referrer_bonus_brl, referred_bonus_brl, completed_at)
    VALUES (?, ?, 'JACKSON25', 'concluida', 10.0, 15.0, datetime('now', '-2 days'))
  `).run(creatorId, c3Id);

  db.prepare(`
    INSERT INTO referrals (referrer_creator_id, referred_creator_id, code_used, status, referrer_bonus_brl, referred_bonus_brl)
    VALUES (?, ?, 'JACKSON25', 'pendente', 10.0, 15.0)
  `).run(creatorId, c4Id);

  // Seed wallets & transactions
  db.prepare(`
    INSERT INTO wallets (creator_id, available_video_brl, available_referral_brl, available_commission_brl, pending_brl, paid_total_brl)
    VALUES (?, 44.0, 20.0, 249.0, 58.0, 140.0)
  `).run(creatorId);

  db.prepare(`
    INSERT INTO wallets (creator_id, available_video_brl, available_referral_brl, available_commission_brl, pending_brl, paid_total_brl)
    VALUES (?, 68.0, 15.0, 522.0, 0.0, 310.0)
  `).run(c2Id);

  db.prepare(`
    INSERT INTO wallets (creator_id, available_video_brl, available_referral_brl, available_commission_brl, pending_brl, paid_total_brl)
    VALUES (?, 24.0, 15.0, 84.0, 0.0, 50.0)
  `).run(c3Id);

  db.prepare(`
    INSERT INTO wallets (creator_id, available_video_brl, available_referral_brl, available_commission_brl, pending_brl, paid_total_brl)
    VALUES (?, 0.0, 0.0, 0.0, 15.0, 0.0)
  `).run(c4Id);

  const insertTx = db.prepare(`
    INSERT INTO wallet_transactions (id, creator_id, category, amount_brl, status, origin_description, campaign_id, reference_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertTx.run('TX-1001', creatorId, 'video', 36.0, 'disponivel_pagamento', '25 vídeos aprovados — Sérum Aura Vitamina C (Faixas 1, 2 e 3)', cpg1Id, 'REW-BATCH-P1', new Date(Date.now() - 4 * 86400000).toISOString());
  insertTx.run('TX-1002', creatorId, 'video', 8.0, 'disponivel_pagamento', '8 vídeos aprovados — Fone Aura ANC Pro (Faixa 1)', cpg2Id, 'REW-BATCH-P2', new Date(Date.now() - 3 * 86400000).toISOString());
  insertTx.run('TX-1003', creatorId, 'indicacao', 10.0, 'disponivel_pagamento', 'Bônus de indicação concluída: Camila Nogueira', null, 'REF-C2', new Date(Date.now() - 5 * 86400000).toISOString());
  insertTx.run('TX-1004', creatorId, 'indicacao', 10.0, 'disponivel_pagamento', 'Bônus de indicação concluída: Rafael Mendes', null, 'REF-C3', new Date(Date.now() - 2 * 86400000).toISOString());
  insertTx.run('TX-1005', creatorId, 'comissao', 193.5, 'disponivel_pagamento', 'Comissão 15% sobre R$ 1.290,00 — Sérum Aura Vitamina C', cpg1Id, 'TTK-ORD-99401', new Date(Date.now() - 3 * 86400000).toISOString());
  insertTx.run('TX-1006', creatorId, 'comissao', 55.5, 'disponivel_pagamento', 'Comissão 7,5% sobre R$ 740,00 — Fone Aura ANC Pro', cpg2Id, 'TTK-ORD-99485', new Date(Date.now() - 1 * 86400000).toISOString());
  insertTx.run('TX-1007', creatorId, 'comissao', 48.0, 'pendente', 'Comissão 15% em validação — Pedido TTK-ORD-99512', cpg1Id, 'TTK-ORD-99512', new Date().toISOString());
  insertTx.run('TX-1008', creatorId, 'indicacao', 10.0, 'pendente', 'Indicação pendente de 1º vídeo aprovado: Lucas Ferreira', null, 'REF-C4', new Date().toISOString());
  insertTx.run('TX-1009', creatorId, 'pagamento', -140.0, 'pago', 'Lote semanal #2026-W46 via PIX (jackson.silva@pix.demo)', null, 'PAY-2026-W46', new Date(Date.now() - 7 * 86400000).toISOString());

  db.prepare(`
    INSERT INTO payouts (batch_code, creator_id, amount_brl, pix_key, status, scheduled_date, paid_at)
    VALUES ('LOTE-2026-W46', ?, 140.0, 'jackson.silva@pix.demo', 'pago', date('now', '-7 days'), datetime('now', '-7 days'))
  `).run(creatorId);

  // Seed missions & achievements
  const insertMission = db.prepare(`
    INSERT INTO missions (title, description, scope, metric_type, target_value, reward_brl, start_date, end_date, active)
    VALUES (?, ?, ?, ?, ?, ?, '2026-11-01', '2026-12-31', 1)
  `);
  const m1 = Number(insertMission.run('Primeiro Vídeo Aprovado', 'Publique e tenha seu 1º vídeo aprovado em qualquer campanha.', 'individual', 'videos_aprovados', 1, 5.0).lastInsertRowid);
  const m2 = Number(insertMission.run('Maratona de 5 Vídeos em 1 Produto', 'Complete 5 vídeos aprovados em uma mesma campanha.', 'individual', 'videos_aprovados', 5, 10.0).lastInsertRowid);
  const m3 = Number(insertMission.run('Constância em 3 Dias Diferentes', 'Publique vídeos válidos aprovados em pelo menos 3 dias distintos.', 'individual', 'dias_distintos', 3, 12.0).lastInsertRowid);
  const m4 = Number(insertMission.run('Explorador Multi-Produto', 'Produza vídeos aprovados para 3 produtos diferentes.', 'individual', 'produtos_distintos', 3, 15.0).lastInsertRowid);
  const m5 = Number(insertMission.run('Embaixador Indique e Ganhe', 'Ajude 3 novos creators indicados a concluírem o 1º vídeo.', 'coletiva', 'indicacoes_aprovadas', 3, 25.0).lastInsertRowid);

  const insertCM = db.prepare('INSERT INTO creator_missions (creator_id, mission_id, progress_value, status, rewarded, completed_at) VALUES (?, ?, ?, ?, ?, ?)');
  insertCM.run(creatorId, m1, 1, 'concluida', 1, new Date(Date.now() - 10 * 86400000).toISOString());
  insertCM.run(creatorId, m2, 5, 'concluida', 1, new Date(Date.now() - 8 * 86400000).toISOString());
  insertCM.run(creatorId, m3, 3, 'concluida', 1, new Date(Date.now() - 6 * 86400000).toISOString());
  insertCM.run(creatorId, m4, 2, 'em_andamento', 0, null);
  insertCM.run(creatorId, m5, 2, 'em_andamento', 0, null);

  const insertAch = db.prepare('INSERT INTO creator_achievements (creator_id, badge_key, title, description) VALUES (?, ?, ?, ?)');
  insertAch.run(creatorId, 'first_video', 'Primeiro Vídeo Aprovado', 'Teve seu primeiro vídeo validado pela plataforma.');
  insertAch.run(creatorId, 'ten_videos', 'Dez Vídeos Publicados', 'Atingiu 10 vídeos válidos aprovados.');
  insertAch.run(creatorId, 'first_sale', 'Primeira Venda', 'Gerou sua primeira conversão confirmada no TikTok Shop.');
  insertAch.run(creatorId, 'first_referral', 'Primeiro Creator Indicado', 'Trouxe um novo creator ativo para o ecossistema.');

  // Seed notifications
  const insertNotif = db.prepare('INSERT INTO notifications (user_id, title, message, category, read) VALUES (?, ?, ?, ?, ?)');
  insertNotif.run(creatorId, 'Comissão evoluída para 15%', 'Você atingiu 15 vídeos válidos no Sérum Aura Vitamina C e desbloqueou comissão de 15%!', 'comissao', 0);
  insertNotif.run(creatorId, 'Faixa 3 de recompensa ativa', 'Seus vídeos a partir do 20º no Sérum Aura agora pagam R$ 2,00 por vídeo aprovado.', 'recompensa', 0);
  insertNotif.run(sellerId, 'Alerta de orçamento (84%)', 'A campanha "Hidratação Diária — Garrafa Aura Hydro" atingiu 84% do orçamento total.', 'orcamento', 0);

  // Seed 1 antifraud case for Admin panel visibility
  db.prepare(`
    INSERT INTO fraud_cases (target_user_id, submission_id, reason_code, description, severity, status)
    VALUES (?, ?, 'SHORT_STATIC_CLIP', 'Envio com 12s abaixo do mínimo de 15s e baixa variação de quadros detectada na pré-análise.', 'baixa', 'aberto')
  `).run(creatorId, Number(pendingSubRes.lastInsertRowid));

  db.prepare(`
    INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details_json)
    VALUES (?, 'seller', 'CAMPAIGN_CREATED', 'campaign', ?, '{"title":"Campanha Verão Luminoso — Sérum Aura Vitamina C"}')
  `).run(sellerId, String(cpg1Id));
}
