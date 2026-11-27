import { useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Megaphone,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { computeCreatorMatchScore, computeCreatorScore, getScoreLevel } from '../../state/scoreEngine.ts';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { useAuth } from '../../state/AuthContext.tsx';
import { formatBRL, formatDateTimeBR } from '../../lib/format.ts';
import { CreatorScoreEmblem } from '../CreatorScoreEmblem.tsx';

export function SellerPlansTab() {
  const { state, activeSellerStore, activeSellerPlan, changeSellerPlan } =
    useCreatorRewardsStore();
  const { user, isAdmin, demoMode } = useAuth();
  // Plans are defined only by the Mansory administration (enforced by private.guard_stores in supabase/migrations).
  const canChoosePlan = isAdmin || !(user && user.emailVerified && !demoMode);

  return (
    <div className="space-y-6">
      {/* Positioning Hero */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold text-emerald-700">
            Mansory · Modelo Híbrido (Assinatura + Comissão de Agência + Campanhas)
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900 text-balance">
            Sua loja merece estar entre as marcas mais desejadas pelos criadores.
          </h2>
          <p className="text-sm text-gray-600 leading-relaxed">
            Planos com distribuição prioritária, Conexão com Criadores, filtros por Pontuação,
            gestão de amostras e transmissões ao vivo, além de tarifas reduzidas na Carteira.
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 min-w-[230px] space-y-1 text-xs">
          <p className="text-gray-500">Loja ativa no painel</p>
          <p className="text-sm font-bold text-gray-900">{activeSellerStore.name}</p>
          <p className="pt-1 text-gray-600">
            Plano atual: <strong className="text-gray-900">{activeSellerPlan.name}</strong> ·
            Tarifa:{' '}
            <strong className="font-mono text-emerald-700 tabular-nums">
              {activeSellerPlan.rechargeFeePct}%
            </strong>
          </p>
        </div>
      </div>

      {/* 4 Seller Plans Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {state.sellerPlans.map((plan) => {
          const isCurrent = activeSellerStore.planId === plan.id;
          return (
            <div
              key={plan.id}
              className={`rounded-xl border bg-white p-5 flex flex-col justify-between ${
                isCurrent ? 'border-indigo-600 ring-1 ring-indigo-600/20' : 'border-slate-200'
              }`}
            >
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-indigo-600">{plan.tagline}</p>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">{plan.name}</h3>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {plan.monthlyPriceBrl === null
                      ? 'Sob consulta'
                      : plan.monthlyPriceBrl === 0
                      ? 'R$ 0/mês'
                      : `${formatBRL(plan.monthlyPriceBrl)}/mês`}
                  </p>
                </div>

                <div className="border-y border-slate-100 py-2.5 text-xs space-y-1 font-mono tabular-nums text-slate-700">
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Produtos:</span>
                    <span>{plan.maxProducts ?? 'Ilimitados'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Campanhas simult.:</span>
                    <span>{plan.maxSimultaneousCampaigns ?? 'Sob demanda'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Tarifa recarga:</span>
                    <span className="font-bold text-emerald-700">{plan.rechargeFeePct}%</span>
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-600">
                  {plan.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent || !canChoosePlan}
                onClick={() => changeSellerPlan(activeSellerStore.id, plan.id)}
                className={`mt-5 w-full rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  isCurrent || !canChoosePlan
                    ? 'bg-slate-100 text-slate-500 cursor-default'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {isCurrent
                  ? 'Plano atual da loja'
                  : canChoosePlan
                    ? `Selecionar ${plan.name}`
                    : 'Solicite à equipe Mansory'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Comparison Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Comparativo Operacional de Planos Mansory
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-semibold">Funcionalidade</th>
                {state.sellerPlans.map((p) => (
                  <th key={p.id} className="py-2 px-3 font-semibold">
                    {p.name.replace(/^Mans[oa]ry\s+/i, '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {[
                { label: 'Classificação de lojas', fn: (p: typeof state.sellerPlans[0]) => p.rankingExposure },
                { label: 'Recrutamento de criadores', fn: (p: typeof state.sellerPlans[0]) => p.creatorRecruitment },
                { label: 'Filtro por Pontuação do Criador', fn: (p: typeof state.sellerPlans[0]) => p.scoreFilterAccess },
                { label: 'Campanhas de IA', fn: (p: typeof state.sellerPlans[0]) => p.aiCampaigns },
                { label: 'Campanhas ao Vivo', fn: (p: typeof state.sellerPlans[0]) => p.liveCampaigns },
                { label: 'Relatórios', fn: (p: typeof state.sellerPlans[0]) => p.reportsLevel },
                { label: 'Gestão de campanhas', fn: (p: typeof state.sellerPlans[0]) => p.campaignManagement },
                { label: 'Taxa de recarga', fn: (p: typeof state.sellerPlans[0]) => `${p.rechargeFeePct}%` },
                { label: 'Suporte', fn: (p: typeof state.sellerPlans[0]) => p.supportLevel },
              ].map((row) => (
                <tr key={row.label}>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{row.label}</td>
                  {state.sellerPlans.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 font-mono text-[11px]">
                      {row.fn(p)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Phase 1 / Phase 2 Rollout Clarity */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-emerald-700">Fase 1 · Tração Lojas e Criadores</p>
          <p className="mt-1 text-sm font-bold text-slate-900">Base de Rede e Campanhas</p>
          <p className="mt-1 text-xs text-slate-600">
            Plano Inicial gratuito + Padrão e Profissional · Catálogo de produtos · Vitrine de lojas
            · Pontuação do Criador · Carteira segregada de campanhas.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-indigo-700">Fase 2 · Monetização e Escala</p>
          <p className="mt-1 text-sm font-bold text-slate-900">Serviços e Parceria de Agência</p>
          <p className="mt-1 text-xs text-slate-600">
            Destaque patrocinado transparente · Tarifas por plano · Conexão automática com criadores
            · Gestão de transmissões ao vivo · Plano Empresarial e comissão de agência acordada.
          </p>
        </div>
      </div>
    </div>
  );
}

export function SellerCampaignWalletTab() {
  const {
    state,
    activeSellerStore,
    activeSellerPlan,
    rechargeCampaignWallet,
    allocateCampaignWalletFunds,
  } = useCreatorRewardsStore();

  const [rechargeGross, setRechargeGross] = useState('1000');
  const [rechargePurpose, setRechargePurpose] = useState(
    'Financiamento de recompensas por vídeos, amostras e Pódio Diário'
  );
  const [allocAmount, setAllocAmount] = useState('320');
  const [allocPurpose, setAllocPurpose] = useState('Amostras subsidiadas e cupons de criadores');
  const [allocType, setAllocType] = useState<'campanha' | 'destaque'>('campanha');

  const grossNum = Number(rechargeGross || 0);
  const feePct = activeSellerPlan.rechargeFeePct;
  const feePreview = Number(((grossNum * feePct) / 100).toFixed(2));
  const netPreview = Number(Math.max(0, grossNum - feePreview).toFixed(2));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>Saldo Segregado (Recompensas para Criadores)</span>
            <Wallet className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-950">
            {formatBRL(state.campaignWalletBalanceBrl)}
          </p>
          <p className="mt-1 text-[11px] text-emerald-800">
            Conta segregada exclusiva para criadores — não se mistura à receita livre da Mansory.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Alocado em Campanhas Ativas</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatBRL(state.campaignWalletReservedBrl)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Vídeos, bônus, amostras subsidiadas, cupons e transmissões ao vivo
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Tarifa Operacional do Seu Plano</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-indigo-700">
            {activeSellerPlan.rechargeFeePct}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {activeSellerPlan.name} (Inicial 5% · Padrão 3% · Profissional 1,5% · Empresarial 0%)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recharge Calculator & Action */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Recarregar Carteira de Campanhas Mansory
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="mb-1 block text-slate-600">Valor da recarga (R$)</label>
              <input
                type="number"
                min={50}
                step={50}
                value={rechargeGross}
                onChange={(e) => setRechargeGross(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-600">Finalidade da recarga</label>
              <input
                type="text"
                value={rechargePurpose}
                onChange={(e) => setRechargePurpose(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-3.5 text-xs space-y-1 font-mono tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span className="font-sans">Tarifa operacional ({activeSellerPlan.name} · {feePct}%):</span>
              <span>-{formatBRL(feePreview)}</span>
            </div>
            <div className="flex justify-between font-bold text-emerald-800 border-t border-slate-200 pt-1.5">
              <span className="font-sans">Crédito líquido segregado para campanhas:</span>
              <span>+{formatBRL(netPreview)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => rechargeCampaignWallet(grossNum, rechargePurpose)}
            className="w-full rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
          >
            Confirmar Recarga na Carteira de Campanhas
          </button>
        </div>

        {/* Allocate Funds or Buy Sponsored Highlight */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Alocar Saldo em Campanhas ou Destaque Patrocinado
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="mb-1 block text-slate-600">Tipo de alocação</label>
              <select
                value={allocType}
                onChange={(e) => setAllocType(e.target.value as 'campanha' | 'destaque')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="campanha">Fundo para Recompensas, Amostras e Pódio Diário</option>
                <option value="destaque">Destaque Patrocinado na Classificação de Lojas</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-slate-600">Valor (R$)</label>
              <input
                type="number"
                min={50}
                value={allocAmount}
                onChange={(e) => setAllocAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <input
            type="text"
            value={allocPurpose}
            onChange={(e) => setAllocPurpose(e.target.value)}
            placeholder="Descrição transparente da alocação..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              Destaques patrocinados são sempre sinalizados como publicidade ao criador e não
              alteram a nota orgânica da loja ({activeSellerStore.organicScore}/100).
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              allocateCampaignWalletFunds(
                Number(allocAmount),
                allocType === 'destaque'
                  ? `Destaque Patrocinado na Classificação de Lojas (${activeSellerStore.name})`
                  : allocPurpose,
                allocType === 'destaque'
              )
            }
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {allocType === 'destaque'
              ? 'Ativar Destaque Patrocinado'
              : 'Reservar Saldo para Campanha'}
          </button>
        </div>
      </div>

      {/* Segregated Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Extrato Auditável da Carteira de Campanhas Mansory
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Finalidade</th>
                <th className="py-2 px-3 font-semibold">Bruto</th>
                <th className="py-2 px-3 font-semibold">Tarifa Mansory</th>
                <th className="py-2 px-3 font-semibold">Líquido Segregado</th>
                <th className="py-2 pl-3 font-semibold">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.campaignWalletTransactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">{tx.purpose}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums">
                    {formatBRL(tx.grossAmountBrl)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                    {formatBRL(tx.feeBrl)}
                  </td>
                  <td
                    className={`py-2.5 px-3 font-mono font-bold tabular-nums ${
                      tx.netRewardsAmountBrl >= 0 ? 'text-emerald-700' : 'text-slate-700'
                    }`}
                  >
                    {tx.netRewardsAmountBrl >= 0
                      ? `+${formatBRL(tx.netRewardsAmountBrl)}`
                      : formatBRL(tx.netRewardsAmountBrl)}
                  </td>
                  <td className="py-2.5 pl-3 text-slate-500">{formatDateTimeBR(tx.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SellerCreatorMatchingTab() {
  const { state, activeSellerPlan, inviteMatchedCreator } = useCreatorRewardsStore();
  const [productId, setProductId] = useState(state.products[0]?.id || '');

  const selectedProduct = state.products.find((p) => p.id === productId) || state.products[0];

  const rankedCreators = state.creators
    .filter((c) => c.verificationStatus === 'Aprovado')
    .map((c) => {
      const score = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
      const level = getScoreLevel(score, state.scoreLevels);
      const match = computeCreatorMatchScore({
        creatorScore: score,
        niches: c.niches,
        productCategory: selectedProduct?.category || 'Beleza & Skincare',
        gmvTotalBrl: c.gmvTotalBrl,
        hasLiveHistory: c.hasLiveHistory,
        aiToolsCount: c.aiTools.length,
        compliancePct: c.campaignCompliancePct,
        availableForSamples: c.availableForSamples,
      });
      return { creator: c, score, level, ...match };
    })
    .sort((a, b) => b.matchPct - a.matchPct);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Conexão Automática com Criadores — Recomendação por Campanha
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Pontuação automática considerando categoria, Pontuação do Criador, histórico de vendas,
            qualidade dos vídeos, ferramentas de IA, transmissões ao vivo, cumprimento e
            disponibilidade para amostras.
          </p>
        </div>

        <div className="min-w-[260px]">
          <label className="mb-1 block text-xs font-medium text-slate-500">
            Campanha / Produto alvo
          </label>
          <select
            value={selectedProduct?.id || ''}
            onChange={(e) => setProductId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
          >
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.category})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {rankedCreators.map(({ creator, score, level, matchPct, badgeLabel }) => {
          const isInvited = state.creatorInvites.some(
            (i) => i.creatorId === creator.id && i.productId === selectedProduct?.id
          );
          const isDiamanteEarlyLock =
            level.id === 'diamante' &&
            (activeSellerPlan.id === 'starter' || activeSellerPlan.id === 'standard');

          return (
            <div
              key={creator.id}
              className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CreatorScoreEmblem levelId={level.id} size="md" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {creator.name}{' '}
                      <span className="font-normal text-slate-500">· {creator.tiktokHandle}</span>
                    </h3>
                    <p className="text-xs text-slate-600">
                      Pontuação:{' '}
                      <strong className="font-mono text-slate-900">{score}</strong> ({level.name}) ·{' '}
                      {creator.niches.slice(0, 2).join(', ')}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {creator.aiTools.slice(0, 3).join(', ')} ·{' '}
                      {creator.hasLiveHistory
                        ? `${creator.liveCount} transmissões`
                        : 'Foco vídeo IA'}{' '}
                      · Vendas {formatBRL(creator.gmvTotalBrl)}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-mono text-lg font-bold text-indigo-700 tabular-nums">
                    {matchPct}%
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700">{badgeLabel}</p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-500">
                  Cumprimento {creator.campaignCompliancePct}% ·{' '}
                  {creator.availableForSamples ? 'Aceita amostras' : 'Sem amostra'}
                </span>

                {isDiamanteEarlyLock ? (
                  <span className="text-[11px] font-semibold text-amber-700">
                    Acesso antecipado Diamante exclusivo Profissional / Empresarial
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isInvited}
                    onClick={() =>
                      selectedProduct &&
                      inviteMatchedCreator({
                        creatorId: creator.id,
                        productId: selectedProduct.id,
                        matchScorePct: matchPct,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition ${
                      isInvited
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {isInvited ? 'Convite enviado' : 'Convidar para Campanha'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Sent Invites Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 mb-3">
          <Users className="h-4 w-4 text-slate-700" />
          <h3 className="text-sm font-bold text-slate-900">
            Convites de Recrutamento Enviados ({state.creatorInvites.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {state.creatorInvites.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span>
                <strong>{inv.creatorName}</strong> · {inv.productName}
              </span>
              <span className="font-mono text-indigo-700 font-semibold">
                {inv.matchScorePct}% compatibilidade · {inv.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
