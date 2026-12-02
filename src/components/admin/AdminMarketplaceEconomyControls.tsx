import { useState } from 'react';
import {
  Flame,
  Gavel,
  Package,
  PlusCircle,
  ShieldCheck,
  Ticket,
  Trash2,
  Trophy,
  Wallet,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateTimeBR } from '../../lib/format.ts';
import { DASHBOARD_MEDIA } from '../../lib/dashboardMedia.ts';

export function AdminMarketplaceEconomyControls() {
  const {
    state,
    updateDailyTop3Config,
    closeDailyTop3,
    updateEconomyConfig,
    updateModalityBudgets,
    createCouponOffer,
    deleteCoupon,
    createSampleOpportunity,
    updateSampleStock,
    selectSampleAuctionWinners,
    createCreatorChallenge,
  } = useCreatorRewardsStore();

  const [dailyCfg, setDailyCfg] = useState(state.dailyTop3Config);
  const [econCfg, setEconCfg] = useState(state.economyConfig);
  const [budgets, setBudgets] = useState(state.modalityBudgets);

  // Admin Coupon form
  const [cpnSeller, setCpnSeller] = useState('Beauty Store · Aura Commerce');
  const [cpnTitle, setCpnTitle] = useState('Cupom R$ 25 de desconto');
  const [cpnDiscount, setCpnDiscount] = useState('25');
  const [cpnCostCC, setCpnCostCC] = useState('18');
  const [cpnQuota, setCpnQuota] = useState('25');

  // Admin Sample Campaign form
  const [smpMode, setSmpMode] = useState<'auction' | 'full_redemption'>('full_redemption');
  const [smpName, setSmpName] = useState('');
  const [smpSeller, setSmpSeller] = useState('Fitness Store · HydroFit Oficial');
  const [smpRefBrl, setSmpRefBrl] = useState('79.90');
  const [smpCostCC, setSmpCostCC] = useState('60');
  const [smpShippingBrl, setSmpShippingBrl] = useState('0');
  const [smpUnits, setSmpUnits] = useState('10');
  const [smpMaxPerCreator, setSmpMaxPerCreator] = useState('1');
  const [smpMinScore, setSmpMinScore] = useState('400');

  // Stock editor map
  const [stockDraft, setStockDraft] = useState<Record<string, number>>({});

  // Admin Challenge form
  const [chgTitle, setChgTitle] = useState('');
  const [chgDesc, setChgDesc] = useState('');
  const [chgPeriod, setChgPeriod] = useState<'diario' | 'semanal'>('semanal');
  const [chgMetric, setChgMetric] = useState('Vídeos aprovados');
  const [chgTarget, setChgTarget] = useState('5');
  const [chgRewardType, setChgRewardType] = useState<'CC' | 'BRL'>('CC');
  const [chgRewardAmount, setChgRewardAmount] = useState('35');
  const [chgSponsor, setChgSponsor] = useState('Mansory Rede de Criadores');

  const totalBudgetsBrl =
    budgets.couponsBrl +
    budgets.sampleAuctionBrl +
    budgets.sampleRedemptionBrl +
    budgets.dailyTop3Brl +
    budgets.challengesBrl +
    budgets.livesBrl;

  function handleAdminCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!cpnTitle.trim()) return;
    createCouponOffer({
      sellerName: cpnSeller,
      title: cpnTitle.trim(),
      discountBrl: Number(cpnDiscount),
      costCC: Number(cpnCostCC),
      quotaRemaining: Number(cpnQuota),
      validUntil: '2026-12-31',
      eligibleProducts: 'Produtos participantes da loja parceira',
      rules: 'Emitido pelo Painel Administrativo com lastro no orçamento de cupons.',
    });
  }

  function handleAdminCreateSample(e: React.FormEvent) {
    e.preventDefault();
    if (!smpName.trim()) return;
    createSampleOpportunity({
      mode: smpMode,
      productName: smpName.trim(),
      sellerName: smpSeller,
      category: 'Beleza & Skincare',
      imageUrl: DASHBOARD_MEDIA.storeRoutine,
      referenceValueBrl: Number(smpRefBrl),
      costOrMinBidCC: Number(smpCostCC),
      shippingBrl: Number(smpShippingBrl),
      shippingSlaDays: 4,
      unitsTotal: Number(smpUnits),
      maxPerCreator: Number(smpMaxPerCreator),
      minScoreRequired: Number(smpMinScore),
      rules:
        smpMode === 'auction'
          ? 'Seleção ponderada 40/30/20/10 com devolução integral aos não selecionados.'
          : 'Resgate integral 100% CC (produto R$ 0,00) com limite por criador.',
    });
    setSmpName('');
  }

  function handleAdminCreateChallenge(e: React.FormEvent) {
    e.preventDefault();
    if (!chgTitle.trim()) return;
    createCreatorChallenge({
      title: chgTitle.trim(),
      description: chgDesc.trim() || `Meta de ${chgTarget} ${chgMetric.toLowerCase()}.`,
      period: chgPeriod,
      metricLabel: chgMetric,
      targetProgress: Number(chgTarget),
      rewardType: chgRewardType,
      rewardAmount: Number(chgRewardAmount),
      sponsor: chgSponsor,
    });
    setChgTitle('');
    setChgDesc('');
  }

  return (
    <div className="space-y-6">
      {/* Row 1: Daily Top 3 Complete Config + Progressive Economy Config */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Daily Top 3 Config */}
        <div className="rounded-xl border border-line bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-warning" />
            <h2 className="text-sm font-bold text-ink">
              Pódio Diário — Prêmios Diários para Melhores Vídeos do Dia
            </h2>
          </div>
          <p className="text-xs text-faint">
            Classificação ordenada pela maior quantidade de vídeos válidos aprovados no dia (desempate por
            pontos diários). Prêmios creditados automaticamente no fechamento, sem saque Pix.
          </p>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <label className="mb-1 block text-faint">1º Lugar (R$)</label>
              <input aria-label="1º Lugar (R$)"
                type="number"
                value={dailyCfg.firstPlaceBrl}
                onChange={(e) =>
                  setDailyCfg((p) => ({ ...p, firstPlaceBrl: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">2º Lugar (R$)</label>
              <input aria-label="2º Lugar (R$)"
                type="number"
                value={dailyCfg.secondPlaceBrl}
                onChange={(e) =>
                  setDailyCfg((p) => ({ ...p, secondPlaceBrl: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">3º Lugar (R$)</label>
              <input aria-label="3º Lugar (R$)"
                type="number"
                value={dailyCfg.thirdPlaceBrl}
                onChange={(e) =>
                  setDailyCfg((p) => ({ ...p, thirdPlaceBrl: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="mb-1 block text-faint">Orçamento diário (R$)</label>
              <input aria-label="Orçamento diário (R$)"
                type="number"
                value={dailyCfg.dailyBudgetBrl}
                onChange={(e) =>
                  setDailyCfg((p) => ({ ...p, dailyBudgetBrl: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Fuso horário oficial</label>
              <input aria-label="Fuso horário oficial"
                type="text"
                value={dailyCfg.timezone}
                onChange={(e) => setDailyCfg((p) => ({ ...p, timezone: e.target.value }))}
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-faint">Pts Vídeo aprovado</label>
              <input aria-label="Pts Vídeo aprovado"
                type="number"
                value={dailyCfg.pointsVideoApproved}
                onChange={(e) =>
                  setDailyCfg((p) => ({ ...p, pointsVideoApproved: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Pts Qualidade ≥ 90</label>
              <input aria-label="Pts Qualidade ≥ 90"
                type="number"
                value={dailyCfg.pointsExceptionalQuality}
                onChange={(e) =>
                  setDailyCfg((p) => ({
                    ...p,
                    pointsExceptionalQuality: Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Pts Campanha concluída</label>
              <input aria-label="Pts Campanha concluída"
                type="number"
                value={dailyCfg.pointsCampaignCompleted}
                onChange={(e) =>
                  setDailyCfg((p) => ({
                    ...p,
                    pointsCampaignCompleted: Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Pts Transmissão validada</label>
              <input aria-label="Pts Transmissão validada"
                type="number"
                value={dailyCfg.pointsLiveValid}
                onChange={(e) =>
                  setDailyCfg((p) => ({ ...p, pointsLiveValid: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Pts Meta comercial</label>
              <input aria-label="Pts Meta comercial"
                type="number"
                value={dailyCfg.pointsCommercialGoal}
                onChange={(e) =>
                  setDailyCfg((p) => ({ ...p, pointsCommercialGoal: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateDailyTop3Config(dailyCfg)}
              className="rounded-full border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
            >
              Salvar Regras do Pódio Diário
            </button>
            <button
              type="button"
              onClick={closeDailyTop3}
              className="rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
            >
              Executar Fechamento do Pódio Diário Agora
            </button>
          </div>
        </div>

        {/* Progressive Creator Coins Config */}
        <div className="rounded-xl border border-line bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-success" />
            <h2 className="text-sm font-bold text-ink">
              Moedas de Criador (CC) — Faixas Progressivas e Atividades
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <label className="mb-1 block text-faint">Faixa 1 (1–9 víd.)</label>
              <input aria-label="Faixa 1 (1–9 víd.)"
                type="number"
                value={econCfg.ccTier1Video}
                onChange={(e) =>
                  setEconCfg((p) => ({ ...p, ccTier1Video: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Faixa 2 (10–19 víd.)</label>
              <input aria-label="Faixa 2 (10–19 víd.)"
                type="number"
                value={econCfg.ccTier2Video}
                onChange={(e) =>
                  setEconCfg((p) => ({ ...p, ccTier2Video: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Faixa 3 (20+ víd.)</label>
              <input aria-label="Faixa 3 (20+ víd.)"
                type="number"
                value={econCfg.ccTier3Video}
                onChange={(e) =>
                  setEconCfg((p) => ({
                    ...p,
                    ccTier3Video: Number(e.target.value),
                    ccPerApprovedVideo: Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-faint">Bônus Nota ≥ 90 (CC)</label>
              <input aria-label="Bônus Nota ≥ 90 (CC)"
                type="number"
                value={econCfg.ccPerExceptionalBonus}
                onChange={(e) =>
                  setEconCfg((p) => ({ ...p, ccPerExceptionalBonus: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">CC por transmissão validada</label>
              <input aria-label="CC por transmissão validada"
                type="number"
                value={econCfg.ccPerValidLive}
                onChange={(e) =>
                  setEconCfg((p) => ({ ...p, ccPerValidLive: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Mín. vídeos indicado</label>
              <input aria-label="Mín. vídeos indicado"
                type="number"
                min={1}
                value={econCfg.referralMinValidVideos ?? 30}
                onChange={(e) =>
                  setEconCfg((p) => ({ ...p, referralMinValidVideos: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Indicação: Indicador (CC)</label>
              <input aria-label="Indicação: Indicador (CC)"
                type="number"
                value={econCfg.ccPerReferralCompleted}
                onChange={(e) =>
                  setEconCfg((p) => ({ ...p, ccPerReferralCompleted: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Indicação: Indicado (CC)</label>
              <input aria-label="Indicação: Indicado (CC)"
                type="number"
                value={econCfg.ccPerReferralInvitedBonus ?? 30}
                onChange={(e) =>
                  setEconCfg((p) => ({
                    ...p,
                    ccPerReferralInvitedBonus: Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-line-strong px-3 py-1.5 font-mono"
              />
            </div>
          </div>

          <p className="rounded-lg border border-line bg-subtle px-3 py-2 text-xs text-muted">
            Modelo exclusivo de economia interna: Moedas de Criador não são sacáveis via Pix e são
            resgatadas exclusivamente em cupons, leilões de amostras e resgate integral de amostras.
          </p>

          <button
            type="button"
            onClick={() => updateEconomyConfig(econCfg)}
            className="rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink"
          >
            Salvar Parâmetros de Moedas de Criador
          </button>
        </div>
      </div>

      {/* Row 2: Modality Budgets */}
      <div className="rounded-xl border border-line bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">
              Orçamentos Segregados por Modalidade (Lastro Financeiro Obrigatório)
            </h2>
          </div>
          <span className="font-mono text-xs font-bold text-success">
            Teto total configurado: {formatBRL(totalBudgetsBrl)}/mês
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-faint">Cupons (R$)</label>
            <input aria-label="Cupons (R$)"
              type="number"
              value={budgets.couponsBrl}
              onChange={(e) => setBudgets((p) => ({ ...p, couponsBrl: Number(e.target.value) }))}
              className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-faint">Leilão Amostras (R$)</label>
            <input aria-label="Leilão Amostras (R$)"
              type="number"
              value={budgets.sampleAuctionBrl}
              onChange={(e) =>
                setBudgets((p) => ({ ...p, sampleAuctionBrl: Number(e.target.value) }))
              }
              className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-faint">Resgate Integral (R$)</label>
            <input aria-label="Resgate Integral (R$)"
              type="number"
              value={budgets.sampleRedemptionBrl}
              onChange={(e) =>
                setBudgets((p) => ({ ...p, sampleRedemptionBrl: Number(e.target.value) }))
              }
              className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-faint">Pódio Diário (R$)</label>
            <input aria-label="Pódio Diário (R$)"
              type="number"
              value={budgets.dailyTop3Brl}
              onChange={(e) => setBudgets((p) => ({ ...p, dailyTop3Brl: Number(e.target.value) }))}
              className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-faint">Desafios (R$)</label>
            <input aria-label="Desafios (R$)"
              type="number"
              value={budgets.challengesBrl}
              onChange={(e) =>
                setBudgets((p) => ({ ...p, challengesBrl: Number(e.target.value) }))
              }
              className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-faint">Transmissões (R$)</label>
            <input aria-label="Transmissões (R$)"
              type="number"
              value={budgets.livesBrl}
              onChange={(e) => setBudgets((p) => ({ ...p, livesBrl: Number(e.target.value) }))}
              className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => updateModalityBudgets(budgets)}
          className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong"
        >
          Salvar Orçamentos por Modalidade
        </button>
      </div>

      {/* Row 3: Coupons & Sample Stock / Auctions Admin */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Admin Coupons Management */}
        <div className="rounded-xl border border-line bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-brand" />
            <h2 className="text-sm font-bold text-ink">
              Gerenciar Cupons de Criador ({state.coupons.length})
            </h2>
          </div>

          <form onSubmit={handleAdminCreateCoupon} className="grid grid-cols-2 gap-2 text-xs">
            <input aria-label="Loja parceira"
              type="text"
              value={cpnSeller}
              onChange={(e) => setCpnSeller(e.target.value)}
              placeholder="Loja parceira"
              className="col-span-2 rounded-lg border border-line-strong px-2.5 py-1.5"
            />
            <input aria-label="Título do cupom"
              type="text"
              required
              value={cpnTitle}
              onChange={(e) => setCpnTitle(e.target.value)}
              placeholder="Título do cupom"
              className="col-span-2 rounded-lg border border-line-strong px-2.5 py-1.5"
            />
            <input aria-label="Desconto R$"
              type="number"
              value={cpnDiscount}
              onChange={(e) => setCpnDiscount(e.target.value)}
              placeholder="Desconto R$"
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <input aria-label="Custo CC"
              type="number"
              value={cpnCostCC}
              onChange={(e) => setCpnCostCC(e.target.value)}
              placeholder="Custo CC"
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <input aria-label="Cotas"
              type="number"
              value={cpnQuota}
              onChange={(e) => setCpnQuota(e.target.value)}
              placeholder="Cotas"
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-ink px-3 py-1.5 font-semibold text-white hover:bg-ink"
            >
              <PlusCircle className="h-3.5 w-3.5" /> Criar Cupom
            </button>
          </form>

          <div className="divide-y divide-subtle text-xs max-h-64 overflow-y-auto">
            {state.coupons.map((cpn) => (
              <div key={cpn.id} className="flex items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-semibold text-ink">{cpn.title}</p>
                  <p className="text-faint">
                    {cpn.sellerName} ·{' '}
                    <span className="font-mono">
                      {cpn.costCC} CC · {cpn.quotaRemaining} cotas
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteCoupon(cpn.id)}
                  className="rounded border border-danger/25 p-1.5 text-danger hover:bg-danger-soft"
                  title="Remover cupom"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Admin Samples & Stock & Auctions */}
        <div className="rounded-xl border border-line bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-success" />
            <h2 className="text-sm font-bold text-ink">
              Campanhas de Amostras, Estoque & Leilões
            </h2>
          </div>

          <form onSubmit={handleAdminCreateSample} className="grid grid-cols-2 gap-2 text-xs">
            <select
              value={smpMode}
              onChange={(e) => setSmpMode(e.target.value as 'auction' | 'full_redemption')}
              className="rounded-lg border border-line-strong bg-white px-2.5 py-1.5"
            >
              <option value="full_redemption">Resgate Integral (100% CC)</option>
              <option value="auction">Leilão de Amostra</option>
            </select>
            <input aria-label="Loja"
              type="text"
              value={smpSeller}
              onChange={(e) => setSmpSeller(e.target.value)}
              placeholder="Loja"
              className="rounded-lg border border-line-strong px-2.5 py-1.5"
            />
            <input aria-label="Produto da amostra"
              type="text"
              required
              value={smpName}
              onChange={(e) => setSmpName(e.target.value)}
              placeholder="Produto da amostra *"
              className="col-span-2 rounded-lg border border-line-strong px-2.5 py-1.5"
            />
            <input aria-label="Valor ref. R$"
              type="number"
              step="0.01"
              value={smpRefBrl}
              onChange={(e) => setSmpRefBrl(e.target.value)}
              placeholder="Valor ref. R$"
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <input aria-label="Custo / Lance mín. CC"
              type="number"
              value={smpCostCC}
              onChange={(e) => setSmpCostCC(e.target.value)}
              placeholder="Custo / Lance mín. CC"
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <input aria-label="Estoque un."
              type="number"
              value={smpUnits}
              onChange={(e) => setSmpUnits(e.target.value)}
              placeholder="Estoque un."
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <input aria-label="Limite/criador"
              type="number"
              value={smpMaxPerCreator}
              onChange={(e) => setSmpMaxPerCreator(e.target.value)}
              placeholder="Limite/criador"
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <input aria-label="Frete R$"
              type="number"
              value={smpShippingBrl}
              onChange={(e) => setSmpShippingBrl(e.target.value)}
              placeholder="Frete R$"
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <input aria-label="Pontuação mín."
              type="number"
              value={smpMinScore}
              onChange={(e) => setSmpMinScore(e.target.value)}
              placeholder="Pontuação mín."
              className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
            />
            <button
              type="submit"
              className="col-span-2 inline-flex items-center justify-center gap-1 rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2 font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
            >
              <PlusCircle className="h-3.5 w-3.5" /> Publicar Campanha de Amostra
            </button>
          </form>

          <div className="divide-y divide-subtle text-xs max-h-64 overflow-y-auto">
            {state.sampleOpportunities.map((opp) => {
              const draftVal = stockDraft[opp.id] ?? opp.unitsRemaining;
              return (
                <div key={opp.id} className="py-2.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{opp.productName}</p>
                      <p className="text-faint">
                        {opp.mode === 'auction' ? 'Leilão' : 'Resgate Integral'} ·{' '}
                        {opp.costOrMinBidCC} CC · Limite {opp.maxPerCreator ?? 1}/criador ·{' '}
                        {opp.status}
                      </p>
                    </div>
                    {opp.mode === 'auction' && opp.status === 'aberta' && (
                      <button
                        type="button"
                        onClick={() => selectSampleAuctionWinners(opp.id)}
                        className="inline-flex items-center gap-1 rounded bg-brand px-2.5 py-1 font-semibold text-white hover:bg-brand-strong shrink-0"
                      >
                        <Gavel className="h-3 w-3" /> Apurar Leilão
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-faint">Estoque atual:</span>
                    <input aria-label="Estoque atual"
                      type="number"
                      min={0}
                      value={draftVal}
                      onChange={(e) =>
                        setStockDraft((p) => ({ ...p, [opp.id]: Number(e.target.value) }))
                      }
                      className="w-20 rounded border border-line-strong px-2 py-1 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => updateSampleStock(opp.id, draftVal)}
                      className="rounded border border-line-strong bg-white px-2.5 py-1 font-semibold text-muted hover:bg-subtle"
                    >
                      Atualizar estoque
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 4: Creator Challenges Management */}
      <div className="rounded-xl border border-line bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-success" />
          <h2 className="text-sm font-bold text-ink">
            Criar e Gerenciar Desafios de Criadores ({state.challenges.length})
          </h2>
        </div>

        <form
          onSubmit={handleAdminCreateChallenge}
          className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-6"
        >
          <input aria-label="Título do desafio"
            type="text"
            required
            value={chgTitle}
            onChange={(e) => setChgTitle(e.target.value)}
            placeholder="Título do desafio *"
            className="sm:col-span-2 rounded-lg border border-line-strong px-3 py-1.5"
          />
          <select
            value={chgPeriod}
            onChange={(e) => setChgPeriod(e.target.value as 'diario' | 'semanal')}
            className="rounded-lg border border-line-strong bg-white px-2.5 py-1.5"
          >
            <option value="diario">Diário</option>
            <option value="semanal">Semanal</option>
          </select>
          <input aria-label="Métrica (ex.: Vídeos)"
            type="text"
            value={chgMetric}
            onChange={(e) => setChgMetric(e.target.value)}
            placeholder="Métrica (ex.: Vídeos)"
            className="rounded-lg border border-line-strong px-2.5 py-1.5"
          />
          <input aria-label="Meta"
            type="number"
            value={chgTarget}
            onChange={(e) => setChgTarget(e.target.value)}
            placeholder="Meta"
            className="rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
          />
          <div className="flex gap-1.5">
            <select
              value={chgRewardType}
              onChange={(e) => setChgRewardType(e.target.value as 'CC' | 'BRL')}
              className="rounded-lg border border-line-strong bg-white px-2 py-1.5"
            >
              <option value="CC">CC</option>
              <option value="BRL">R$</option>
            </select>
            <input
              type="number"
              value={chgRewardAmount}
              onChange={(e) => setChgRewardAmount(e.target.value)}
              className="w-full rounded-lg border border-line-strong px-2 py-1.5 font-mono"
            />
          </div>
          <input aria-label="Descrição objetiva da regra do desafio"
            type="text"
            value={chgDesc}
            onChange={(e) => setChgDesc(e.target.value)}
            placeholder="Descrição objetiva da regra do desafio"
            className="sm:col-span-3 rounded-lg border border-line-strong px-3 py-1.5"
          />
          <input aria-label="Responsável pelo orçamento (Patrocinador)"
            type="text"
            value={chgSponsor}
            onChange={(e) => setChgSponsor(e.target.value)}
            placeholder="Responsável pelo orçamento (Patrocinador)"
            className="sm:col-span-2 rounded-lg border border-line-strong px-3 py-1.5"
          />
          <button
            type="submit"
            className="rounded-lg bg-ink px-3 py-1.5 font-semibold text-white hover:bg-ink"
          >
            Publicar Desafio
          </button>
        </form>
      </div>

      {/* Row 5: Immutable Creator Coins Audit Ledger */}
      <div className="rounded-xl border border-line bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">
            Auditoria Imutável de Créditos (Origem, Patrocinador e Chave Única)
          </h2>
          <span className="text-xs text-faint">
            Todo crédito exige origem registrada, responsável financeiro e chave única anti-duplicidade.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-faint">
                <th className="py-2 pr-3 font-semibold">Data</th>
                <th className="py-2 px-3 font-semibold">Origem Registrada</th>
                <th className="py-2 px-3 font-semibold">Responsável / Orçamento</th>
                <th className="py-2 px-3 font-semibold">Chave Única</th>
                <th className="py-2 px-3 font-semibold">Valor</th>
                <th className="py-2 pl-3 font-semibold">Saldo Após</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {state.creditTransactions.slice(0, 12).map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2 pr-3 text-faint">{formatDateTimeBR(tx.createdAt)}</td>
                  <td className="py-2 px-3 font-medium text-ink">{tx.originSource}</td>
                  <td className="py-2 px-3 text-muted">{tx.budgetSponsor}</td>
                  <td className="py-2 px-3 font-mono text-[11px] text-faint">
                    {tx.idempotencyKey || tx.id}
                  </td>
                  <td
                    className={`py-2 px-3 font-mono font-bold ${
                      tx.amountCC >= 0 ? 'text-success' : 'text-muted'
                    }`}
                  >
                    {tx.amountCC >= 0 ? `+${tx.amountCC}` : tx.amountCC} CC
                  </td>
                  <td className="py-2 pl-3 font-mono text-ink">
                    {tx.balanceAfterCC !== undefined ? `${tx.balanceAfterCC} CC` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
