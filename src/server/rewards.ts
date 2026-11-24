import crypto from 'crypto';
import { db } from './db.ts';

export interface PlatformSettingsMap {
  referrer_bonus_brl: number;
  referred_bonus_brl: number;
  tier_counting_mode: 'per_product' | 'global_creator';
  cap_handling_mode: 'proportional_remainder' | 'full_tier_only';
  default_elevated_commission_duration: 'campaign_duration' | 'product_active' | 'cycle_30_days';
  weekly_min_payout_brl: number;
  product_reward_cap_brl: number;
  daily_video_limit_per_product: number;
}

export function getPlatformSettings(): PlatformSettingsMap {
  const rows = db.prepare('SELECT key, value FROM platform_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;

  return {
    referrer_bonus_brl: Number(map.referrer_bonus_brl ?? '10.00'),
    referred_bonus_brl: Number(map.referred_bonus_brl ?? '15.00'),
    tier_counting_mode:
      map.tier_counting_mode === 'global_creator' ? 'global_creator' : 'per_product',
    cap_handling_mode:
      map.cap_handling_mode === 'full_tier_only' ? 'full_tier_only' : 'proportional_remainder',
    default_elevated_commission_duration:
      map.default_elevated_commission_duration === 'product_active' ||
      map.default_elevated_commission_duration === 'cycle_30_days'
        ? map.default_elevated_commission_duration
        : 'campaign_duration',
    weekly_min_payout_brl: Number(map.weekly_min_payout_brl ?? '50.00'),
    product_reward_cap_brl: Number(map.product_reward_cap_brl ?? '50.00'),
    daily_video_limit_per_product: Number(map.daily_video_limit_per_product ?? '3'),
  };
}

export function computeCreatorLevel(approvedVideos: number) {
  const levels = [
    { name: 'Creator Iniciante', min: 1 },
    { name: 'Creator Bronze', min: 10 },
    { name: 'Creator Prata', min: 20 },
    { name: 'Creator Ouro', min: 50 },
    { name: 'Creator Elite', min: 100 },
    { name: 'Creator Master', min: 250 },
  ];

  let current = { name: 'Novo Creator', min: 0 };
  let next: { name: string; min: number } | null = levels[0];

  for (let i = 0; i < levels.length; i++) {
    if (approvedVideos >= levels[i].min) {
      current = levels[i];
      next = levels[i + 1] ?? null;
    }
  }

  return {
    currentLevel: current.name,
    currentMin: current.min,
    nextLevel: next ? next.name : null,
    nextMin: next ? next.min : null,
    approvedVideos,
  };
}

export function getTierInfoForIndex(videoIndex1Based: number): {
  tierName: string;
  rateBrl: number;
} {
  if (videoIndex1Based <= 9) {
    return { tierName: 'Faixa 1 (1º–9º)', rateBrl: 1.0 };
  }
  if (videoIndex1Based <= 19) {
    return { tierName: 'Faixa 2 (10º–19º)', rateBrl: 1.5 };
  }
  return { tierName: 'Faixa 3 (20º+)', rateBrl: 2.0 };
}

export function recordNotification(
  userId: number,
  title: string,
  message: string,
  category: string
) {
  db.prepare(
    'INSERT INTO notifications (user_id, title, message, category) VALUES (?, ?, ?, ?)'
  ).run(userId, title, message, category);
}

export function recordAuditLog(
  actorUserId: number | null,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown>
) {
  db.prepare(
    'INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(actorUserId, actorRole, action, entityType, entityId, JSON.stringify(details));
}

function ensureWallet(creatorId: number) {
  db.prepare('INSERT OR IGNORE INTO wallets (creator_id) VALUES (?)').run(creatorId);
}

function unlockAchievement(
  creatorId: number,
  badgeKey: string,
  title: string,
  description: string
) {
  const res = db
    .prepare(
      'INSERT OR IGNORE INTO creator_achievements (creator_id, badge_key, title, description) VALUES (?, ?, ?, ?)'
    )
    .run(creatorId, badgeKey, title, description);
  if (res.changes > 0) {
    recordNotification(
      creatorId,
      `Conquista desbloqueada: ${title}`,
      description,
      'conquista'
    );
  }
}

export function evaluateCreatorMissionsAndAchievements(creatorId: number) {
  const approvedCountRow = db
    .prepare(
      "SELECT COUNT(*) as c FROM video_submissions WHERE creator_id = ? AND status = 'aprovado'"
    )
    .get(creatorId) as { c: number };
  const distinctProductsRow = db
    .prepare(
      "SELECT COUNT(DISTINCT product_id) as c FROM video_submissions WHERE creator_id = ? AND status = 'aprovado'"
    )
    .get(creatorId) as { c: number };
  const distinctDaysRow = db
    .prepare(
      "SELECT COUNT(DISTINCT published_at) as c FROM video_submissions WHERE creator_id = ? AND status = 'aprovado'"
    )
    .get(creatorId) as { c: number };
  const completedCampaignsRow = db
    .prepare(
      'SELECT COUNT(*) as c FROM creator_campaigns WHERE creator_id = ? AND total_reward_earned_brl >= 50'
    )
    .get(creatorId) as { c: number };
  const referralsRow = db
    .prepare(
      "SELECT COUNT(*) as c FROM referrals WHERE referrer_creator_id = ? AND status = 'concluida'"
    )
    .get(creatorId) as { c: number };
  const salesRow = db
    .prepare("SELECT COUNT(*) as c FROM sales WHERE creator_id = ? AND status = 'confirmada'")
    .get(creatorId) as { c: number };

  const metrics: Record<string, number> = {
    videos_aprovados: approvedCountRow.c,
    produtos_distintos: distinctProductsRow.c,
    dias_distintos: distinctDaysRow.c,
    campanhas_concluidas: completedCampaignsRow.c,
    indicacoes_aprovadas: referralsRow.c,
  };

  if (approvedCountRow.c >= 1) {
    unlockAchievement(
      creatorId,
      'first_video',
      'Primeiro Vídeo Aprovado',
      'Teve seu primeiro vídeo validado pela plataforma.'
    );
  }
  if (distinctProductsRow.c >= 1) {
    unlockAchievement(
      creatorId,
      'first_product',
      'Primeiro Produto Promovido',
      'Iniciou produção comercial em uma campanha oficial.'
    );
  }
  if (approvedCountRow.c >= 10) {
    unlockAchievement(
      creatorId,
      'ten_videos',
      'Dez Vídeos Publicados',
      'Atingiu 10 vídeos válidos aprovados.'
    );
  }
  if (salesRow.c >= 1) {
    unlockAchievement(
      creatorId,
      'first_sale',
      'Primeira Venda',
      'Gerou sua primeira conversão confirmada no TikTok Shop.'
    );
  }
  if (referralsRow.c >= 1) {
    unlockAchievement(
      creatorId,
      'first_referral',
      'Primeiro Creator Indicado',
      'Trouxe um novo creator ativo para o ecossistema.'
    );
  }
  if (referralsRow.c >= 10) {
    unlockAchievement(
      creatorId,
      'ten_referrals',
      'Dez Indicações Aprovadas',
      'Concluiu 10 indicações válidas no programa Indique e Ganhe.'
    );
  }
  if (completedCampaignsRow.c >= 1) {
    unlockAchievement(
      creatorId,
      'first_campaign_done',
      'Primeira Campanha Concluída',
      'Atingiu o teto de recompensa fixa de R$ 50,00 em uma campanha.'
    );
  }

  const activeMissions = db.prepare('SELECT * FROM missions WHERE active = 1').all() as Array<{
    id: number;
    title: string;
    metric_type: string;
    target_value: number;
    reward_brl: number;
  }>;

  ensureWallet(creatorId);

  for (const m of activeMissions) {
    const progress = Math.min(m.target_value, metrics[m.metric_type] ?? 0);
    const existing = db
      .prepare('SELECT * FROM creator_missions WHERE creator_id = ? AND mission_id = ?')
      .get(creatorId, m.id) as
      | { id: number; status: string; rewarded: number }
      | undefined;

    const isDone = progress >= m.target_value;
    const newStatus = isDone ? 'concluida' : progress > 0 ? 'em_andamento' : 'disponivel';

    if (!existing) {
      db.prepare(
        'INSERT INTO creator_missions (creator_id, mission_id, progress_value, status, rewarded, completed_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        creatorId,
        m.id,
        progress,
        newStatus,
        isDone ? 1 : 0,
        isDone ? new Date().toISOString() : null
      );
      if (isDone && m.reward_brl > 0) {
        creditMissionBonus(creatorId, m.id, m.title, m.reward_brl);
      }
    } else {
      db.prepare(
        'UPDATE creator_missions SET progress_value = ?, status = ?, completed_at = COALESCE(completed_at, ?) WHERE id = ?'
      ).run(progress, newStatus, isDone ? new Date().toISOString() : null, existing.id);

      if (isDone && existing.rewarded === 0 && m.reward_brl > 0) {
        db.prepare('UPDATE creator_missions SET rewarded = 1 WHERE id = ?').run(existing.id);
        creditMissionBonus(creatorId, m.id, m.title, m.reward_brl);
      }
    }
  }
}

function creditMissionBonus(
  creatorId: number,
  missionId: number,
  missionTitle: string,
  rewardBrl: number
) {
  const txId = `TX-MIS-${creatorId}-${missionId}`;
  const exists = db.prepare('SELECT id FROM wallet_transactions WHERE id = ?').get(txId);
  if (exists) return;

  db.prepare(
    'UPDATE wallets SET available_video_brl = available_video_brl + ?, updated_at = datetime(\'now\') WHERE creator_id = ?'
  ).run(rewardBrl, creatorId);

  db.prepare(
    `INSERT INTO wallet_transactions (id, creator_id, category, amount_brl, status, origin_description, reference_id)
     VALUES (?, ?, 'missao', ?, 'disponivel_pagamento', ?, ?)`
  ).run(txId, creatorId, rewardBrl, `Missão concluída: ${missionTitle}`, `MIS-${missionId}`);

  recordNotification(
    creatorId,
    `Meta concluída: ${missionTitle}`,
    `Você ganhou R$ ${rewardBrl.toFixed(2).replace('.', ',')} de recompensa pela missão.`,
    'meta'
  );
}

export function processReferralReleaseIfEligible(creatorId: number) {
  const profile = db
    .prepare('SELECT status, cpf, in_tiktok_shop, has_affiliate_access FROM creator_profiles WHERE user_id = ?')
    .get(creatorId) as
    | { status: string; cpf: string; in_tiktok_shop: number; has_affiliate_access: number }
    | undefined;

  if (!profile || profile.status !== 'aprovado') return;
  if (!profile.in_tiktok_shop && !profile.has_affiliate_access) return;

  const approvedCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM video_submissions WHERE creator_id = ? AND status = 'aprovado'")
      .get(creatorId) as { c: number }
  ).c;
  if (approvedCount < 1) return;

  const referral = db
    .prepare(
      "SELECT * FROM referrals WHERE referred_creator_id = ? AND status IN ('pendente', 'elegivel') LIMIT 1"
    )
    .get(creatorId) as
    | {
        id: number;
        referrer_creator_id: number;
        referred_creator_id: number;
        referrer_bonus_brl: number;
        referred_bonus_brl: number;
      }
    | undefined;

  if (!referral) return;
  if (referral.referrer_creator_id === referral.referred_creator_id) return;

  // Duplicate CPF protection
  if (profile.cpf) {
    const dupCpf = db
      .prepare(
        "SELECT COUNT(*) as c FROM creator_profiles WHERE cpf = ? AND user_id != ? AND status = 'aprovado'"
      )
      .get(profile.cpf, creatorId) as { c: number };
    if (dupCpf.c > 0) {
      db.prepare(
        "UPDATE referrals SET status = 'recusada', rejection_reason = 'CPF duplicado detectado na verificação antifraude.' WHERE id = ?"
      ).run(referral.id);
      return;
    }
  }

  const settings = getPlatformSettings();
  const referrerBonus = referral.referrer_bonus_brl || settings.referrer_bonus_brl;
  const referredBonus = referral.referred_bonus_brl || settings.referred_bonus_brl;

  const txReferrerId = `TX-REF-INDR-${referral.id}`;
  const txReferredId = `TX-REF-INDD-${referral.id}`;

  const alreadyPaid = db
    .prepare('SELECT id FROM wallet_transactions WHERE id = ?')
    .get(txReferrerId);
  if (alreadyPaid) return;

  ensureWallet(referral.referrer_creator_id);
  ensureWallet(referral.referred_creator_id);

  db.prepare(
    `UPDATE referrals SET status = 'concluida', referrer_bonus_brl = ?, referred_bonus_brl = ?, completed_at = datetime('now') WHERE id = ?`
  ).run(referrerBonus, referredBonus, referral.id);

  // Credit referrer
  db.prepare(
    `UPDATE wallets SET available_referral_brl = available_referral_brl + ?, updated_at = datetime('now') WHERE creator_id = ?`
  ).run(referrerBonus, referral.referrer_creator_id);
  db.prepare(
    `INSERT INTO wallet_transactions (id, creator_id, category, amount_brl, status, origin_description, reference_id)
     VALUES (?, ?, 'indicacao', ?, 'disponivel_pagamento', ?, ?)`
  ).run(
    txReferrerId,
    referral.referrer_creator_id,
    referrerBonus,
    `Indicação aprovada e concluída (#${referral.id})`,
    `REF-${referral.id}`
  );

  // Credit referred
  db.prepare(
    `UPDATE wallets SET available_referral_brl = available_referral_brl + ?, updated_at = datetime('now') WHERE creator_id = ?`
  ).run(referredBonus, referral.referred_creator_id);
  db.prepare(
    `INSERT INTO wallet_transactions (id, creator_id, category, amount_brl, status, origin_description, reference_id)
     VALUES (?, ?, 'indicacao', ?, 'disponivel_pagamento', ?, ?)`
  ).run(
    txReferredId,
    referral.referred_creator_id,
    referredBonus,
    `Bônus de boas-vindas por indicação concluída (#${referral.id})`,
    `REF-${referral.id}`
  );

  recordNotification(
    referral.referrer_creator_id,
    'Indicação aprovada!',
    `Seu indicado publicou o primeiro vídeo aprovado. Bônus de R$ ${referrerBonus.toFixed(2).replace('.', ',')} liberado na carteira.`,
    'indicacao'
  );
  recordNotification(
    referral.referred_creator_id,
    'Bônus de indicação liberado!',
    `Parabéns pelo primeiro vídeo aprovado! R$ ${referredBonus.toFixed(2).replace('.', ',')} creditados na sua carteira.`,
    'indicacao'
  );
}

export function approveVideoSubmissionTx(
  submissionId: number,
  reviewerUserId: number | null,
  reviewerType: 'ai' | 'admin',
  notes: string
): {
  rewardAmount: number;
  tierLabel: string;
  commissionUpgraded: boolean;
  newCommissionPct: number;
  message: string;
} {
  return db.transaction(() => {
    const sub = db
      .prepare('SELECT * FROM video_submissions WHERE id = ?')
      .get(submissionId) as
      | {
          id: number;
          creator_id: number;
          campaign_id: number;
          product_id: number;
          published_at: string;
          status: string;
        }
      | undefined;

    if (!sub) {
      throw new Error('Envio de vídeo não encontrado.');
    }
    if (sub.status === 'aprovado') {
      throw new Error('Este vídeo já foi aprovado anteriormente.');
    }

    const existingReward = db
      .prepare('SELECT id FROM video_rewards WHERE submission_id = ?')
      .get(submissionId);
    if (existingReward) {
      throw new Error('Recompensa já registrada para este vídeo (proteção contra duplicidade).');
    }

    const campaign = db
      .prepare('SELECT * FROM campaigns WHERE id = ?')
      .get(sub.campaign_id) as {
      id: number;
      title: string;
      seller_id: number;
      initial_commission_pct: number;
      elevated_commission_pct: number;
      elevated_after_videos: number;
      creator_cap_brl: number;
      daily_limit_per_creator: number;
      total_budget_brl: number;
      spent_budget_brl: number;
      budget_alert_sent: number;
      status: string;
    };

    if (!campaign || campaign.status !== 'ativa') {
      throw new Error('Campanha não está ativa para aprovações.');
    }

    const settings = getPlatformSettings();

    // Check daily rewarded videos limit per creator & product
    const dayCountRow = db
      .prepare(
        `SELECT COUNT(*) as c FROM video_submissions vs
         JOIN video_rewards vr ON vr.submission_id = vs.id
         WHERE vs.creator_id = ? AND vs.product_id = ? AND vs.published_at = ? AND vr.amount_brl > 0`
      )
      .get(sub.creator_id, sub.product_id, sub.published_at) as { c: number };

    const dailyLimit = campaign.daily_limit_per_creator || settings.daily_video_limit_per_product;

    // Ensure creator_campaigns record exists
    db.prepare(
      `INSERT OR IGNORE INTO creator_campaigns (creator_id, campaign_id, product_id, current_commission_pct)
       VALUES (?, ?, ?, ?)`
    ).run(sub.creator_id, sub.campaign_id, sub.product_id, campaign.initial_commission_pct);

    const cc = db
      .prepare('SELECT * FROM creator_campaigns WHERE creator_id = ? AND campaign_id = ?')
      .get(sub.creator_id, sub.campaign_id) as {
      id: number;
      approved_videos_count: number;
      total_reward_earned_brl: number;
      current_commission_pct: number;
    };

    // Determine video index for tier rate
    let tierIndex = cc.approved_videos_count + 1;
    if (settings.tier_counting_mode === 'global_creator') {
      const globalApproved = (
        db
          .prepare(
            "SELECT COUNT(*) as c FROM video_submissions WHERE creator_id = ? AND status = 'aprovado'"
          )
          .get(sub.creator_id) as { c: number }
      ).c;
      tierIndex = globalApproved + 1;
    }

    const { tierName, rateBrl } = getTierInfoForIndex(tierIndex);
    const prevTier = getTierInfoForIndex(Math.max(1, tierIndex - 1));

    const capBrl = campaign.creator_cap_brl || settings.product_reward_cap_brl;
    const remainingCap = Math.max(0, Number((capBrl - cc.total_reward_earned_brl).toFixed(2)));
    const remainingBudget = Math.max(
      0,
      Number((campaign.total_budget_brl - campaign.spent_budget_brl).toFixed(2))
    );

    let rewardAmount = 0;
    let message = 'Vídeo aprovado.';

    if (dayCountRow.c >= dailyLimit) {
      rewardAmount = 0;
      message = `Vídeo aprovado sem recompensa fixa (limite diário de ${dailyLimit} vídeos remunerados atingido na data ${sub.published_at}).`;
    } else if (remainingCap <= 0) {
      rewardAmount = 0;
      message = `Vídeo aprovado! Teto de R$ ${capBrl.toFixed(2).replace('.', ',')} atingido para este produto; continua elegível para comissões de vendas.`;
    } else if (remainingBudget <= 0) {
      throw new Error('Orçamento máximo da campanha esgotado. Não é possível aprovar novas recompensas.');
    } else {
      let targetReward = rateBrl;
      if (targetReward > remainingCap) {
        if (settings.cap_handling_mode === 'proportional_remainder') {
          targetReward = remainingCap;
          message = `Vídeo aprovado! Pagamento proporcional restante de R$ ${targetReward.toFixed(2).replace('.', ',')} completando o teto de R$ ${capBrl.toFixed(2).replace('.', ',')}.`;
        } else {
          targetReward = 0;
          message = 'Vídeo aprovado sem remuneração fixa (saldo restante abaixo do valor integral da faixa).';
        }
      }
      if (targetReward > remainingBudget) {
        targetReward = remainingBudget;
      }
      rewardAmount = Number(targetReward.toFixed(2));
    }

    // Update submission
    db.prepare(
      `UPDATE video_submissions SET status = 'aprovado', rejection_reason = '', updated_at = datetime('now') WHERE id = ?`
    ).run(submissionId);

    db.prepare(
      `INSERT INTO video_reviews (submission_id, reviewer_user_id, reviewer_type, decision, notes)
       VALUES (?, ?, ?, 'aprovado', ?)`
    ).run(submissionId, reviewerUserId, reviewerType, notes);

    const newApprovedCount = cc.approved_videos_count + 1;
    let commissionUpgraded = false;
    let newCommissionPct = cc.current_commission_pct;

    if (
      newApprovedCount >= campaign.elevated_after_videos &&
      cc.current_commission_pct < campaign.elevated_commission_pct
    ) {
      newCommissionPct = campaign.elevated_commission_pct;
      commissionUpgraded = true;
    }

    db.prepare(
      `UPDATE creator_campaigns
       SET approved_videos_count = ?,
           total_reward_earned_brl = total_reward_earned_brl + ?,
           current_commission_pct = ?,
           commission_upgraded_at = CASE WHEN ? = 1 THEN datetime('now') ELSE commission_upgraded_at END
       WHERE id = ?`
    ).run(newApprovedCount, rewardAmount, newCommissionPct, commissionUpgraded ? 1 : 0, cc.id);

    const rewardId = `REW-${submissionId}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    db.prepare(
      `INSERT INTO video_rewards (id, submission_id, creator_id, campaign_id, product_id, tier_index, tier_label, amount_brl)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      rewardId,
      submissionId,
      sub.creator_id,
      sub.campaign_id,
      sub.product_id,
      tierIndex,
      tierName,
      rewardAmount
    );

    if (rewardAmount > 0) {
      ensureWallet(sub.creator_id);
      db.prepare(
        `UPDATE wallets SET available_video_brl = available_video_brl + ?, updated_at = datetime('now') WHERE creator_id = ?`
      ).run(rewardAmount, sub.creator_id);

      const txId = `TX-VID-${submissionId}`;
      db.prepare(
        `INSERT INTO wallet_transactions (id, creator_id, category, amount_brl, status, origin_description, campaign_id, reference_id)
         VALUES (?, ?, 'video', ?, 'disponivel_pagamento', ?, ?, ?)`
      ).run(
        txId,
        sub.creator_id,
        rewardAmount,
        `Vídeo #${tierIndex} aprovado (${tierName}) — ${campaign.title}`,
        sub.campaign_id,
        rewardId
      );

      const newSpent = campaign.spent_budget_brl + rewardAmount;
      db.prepare('UPDATE campaigns SET spent_budget_brl = ? WHERE id = ?').run(
        newSpent,
        campaign.id
      );

      if (
        campaign.total_budget_brl > 0 &&
        newSpent / campaign.total_budget_brl >= 0.8 &&
        !campaign.budget_alert_sent
      ) {
        db.prepare('UPDATE campaigns SET budget_alert_sent = 1 WHERE id = ?').run(campaign.id);
        recordNotification(
          campaign.seller_id,
          'Alerta de orçamento (>= 80%)',
          `A campanha "${campaign.title}" já consumiu ${Math.round((newSpent / campaign.total_budget_brl) * 100)}% do orçamento total.`,
          'orcamento'
        );
      }
    }

    recordNotification(
      sub.creator_id,
      'Vídeo aprovado!',
      rewardAmount > 0
        ? `Seu vídeo na campanha "${campaign.title}" foi aprovado. Recompensa de R$ ${rewardAmount.toFixed(2).replace('.', ',')} (${tierName}) liberada.`
        : `Seu vídeo na campanha "${campaign.title}" foi aprovado.`,
      'video'
    );

    if (tierIndex > 1 && rateBrl > prevTier.rateBrl) {
      recordNotification(
        sub.creator_id,
        `Subiu para ${tierName}!`,
        `Agora seus vídeos elegíveis pagam R$ ${rateBrl.toFixed(2).replace('.', ',')} por aprovação.`,
        'faixa'
      );
    }

    if (commissionUpgraded) {
      recordNotification(
        sub.creator_id,
        `Comissão evoluída para ${newCommissionPct}%!`,
        `Você completou ${campaign.elevated_after_videos} vídeos válidos e desbloqueou comissão de ${newCommissionPct}% em "${campaign.title}".`,
        'comissao'
      );
    }

    processReferralReleaseIfEligible(sub.creator_id);
    evaluateCreatorMissionsAndAchievements(sub.creator_id);

    recordAuditLog(
      reviewerUserId,
      reviewerType === 'ai' ? 'system_ai' : 'admin',
      'VIDEO_APPROVED',
      'video_submission',
      String(submissionId),
      { rewardAmount, tierIndex, tierName, commissionUpgraded }
    );

    return {
      rewardAmount,
      tierLabel: tierName,
      commissionUpgraded,
      newCommissionPct,
      message,
    };
  })();
}
