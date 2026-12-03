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
      <div className="rounded-xl border border-line bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold text-success">
            Mansory · Modelo Híbrido (Assinatura + Comissão de Agência + Campanhas)
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-ink text-balance">
            Sua loja merece estar entre as marcas mais desejadas pelos criadores.
          </h2>
          <p className="text-sm text-muted leading-relaxed">
            Planos com distribuição prioritária, Conexão com Criadores, filtros por Pontuação,
            gestão de amostras e transmissões ao vivo, além de tarifas reduzidas na Carteira.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-subtle p-4 min-w-[230px] space-y-1 text-xs">
          <p className="text-faint">Loja ativa no painel</p>
          <p className="text-sm font-bold text-ink">{activeSellerStore.name}</p>
          <p className="pt-1 text-muted">
            Plano atual: <strong className="text-ink">{activeSellerPlan.name}</strong> ·
            Tarifa:{' '}
            <strong className="font-mono text-success tabular-nums">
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
                isCurrent ? 'border-brand ring-1 ring-brand/20' : 'border-line'
              }`}
            >
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-brand">{plan.tagline}</p>
                  <h3 className="mt-1 text-lg font-bold text-ink">{plan.name}</h3>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                    {plan.monthlyPriceBrl === null
                      ? 'Sob consulta'
                      : plan.monthlyPriceBrl === 0
                      ? 'R$ 0/mês'
                      : `${formatBRL(plan.monthlyPriceBrl)}/mês`}
                  </p>
                </div>

                <div className="border-y border-subtle py-2.5 text-xs space-y-1 font-mono tabular-nums text-muted">
                  <div className="flex justify-between">
                    <span className="font-sans text-faint">Produtos:</span>
                    <span>{plan.maxProducts ?? 'Ilimitados'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-faint">Campanhas simult.:</span>
                    <span>{plan.maxSimultaneousCampaigns ?? 'Sob demanda'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-faint">Tarifa recarga:</span>
                    <span className="font-bold text-success">{plan.rechargeFeePct}%</span>
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs text-muted">
                  {plan.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0 mt-0.5" />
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
                    ? 'bg-subtle text-faint cursor-default'
                    : 'bg-ink text-white hover:bg-ink'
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
      <div className="rounded-xl border border-line bg-white p-5">
        <h3 className="text-sm font-bold text-ink mb-3">
          Comparativo Operacional de Planos Mansory
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-faint">
                <th className="py-2 pr-4 font-semibold">Funcionalidade</th>
                {state.sellerPlans.map((p) => (
                  <th key={p.id} className="py-2 px-3 font-semibold">
                    {p.name.replace(/^Mans[oa]ry\s+/i, '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle text-muted">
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
                  <td className="py-2.5 pr-4 font-medium text-ink">{row.label}</td>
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
        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-semibold text-success">Fase 1 · Tração Lojas e Criadores</p>
          <p className="mt-1 text-sm font-bold text-ink">Base de Rede e Campanhas</p>
          <p className="mt-1 text-xs text-muted">
            Plano Inicial gratuito + Padrão e Profissional · Catálogo de produtos · Vitrine de lojas
            · Pontuação do Criador · Carteira segregada de campanhas.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-semibold text-brand-strong">Fase 2 · Monetização e Escala</p>
          <p className="mt-1 text-sm font-bold text-ink">Serviços e Parceria de Agência</p>
          <p className="mt-1 text-xs text-muted">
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

  const storeBalanceBrl = activeSellerStore.walletBalanceBrl ?? state.campaignWalletBalanceBrl;
  const storeReservedBrl = activeSellerStore.walletReservedBrl ?? state.campaignWalletReservedBrl;
  const storeWalletTxs = state.campaignWalletTransactions.filter((t) => t.storeId === activeSellerStore.id);
  const grossNum = Number(rechargeGross || 0);
  const feePct = activeSellerPlan.rechargeFeePct;
  const feePreview = Number(((grossNum * feePct) / 100).toFixed(2));
  const netPreview = Number(Math.max(0, grossNum - feePreview).toFixed(2));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-success/25 bg-success-soft/60 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-success">
            <span>Saldo Segregado (Recompensas para Criadores)</span>
            <Wallet className="h-4 w-4 text-success" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-success">
            {formatBRL(storeBalanceBrl)}
          </p>
          <p className="mt-1 text-[11px] text-success">
            Conta segregada exclusiva para criadores — não se mistura à receita livre da Mansory.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-medium text-faint">Alocado em Campanhas Ativas</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">
            {formatBRL(storeReservedBrl)}
          </p>
          <p className="mt-1 text-[11px] text-faint">
            Vídeos, bônus, amostras subsidiadas, cupons e transmissões ao vivo
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-5">
          <p className="text-xs font-medium text-faint">Tarifa Operacional do Seu Plano</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-brand-strong">
            {activeSellerPlan.rechargeFeePct}%
          </p>
          <p className="mt-1 text-[11px] text-faint">
            {activeSellerPlan.name} (Inicial 5% · Padrão 3% · Profissional 1,5% · Empresarial 0%)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recharge Calculator & Action */}
        <div className="rounded-xl border border-line bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-success" />
            <h3 className="text-sm font-bold text-ink">
              Recarregar Carteira de Campanhas Mansory
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="mb-1 block text-muted">Valor da recarga (R$)</label>
              <input aria-label="Valor da recarga (R$)"
                type="number"
                min={50}
                step={50}
                value={rechargeGross}
                onChange={(e) => setRechargeGross(e.target.value)}
                className="w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-muted">Finalidade da recarga</label>
              <input aria-label="Finalidade da recarga"
                type="text"
                value={rechargePurpose}
                onChange={(e) => setRechargePurpose(e.target.value)}
                className="w-full rounded-lg border border-line-strong px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="rounded-lg bg-subtle p-3.5 text-xs space-y-1 font-mono tabular-nums">
            <div className="flex justify-between text-muted">
              <span className="font-sans">Tarifa operacional ({activeSellerPlan.name} · {feePct}%):</span>
              <span>-{formatBRL(feePreview)}</span>
            </div>
            <div className="flex justify-between font-bold text-success border-t border-line pt-1.5">
              <span className="font-sans">Crédito líquido segregado para campanhas:</span>
              <span>+{formatBRL(netPreview)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => rechargeCampaignWallet(grossNum, rechargePurpose)}
            className="w-full rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
          >
            Confirmar Recarga na Carteira de Campanhas
          </button>
        </div>

        {/* Allocate Funds or Buy Sponsored Highlight */}
        <div className="rounded-xl border border-line bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-brand" />
            <h3 className="text-sm font-bold text-ink">
              Alocar Saldo em Campanhas ou Destaque Patrocinado
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="mb-1 block text-muted">Tipo de alocação</label>
              <select aria-label="Tipo de alocação"
                value={allocType}
                onChange={(e) => setAllocType(e.target.value as 'campanha' | 'destaque')}
                className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-xs"
              >
                <option value="campanha">Fundo para Recompensas, Amostras e Pódio Diário</option>
                <option value="destaque">Destaque Patrocinado na Classificação de Lojas</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-muted">Valor (R$)</label>
              <input aria-label="Valor (R$)"
                type="number"
                min={50}
                value={allocAmount}
                onChange={(e) => setAllocAmount(e.target.value)}
                className="w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <input aria-label="Descrição transparente da alocação..."
            type="text"
            value={allocPurpose}
            onChange={(e) => setAllocPurpose(e.target.value)}
            placeholder="Descrição transparente da alocação..."
            className="w-full rounded-lg border border-line-strong px-3 py-2 text-xs"
          />

          <div className="flex items-center gap-2 text-[11px] text-faint">
            <ShieldCheck className="h-4 w-4 text-success shrink-0" />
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
            className="w-full rounded-lg bg-ink px-4 py-2.5 text-xs font-semibold text-white hover:bg-ink"
          >
            {allocType === 'destaque'
              ? 'Ativar Destaque Patrocinado'
              : 'Reservar Saldo para Campanha'}
          </button>
        </div>
      </div>

      {/* Segregated Ledger */}
      <div className="rounded-xl border border-line bg-white p-5">
        <h3 className="text-sm font-bold text-ink mb-3">
          Extrato Auditável da Carteira de Campanhas Mansory
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-faint">
                <th className="py-2 pr-3 font-semibold">Finalidade</th>
                <th className="py-2 px-3 font-semibold">Bruto</th>
                <th className="py-2 px-3 font-semibold">Tarifa Mansory</th>
                <th className="py-2 px-3 font-semibold">Líquido Segregado</th>
                <th className="py-2 pl-3 font-semibold">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {storeWalletTxs.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 pr-3 font-medium text-ink">{tx.purpose}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums">
                    {formatBRL(tx.grossAmountBrl)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-faint">
                    {formatBRL(tx.feeBrl)}
                  </td>
                  <td
                    className={`py-2.5 px-3 font-mono font-bold tabular-nums ${
                      tx.netRewardsAmountBrl >= 0 ? 'text-success' : 'text-muted'
                    }`}
                  >
                    {tx.netRewardsAmountBrl >= 0
                      ? `+${formatBRL(tx.netRewardsAmountBrl)}`
                      : formatBRL(tx.netRewardsAmountBrl)}
                  </td>
                  <td className="py-2.5 pl-3 text-faint">{formatDateTimeBR(tx.createdAt)}</td>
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
  const { state, activeSellerStore, activeSellerPlan, inviteMatchedCreator } = useCreatorRewardsStore();
  const storeProducts = state.products.filter((p) => p.storeId === activeSellerStore.id);
  const [productId, setProductId] = useState(storeProducts[0]?.id || '');

  const selectedProduct = storeProducts.find((p) => p.id === productId) || storeProducts[0];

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
      <div className="rounded-xl border border-line bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand" />
            <h2 className="text-base font-bold text-ink">
              Conexão Automática com Criadores — Recomendação por Campanha
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Pontuação automática considerando categoria, Pontuação do Criador, histórico de vendas,
            qualidade dos vídeos, ferramentas de IA, transmissões ao vivo, cumprimento e
            disponibilidade para amostras.
          </p>
        </div>

        <div className="min-w-[260px]">
          <label className="mb-1 block text-xs font-medium text-faint">
            Campanha / Produto alvo
          </label>
          <select aria-label="Campanha / Produto alvo"
            value={selectedProduct?.id || ''}
            onChange={(e) => setProductId(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-xs font-semibold text-ink"
          >
            {storeProducts.map((p) => (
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
              className="rounded-xl border border-line bg-white p-5 flex flex-col justify-between space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CreatorScoreEmblem levelId={level.id} size="md" />
                  <div>
                    <h3 className="text-sm font-bold text-ink">
                      {creator.name}{' '}
                      <span className="font-normal text-faint">· {creator.tiktokHandle}</span>
                    </h3>
                    <p className="text-xs text-muted">
                      Pontuação:{' '}
                      <strong className="font-mono text-ink">{score}</strong> ({level.name}) ·{' '}
                      {creator.niches.slice(0, 2).join(', ')}
                    </p>
                    <p className="text-[11px] text-faint mt-0.5">
                      {creator.aiTools.slice(0, 3).join(', ')} ·{' '}
                      {creator.hasLiveHistory
                        ? `${creator.liveCount} transmissões`
                        : 'Foco vídeo IA'}{' '}
                      · Vendas {formatBRL(creator.gmvTotalBrl)}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-mono text-lg font-bold text-brand-strong tabular-nums">
                    {matchPct}%
                  </p>
                  <p className="text-[11px] font-semibold text-success">{badgeLabel}</p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-subtle pt-3 text-xs">
                <span className="text-faint">
                  Cumprimento {creator.campaignCompliancePct}% ·{' '}
                  {creator.availableForSamples ? 'Aceita amostras' : 'Sem amostra'}
                </span>

                {isDiamanteEarlyLock ? (
                  <span className="text-[11px] font-semibold text-warning">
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
                        ? 'bg-success-soft text-success border border-success/25'
                        : 'bg-ink text-white hover:bg-ink'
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
      <div className="rounded-xl border border-line bg-white p-5">
        <div className="flex items-center gap-2 mb-3">
          <Users className="h-4 w-4 text-muted" />
          <h3 className="text-sm font-bold text-ink">
            Convites de Recrutamento Enviados ({state.creatorInvites.length})
          </h3>
        </div>
        <div className="divide-y divide-subtle text-xs">
          {state.creatorInvites.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span>
                <strong>{inv.creatorName}</strong> · {inv.productName}
              </span>
              <span className="font-mono text-brand-strong font-semibold">
                {inv.matchScorePct}% compatibilidade · {inv.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
