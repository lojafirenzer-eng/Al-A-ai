import { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Gavel,
  PackageCheck,
  ReceiptText,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { computeSampleAuctionScore } from '../../state/scoreEngine.ts';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateBR, formatDateTimeBR } from '../../lib/format.ts';
import { getDashboardImageObjectPosition } from '../../lib/dashboardMedia.ts';
import { TikTokExternalOffersPanel } from './TikTokExternalOffersPanel.tsx';

export type RewardsHubSection = 'coupons' | 'auction' | 'samples' | 'wallet';

interface RewardsMarketplaceTabProps {
  initialSection?: RewardsHubSection;
  navigationNonce?: number;
  onNavigateTab?: (tab: string) => void;
}

export function RewardsMarketplaceTab({
  initialSection = 'coupons',
  navigationNonce = 0,
}: RewardsMarketplaceTabProps) {
  const {
    state,
    activeCreator,
    activeCreatorScore,
    redeemCoupon,
    placeSampleBid,
    selectSampleAuctionWinners,
    redeemSample,
    submitAppeal,
  } = useCreatorRewardsStore();

  const [hubDomain, setHubDomain] = useState<'tiktok_official' | 'mansory_cc'>('tiktok_official');
  const [subTab, setSubTab] = useState<RewardsHubSection>(initialSection);
  const [bidAmountByOpp, setBidAmountByOpp] = useState<Record<string, number>>({});
  const [sliderCCByOpp, setSliderCCByOpp] = useState<Record<string, number>>({});
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Appeal / contestation state (integrated from Carteira e Recompensas)
  const [appealType, setAppealType] = useState<'Clawback' | 'Strike'>('Strike');
  const [appealReason, setAppealReason] = useState('');
  const [appealArg, setAppealArg] = useState('');

  useEffect(() => {
    if (navigationNonce === 0) return;
    setHubDomain('mansory_cc');
    setSubTab(initialSection);
  }, [initialSection, navigationNonce]);

  const officialCount =
    state.sampleCampaigns.filter((c) => c.creatorVisible).length +
    state.commissionCampaigns.filter((c) => c.creatorVisible).length +
    state.officialCoupons.filter((c) => c.creatorVisible).length;

  const auctionOpps = state.sampleOpportunities.filter((o) => o.mode === 'auction');
  const fullRedemptionOpps = state.sampleOpportunities.filter((o) => o.mode === 'full_redemption');

  const dailyLeaderRank =
    [...state.creators]
      .filter((c) => c.verificationStatus === 'Aprovado')
      .sort(
        (a, b) =>
          (b.dailyVideosToday || 0) - (a.dailyVideosToday || 0) ||
          b.dailyPointsToday - a.dailyPointsToday ||
          b.validVideosTotal - a.validVideosTotal
      )
      .findIndex((c) => c.id === activeCreator.id) + 1;

  function copyCouponCode(code: string) {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Central e Carteira de Recompensas
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-3xl">
            Acompanhe seus saldos e extratos, troque Moedas de Criador por cupons de desconto,
            dispute o leilão de amostras ou faça resgate integral de produtos — sem saque via Pix.
          </p>
        </div>
      </div>

      {/* UNIFIED WALLET KPI STRIP (Real rewards & cash balances only) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <p className="text-xs font-medium text-emerald-900">Moedas de Criador Disponíveis</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-950">
            {state.creditBalanceCC.toLocaleString('pt-BR')} CC
          </p>
          <p className="mt-1 text-[11px] text-emerald-800">
            Cupons, Leilão e Resgate de Amostras
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">Premiações Pódio Diário</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-gray-900">
            {formatBRL(state.walletVideosBrl)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500 font-mono tabular-nums">
            #{dailyLeaderRank || '—'} hoje · {activeCreator.dailyVideosToday || 0} víd. (crédito automático)
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <p className="text-xs font-medium text-gray-500">Indicações e Transmissões</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-gray-900">
            {formatBRL(state.walletReferralsLivesBrl)}
          </p>
          <p className="mt-1 text-[11px] text-gray-500">
            Bônus financeiros de transmissões e indicações
          </p>
        </div>
      </div>

      {/* Clear Top-Level Domain Split: Official TikTok Shop vs Internal Mansory CC Benefits */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 w-fit">
        <button
          type="button"
          onClick={() => setHubDomain('tiktok_official')}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            hubDomain === 'tiktok_official'
              ? 'bg-[#111827] text-white'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          Campanhas Oficiais TikTok Shop ({officialCount})
        </button>
        <button
          type="button"
          onClick={() => setHubDomain('mansory_cc')}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            hubDomain === 'mansory_cc'
              ? 'bg-[#111827] text-white'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Coins className="h-4 w-4 text-emerald-500" />
          Benefícios Internos Mansory · Moedas CC
        </button>
      </div>

      {hubDomain === 'tiktok_official' && <TikTokExternalOffersPanel />}

      {hubDomain === 'mansory_cc' && (
        <div className="space-y-6">
          {/* Unified Segmented Navigation Bar for Internal Mansory CC Benefits */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
            <button
              type="button"
              onClick={() => setSubTab('coupons')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                subTab === 'coupons'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ticket className="h-3.5 w-3.5" />
              Cupons em CC ({state.coupons.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('auction')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                subTab === 'auction'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Gavel className="h-3.5 w-3.5" />
              Leilão de Amostras CC ({auctionOpps.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('samples')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                subTab === 'samples'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Resgate de Amostras CC ({fullRedemptionOpps.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('wallet')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                subTab === 'wallet'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ReceiptText className="h-3.5 w-3.5" />
              Extratos, Regras e Contestações ({state.creditTransactions.length})
            </button>
          </div>

          {/* 1. CREATOR COUPONS */}
          {subTab === 'coupons' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {state.coupons.map((cpn) => {
              const canAfford = state.creditBalanceCC >= cpn.costCC && cpn.quotaRemaining > 0;
              return (
                <div
                  key={cpn.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-indigo-600">{cpn.sellerName}</p>
                        <h3 className="mt-0.5 text-base font-bold text-slate-900">{cpn.title}</h3>
                      </div>
                      <span className="font-mono text-lg font-bold tabular-nums text-emerald-700">
                        {formatBRL(cpn.discountBrl)}
                      </span>
                    </div>

                    <dl className="mt-3 space-y-1.5 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <dt>Custo:</dt>
                        <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                          {cpn.costCC} CC
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Cotas restantes:</dt>
                        <dd className="font-mono tabular-nums">{cpn.quotaRemaining}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>Validade:</dt>
                        <dd className="font-mono tabular-nums">{formatDateBR(cpn.validUntil)}</dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">Elegível:</span>{' '}
                      {cpn.eligibleProducts}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{cpn.rules}</p>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => redeemCoupon(cpn.id)}
                    className={`mt-4 w-full rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                      canAfford
                        ? 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530]'
                        : 'bg-[#F1F5FA] text-[#6E7080] cursor-not-allowed'
                    }`}
                  >
                    {cpn.quotaRemaining <= 0
                      ? 'Cota esgotada'
                      : `Resgatar por ${cpn.costCC} CC`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Meus Cupons Resgatados
            </h3>
            {state.redeemedCoupons.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhum cupom resgatado ainda.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {state.redeemedCoupons.map((rc) => (
                  <div
                    key={rc.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{rc.title}</p>
                      <p className="text-slate-500">
                        Resgatado em {formatDateTimeBR(rc.redeemedAt)} · {rc.costCC} CC utilizados
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono font-bold text-slate-900">
                        {rc.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyCouponCode(rc.code)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {copiedCode === rc.code ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" /> Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" /> Copiar
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. SAMPLE AUCTION */}
      {subTab === 'auction' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs text-indigo-950">
            <p className="font-semibold">Fórmula transparente do Leilão de Amostras</p>
            <p className="mt-1 text-indigo-800">
              Seleção ponderada:{' '}
              <span className="font-mono font-semibold">40% Pontuação do Criador</span> +{' '}
              <span className="font-mono font-semibold">30% Oferta de Créditos</span> +{' '}
              <span className="font-mono font-semibold">20% Histórico de Campanhas</span> +{' '}
              <span className="font-mono font-semibold">10% Compatibilidade com o Produto</span>.
              Criadores não selecionados recebem <strong>100% dos créditos devolvidos</strong>.
            </p>
          </div>

          {auctionOpps.map((opp) => {
            const bidVal = bidAmountByOpp[opp.id] ?? opp.costOrMinBidCC;
            const myBid = opp.bids.find((b) => b.creatorId === activeCreator.id);
            const productMatch = activeCreator.niches.includes(opp.category) ? 95 : 74;
            const previewWeighted = computeSampleAuctionScore({
              creatorScore: activeCreatorScore,
              bidCC: bidVal,
              maxBidReferenceCC: Math.max(opp.costOrMinBidCC * 2.5, bidVal, 80),
              campaignHistoryPct: activeCreator.campaignCompliancePct,
              productMatchPct: productMatch,
            });
            const scoreBlocked = activeCreatorScore < opp.minScoreRequired;

            return (
              <div
                key={opp.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-5"
              >
                <div className="flex flex-col gap-5 md:flex-row">
                  <img
                    src={opp.imageUrl}
                    alt={opp.productName}
                    referrerPolicy="no-referrer"
                    className={`h-36 w-full rounded-lg border border-slate-200 object-cover md:w-44 shrink-0 ${getDashboardImageObjectPosition(opp.imageUrl)}`}
                  />
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-indigo-600">
                          {opp.sellerName} · {opp.category}
                        </p>
                        <h3 className="text-lg font-bold text-slate-900">{opp.productName}</h3>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          opp.status === 'aberta' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {opp.status === 'aberta' ? 'Leilão Aberto' : 'Leilão Encerrado'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">{opp.rules}</p>

                    <div className="grid grid-cols-2 gap-3 pt-1 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-slate-500 block">Valor referência</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {formatBRL(opp.referenceValueBrl)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Lance mínimo</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {opp.costOrMinBidCC} CC
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Unidades / Prazo</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {opp.unitsRemaining}/{opp.unitsTotal} un · {opp.shippingSlaDays}d úteis
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Pontuação mínima · Limite</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {opp.minScoreRequired} pts · {opp.maxPerCreator ?? 1}/criador
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {opp.status === 'aberta' && !myBid && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-end justify-between gap-4">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-700">
                        Sua oferta em Moedas de Criador (mín. {opp.costOrMinBidCC} CC)
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          min={opp.costOrMinBidCC}
                          max={state.creditBalanceCC}
                          value={bidVal}
                          onChange={(e) =>
                            setBidAmountByOpp((prev) => ({
                              ...prev,
                              [opp.id]: Number(e.target.value),
                            }))
                          }
                          className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900"
                        />
                        <span className="text-xs text-slate-600">
                          Sua nota ponderada estimada:{' '}
                          <strong className="font-mono tabular-nums text-indigo-700">
                            {previewWeighted} pts
                          </strong>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={scoreBlocked || state.creditBalanceCC < bidVal}
                      onClick={() => placeSampleBid(opp.id, bidVal)}
                      className={`rounded-lg px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition ${
                        scoreBlocked || state.creditBalanceCC < bidVal
                          ? 'bg-slate-300 cursor-not-allowed'
                          : 'bg-indigo-600 hover:bg-indigo-700'
                      }`}
                    >
                      {scoreBlocked
                        ? `Exige ${opp.minScoreRequired} pts`
                        : `Enviar lance de ${bidVal} CC`}
                    </button>
                  </div>
                )}

                {myBid && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Seu lance de <strong className="font-mono">{myBid.bidCC} CC</strong> foi
                      registrado (Nota ponderada:{' '}
                      <strong className="font-mono">{myBid.totalWeightedScore} pts</strong>).
                      Situação: <strong className="capitalize">{myBid.status}</strong>.
                    </span>
                    {opp.status === 'aberta' && (
                      <button
                        type="button"
                        onClick={() => selectSampleAuctionWinners(opp.id)}
                        className="rounded border border-emerald-700 bg-white px-3 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                      >
                        Simular apuração do Lojista/Administrador
                      </button>
                    )}
                  </div>
                )}

                {/* Bids leaderboard */}
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Classificação atual das ofertas ({opp.bids.length})
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3 font-semibold">Criador</th>
                          <th className="py-2 px-3 font-semibold">Pontuação (40%)</th>
                          <th className="py-2 px-3 font-semibold">Lance (30%)</th>
                          <th className="py-2 px-3 font-semibold">Histórico (20%)</th>
                          <th className="py-2 px-3 font-semibold">Afinidade (10%)</th>
                          <th className="py-2 px-3 font-semibold">Nota Final</th>
                          <th className="py-2 pl-3 font-semibold">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {[...opp.bids]
                          .sort((a, b) => b.totalWeightedScore - a.totalWeightedScore)
                          .map((b) => (
                            <tr key={b.id}>
                              <td className="py-2 pr-3 font-sans font-medium text-slate-900">
                                {b.creatorName}
                              </td>
                              <td className="py-2 px-3">{b.creatorScore}</td>
                              <td className="py-2 px-3">{b.bidCC} CC</td>
                              <td className="py-2 px-3">{b.campaignHistoryPct}%</td>
                              <td className="py-2 px-3">{b.productMatchPct}%</td>
                              <td className="py-2 px-3 font-bold text-indigo-700">
                                {b.totalWeightedScore}
                              </td>
                              <td className="py-2 pl-3 font-sans font-medium text-slate-700">
                                {b.status}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. FULL SAMPLE REDEMPTION + FLEXIBLE SLIDER */}
      {subTab === 'samples' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {fullRedemptionOpps.map((opp) => {
              const sliderCC = sliderCCByOpp[opp.id] ?? opp.costOrMinBidCC;
              const maxSlider = Math.min(opp.costOrMinBidCC, state.creditBalanceCC);
              const boundedSlider = Math.min(sliderCC, maxSlider);
              const discountRatio = boundedSlider / Math.max(1, opp.costOrMinBidCC);
              const discountBrl = Number((opp.referenceValueBrl * discountRatio).toFixed(2));
              const remainingProductBrl = Number(
                Math.max(0, opp.referenceValueBrl - discountBrl).toFixed(2)
              );
              const scoreBlocked = activeCreatorScore < opp.minScoreRequired;
              const myRedemptionsCount = state.sampleOrders.filter(
                (o) => o.opportunityId === opp.id
              ).length;
              const maxPerCreator = opp.maxPerCreator ?? 1;
              const limitReached = myRedemptionsCount >= maxPerCreator;

              return (
                <div
                  key={opp.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="flex gap-4">
                    <img
                      src={opp.imageUrl}
                      alt={opp.productName}
                      referrerPolicy="no-referrer"
                      className={`h-24 w-24 rounded-lg border border-slate-200 object-cover shrink-0 ${getDashboardImageObjectPosition(opp.imageUrl)}`}
                    />
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-indigo-600">{opp.sellerName}</p>
                      <h3 className="text-base font-bold text-slate-900">{opp.productName}</h3>
                      <p className="text-xs text-slate-600">{opp.rules}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-slate-500 block">Resgate 100%</span>
                      <span className="font-mono font-bold tabular-nums text-emerald-700">
                        {opp.costOrMinBidCC} CC (R$ 0,00)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Valor ref.</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {formatBRL(opp.referenceValueBrl)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Frete e Prazo</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {opp.shippingBrl === 0 ? 'Grátis' : formatBRL(opp.shippingBrl)} ·{' '}
                        {opp.shippingSlaDays}d úteis
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Estoque · Limite</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {opp.unitsRemaining}/{opp.unitsTotal} un · {myRedemptionsCount}/
                        {maxPerCreator}
                      </span>
                    </div>
                  </div>

                  {/* Flexible CC slider */}
                  <div className="space-y-2 rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 flex items-center gap-1.5">
                        <Coins className="h-3.5 w-3.5 text-emerald-600" />
                        Quanto deseja abater em Moedas de Criador?
                      </span>
                      <span className="font-mono font-bold tabular-nums text-indigo-700">
                        {boundedSlider} CC (-{formatBRL(discountBrl)})
                      </span>
                    </div>
                    <input
                      type="range"
                      min={Math.min(10, maxSlider)}
                      max={Math.max(10, maxSlider)}
                      step={5}
                      value={boundedSlider}
                      onChange={(e) =>
                        setSliderCCByOpp((prev) => ({
                          ...prev,
                          [opp.id]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-indigo-600"
                    />
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>
                        Valor do produto:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {formatBRL(remainingProductBrl)}
                        </strong>
                      </span>
                      <span>
                        Frete transparente:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {opp.shippingBrl === 0 ? 'R$ 0,00' : formatBRL(opp.shippingBrl)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={
                        scoreBlocked ||
                        limitReached ||
                        opp.unitsRemaining <= 0 ||
                        state.creditBalanceCC < opp.costOrMinBidCC
                      }
                      onClick={() => redeemSample(opp.id, opp.costOrMinBidCC)}
                      className={`flex-1 rounded-full px-4 py-2.5 text-xs font-semibold text-white transition ${
                        scoreBlocked ||
                        limitReached ||
                        opp.unitsRemaining <= 0 ||
                        state.creditBalanceCC < opp.costOrMinBidCC
                          ? 'bg-slate-300 cursor-not-allowed'
                          : 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530]'
                      }`}
                    >
                      {scoreBlocked
                        ? `Exige Pontuação ≥ ${opp.minScoreRequired}`
                        : limitReached
                        ? `Limite atingido (${maxPerCreator}/criador)`
                        : `Resgatar 100% com ${opp.costOrMinBidCC} CC (R$ 0,00)`}
                    </button>
                    {boundedSlider < opp.costOrMinBidCC && boundedSlider > 0 && (
                      <button
                        type="button"
                        disabled={scoreBlocked || limitReached || opp.unitsRemaining <= 0}
                        onClick={() => redeemSample(opp.id, boundedSlider)}
                        className="rounded-lg border border-indigo-600 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        Aplicar {boundedSlider} CC
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Meus Pedidos de Amostras e Resgates
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Produto</th>
                    <th className="py-2 px-3 font-semibold">Modalidade</th>
                    <th className="py-2 px-3 font-semibold">CC usados</th>
                    <th className="py-2 px-3 font-semibold">Desconto</th>
                    <th className="py-2 px-3 font-semibold">Restante + Frete</th>
                    <th className="py-2 pl-3 font-semibold">Envio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.sampleOrders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{ord.productName}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {ord.mode === 'full_redemption'
                          ? 'Resgate Integral'
                          : ord.mode === 'auction'
                          ? 'Leilão'
                          : 'Desconto Flexível'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold tabular-nums text-slate-900">
                        {ord.ccSpent} CC
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-emerald-700">
                        -{formatBRL(ord.discountAppliedBrl)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        {formatBRL(ord.cashPaidBrl + ord.shippingBrl)}
                      </td>
                      <td className="py-2.5 pl-3 font-medium text-indigo-700">
                        {ord.status === 'enviado' ? 'Enviado' : 'Aguardando envio'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. CARTEIRA: EXTRATOS, REGRAS E CONTESTAÇÕES */}
      {subTab === 'wallet' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Como funcionam suas recompensas (Sem saque via Pix)
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                <li>
                  • <strong>Cupons nas Lojas Parceiras:</strong> troque suas Moedas de Criador por
                  descontos imediatos na compra de produtos das marcas parceiras.
                </li>
                <li>
                  • <strong>Leilão de Amostras:</strong> dê lances com moedas para disputar kits e
                  amostras grátis com devolução integral caso não seja selecionado.
                </li>
                <li>
                  • <strong>Resgate Integral de Amostras:</strong> resgate produtos 100% com suas
                  Moedas de Criador (R$ 0,00 no produto).
                </li>
                <li>
                  • <strong>Premiação Diária — Top Vídeos do Dia:</strong> os 3 criadores que mais
                  postarem vídeos válidos no dia recebem automaticamente o prêmio diário sem
                  precisar solicitar saque Pix.
                </li>
              </ul>
            </div>

            {/* Appeal / Contestation form */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Contestar Estorno ou Infração (Prazo 5 dias úteis)
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={appealType}
                  onChange={(e) => setAppealType(e.target.value as 'Clawback' | 'Strike')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="Strike">Infração</option>
                  <option value="Clawback">Estorno</option>
                </select>
                <input
                  type="text"
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  placeholder="Motivo ou referência"
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                value={appealArg}
                onChange={(e) => setAppealArg(e.target.value)}
                placeholder="Argumento detalhado e evidência do criador..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!appealReason.trim() || !appealArg.trim()) return;
                  submitAppeal({
                    type: appealType,
                    reason: appealReason,
                    argument: appealArg,
                  });
                  setAppealReason('');
                  setAppealArg('');
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                Enviar Contestação Formal
              </button>
            </div>
          </div>

          {/* Dual Ledger: CC + Cash */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Extrato de Moedas de Criador (CC)
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {state.creditTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-medium text-slate-900">{tx.description}</p>
                      <p className="text-slate-500">
                        {tx.originSource} · {tx.budgetSponsor}
                      </p>
                      <p className="text-slate-400">
                        {formatDateTimeBR(tx.createdAt)} · {tx.status}
                        {tx.balanceAfterCC !== undefined
                          ? ` · Saldo após: ${tx.balanceAfterCC} CC`
                          : ''}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        tx.amountCC >= 0 ? 'text-emerald-700' : 'text-slate-700'
                      }`}
                    >
                      {tx.amountCC >= 0 ? `+${tx.amountCC}` : tx.amountCC} CC
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Extrato Financeiro em Reais (R$)
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {state.cashTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-medium text-slate-900">{tx.description}</p>
                      <p className="text-slate-400">
                        {tx.origin} · {formatDateTimeBR(tx.createdAt)} · {tx.status}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        tx.amountBrl >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {tx.amountBrl >= 0 ? `+${formatBRL(tx.amountBrl)}` : formatBRL(tx.amountBrl)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
        </div>
      )}
    </div>
  );
}
