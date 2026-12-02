import { useState } from 'react';
import { Briefcase, DollarSign, Layers, ShieldCheck, Store } from 'lucide-react';
import { SellerPlanId } from '../../state/types.ts';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateTimeBR } from '../../lib/format.ts';
import { PageHeader } from '../ui/MansoryUI.tsx';

export function AdminMansaryRevenueTab() {
  const {
    state,
    changeSellerPlan,
    updateStoreAgencySplit,
    updateMrrCohort,
    recordGrowthServiceFee,
  } = useCreatorRewardsStore();

  const [cohort, setCohort] = useState(state.mrrCohort);
  const [serviceFeeAmount, setServiceFeeAmount] = useState('650');
  const [serviceFeeDesc, setServiceFeeDesc] = useState(
    'Gestão mensal de transmissões ao vivo + estratégia de vendas'
  );

  const simulatedMrr =
    cohort.starterStores * 0 +
    cohort.standardStores * 297 +
    cohort.proStores * 797 +
    cohort.enterpriseStores * cohort.enterpriseMonthlyBrl;

  const revenueBySource = {
    subscriptions: state.agencyRevenueLedger
      .filter((e) => e.source === 'Assinatura Seller')
      .reduce((s, e) => s + e.amountBrl, 0),
    agencyCommission: state.agencyRevenueLedger
      .filter((e) => e.source === 'Comissão de Agência')
      .reduce((s, e) => s + e.amountBrl, 0),
    growthServices: state.agencyRevenueLedger
      .filter((e) => e.source === 'Gestão & Crescimento')
      .reduce((s, e) => s + e.amountBrl, 0),
    rechargeFees: state.agencyRevenueLedger
      .filter((e) => e.source === 'Tarifa de Recarga')
      .reduce((s, e) => s + e.amountBrl, 0),
    sponsoredHighlights: state.agencyRevenueLedger
      .filter((e) => e.source === 'Destaque Patrocinado')
      .reduce((s, e) => s + e.amountBrl, 0),
  };

  const totalAgencyFreeRevenue =
    revenueBySource.subscriptions +
    revenueBySource.agencyCommission +
    revenueBySource.growthServices +
    revenueBySource.rechargeFees +
    revenueBySource.sponsoredHighlights;

  const formatSourceLabel = (source: string) =>
    source === 'Assinatura Seller' ? 'Assinatura de Lojista' : source;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Receita e Planos"
        description="Modelo de receita, planos das lojas e divisão de comissão."
      />
      <div role="note" className="rounded-xl border border-warning/25 bg-warning-soft px-5 py-3.5 text-sm text-ink">
        <strong className="font-semibold text-warning">Receita ainda não registrada no banco.</strong>{' '}
        Em produção os totais ficam em zero até existir esse registro. O simulador de
        assinaturas e o registro manual desta aba valem só neste navegador.
      </div>
      {/* Top Separation Banner: Segregated Rewards vs Agency Revenue */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-brand-soft bg-brand-soft/60 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-brand-strong">
            <span>Receita Total Mansory (Modelo Híbrido C)</span>
            <DollarSign className="h-4 w-4 text-brand-strong" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-brand-strong">
            {formatBRL(totalAgencyFreeRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-brand-strong">
            Assinaturas + Comissão de Agência + Serviços + Tarifas + Patrocinados
          </p>
        </div>

        <div className="rounded-xl border border-success/25 bg-success-soft/60 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-success">
            <span>Fundo Segregado dos Criadores (Carteira de Campanhas)</span>
            <ShieldCheck className="h-4 w-4 text-success" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-success">
            {formatBRL(state.campaignWalletBalanceBrl + state.campaignWalletReservedBrl)}
          </p>
          <p className="mt-1 text-[11px] text-success">
            Dinheiro dos lojistas reservado para criadores — nunca misturado à receita livre da agência.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>Receita Mensal Simulada de Assinaturas</span>
            <Layers className="h-4 w-4 text-faint" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">
            {formatBRL(simulatedMrr)}
            <span className="text-xs font-normal text-faint">/mês</span>
          </p>
          <p className="mt-1 text-[11px] text-faint">
            {cohort.starterStores +
              cohort.standardStores +
              cohort.proStores +
              cohort.enterpriseStores}{' '}
            lojas ativas na simulação
          </p>
        </div>
      </div>

      {/* 5 Revenue Streams Breakdown */}
      <div className="rounded-xl border border-line bg-white p-5">
        <h2 className="text-sm font-bold text-ink mb-3">
          5 Fontes de Receita da Mansory (Modelo Híbrido C)
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
          {[
            { label: '1. Assinaturas de Lojistas', val: revenueBySource.subscriptions },
            { label: '2. Comissão de Agência', val: revenueBySource.agencyCommission },
            { label: '3. Gestão e Crescimento', val: revenueBySource.growthServices },
            { label: '4. Tarifa sobre Recargas', val: revenueBySource.rechargeFees },
            { label: '5. Destaques Patrocinados', val: revenueBySource.sponsoredHighlights },
          ].map((item) => (
            <div key={item.label} className="rounded-lg border border-line bg-subtle p-3.5">
              <p className="text-faint">{item.label}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-ink">
                {formatBRL(item.val)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* MRR Simulator + Growth Service Fee Entry */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-5 space-y-4">
          <h3 className="text-sm font-bold text-ink">
            Simulador de Receita Recorrente Mensal
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-faint">Inicial (R$ 0)</label>
              <input aria-label="Inicial (R$ 0)"
                type="number"
                min={0}
                value={cohort.starterStores}
                onChange={(e) =>
                  setCohort((p) => ({ ...p, starterStores: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Padrão (R$ 297)</label>
              <input aria-label="Padrão (R$ 297)"
                type="number"
                min={0}
                value={cohort.standardStores}
                onChange={(e) =>
                  setCohort((p) => ({ ...p, standardStores: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Profissional (R$ 797)</label>
              <input aria-label="Profissional (R$ 797)"
                type="number"
                min={0}
                value={cohort.proStores}
                onChange={(e) => setCohort((p) => ({ ...p, proStores: Number(e.target.value) }))}
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-faint">Empresarial (un.)</label>
              <input aria-label="Empresarial (un.)"
                type="number"
                min={0}
                value={cohort.enterpriseStores}
                onChange={(e) =>
                  setCohort((p) => ({ ...p, enterpriseStores: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-3 text-xs">
            <span className="text-muted">
              Receita mensal projetada:{' '}
              <strong className="font-mono text-brand-strong">{formatBRL(simulatedMrr)}/mês</strong>
            </span>
            <button
              type="button"
              onClick={() => updateMrrCohort(cohort)}
              className="rounded-lg bg-ink px-4 py-2 font-semibold text-white hover:bg-ink"
            >
              Salvar Simulação
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-brand" />
            <h3 className="text-sm font-bold text-ink">
              Faturar Taxa de Gestão e Serviço de Crescimento
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <input aria-label="Valor (R$)"
              type="number"
              min={50}
              value={serviceFeeAmount}
              onChange={(e) => setServiceFeeAmount(e.target.value)}
              placeholder="Valor (R$)"
              className="rounded-lg border border-line-strong px-3 py-2 font-mono"
            />
            <input aria-label="Escopo (transmissões ao vivo, afiliados, vendas)"
              type="text"
              value={serviceFeeDesc}
              onChange={(e) => setServiceFeeDesc(e.target.value)}
              placeholder="Escopo (transmissões ao vivo, afiliados, vendas)"
              className="sm:col-span-2 rounded-lg border border-line-strong px-3 py-2"
            />
          </div>
          <button
            type="button"
            onClick={() => recordGrowthServiceFee(Number(serviceFeeAmount), serviceFeeDesc)}
            className="rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
          >
            Registrar Receita de Serviço Mansory
          </button>
        </div>
      </div>

      {/* Store Governance: Plans, Partner Agency Commission Split & Sponsored Flag */}
      <div className="rounded-xl border border-line bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Store className="h-4 w-4 text-muted" />
          <h3 className="text-sm font-bold text-ink">
            Governança das Lojas, Planos e Divisão de Comissão de Agência (Acordada)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-faint">
                <th className="py-2 pr-3 font-semibold">Loja / Categoria</th>
                <th className="py-2 px-3 font-semibold">Plano</th>
                <th className="py-2 px-3 font-semibold">Orgânico</th>
                <th className="py-2 px-3 font-semibold">Divisão (Criador + Mansory)</th>
                <th className="py-2 pl-3 font-semibold">Destaque Patrocinado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {state.stores.map((st) => (
                <tr key={st.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-bold text-ink">{st.name}</p>
                    <p className="text-faint">{st.category}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      value={st.planId}
                      onChange={(e) => changeSellerPlan(st.id, e.target.value as SellerPlanId)}
                      className="rounded border border-line-strong bg-white px-2.5 py-1 text-xs font-medium"
                    >
                      {state.sellerPlans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name.replace(/^Mans[oa]ry\s+/i, '')}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 font-mono font-semibold text-success">
                    {st.organicScore}/100
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5 font-mono">
                      <span>{st.creatorNetCommissionPct}% Criador +</span>
                      <input
                        type="number"
                        min={0}
                        max={15}
                        value={st.agencyFeePct}
                        onChange={(e) =>
                          updateStoreAgencySplit(
                            st.id,
                            st.creatorNetCommissionPct,
                            Number(e.target.value),
                            st.isSponsoredHighlight
                          )
                        }
                        className="w-14 rounded border border-line-strong px-1.5 py-0.5 text-center"
                      />
                      <span>% Mansory</span>
                    </div>
                  </td>
                  <td className="py-2.5 pl-3">
                    <button
                      type="button"
                      onClick={() =>
                        updateStoreAgencySplit(
                          st.id,
                          st.creatorNetCommissionPct,
                          st.agencyFeePct,
                          !st.isSponsoredHighlight
                        )
                      }
                      className={`rounded px-2.5 py-1 font-semibold ${
                        st.isSponsoredHighlight
                          ? 'bg-warning-soft text-warning'
                          : 'border border-line text-muted hover:bg-subtle'
                      }`}
                    >
                      {st.isSponsoredHighlight ? 'Patrocinado Ativo' : 'Ativar Patrocínio'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Agency Revenue Ledger */}
      <div className="rounded-xl border border-line bg-white p-5">
        <h3 className="text-sm font-bold text-ink mb-3">
          Razão de Receita da Agência Mansory
        </h3>
        <div className="divide-y divide-subtle text-xs">
          {state.agencyRevenueLedger.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-semibold text-ink">
                  {formatSourceLabel(entry.source)} ·{' '}
                  <span className="font-normal text-muted">{entry.description}</span>
                </p>
                <p className="text-[11px] text-faint">{formatDateTimeBR(entry.createdAt)}</p>
              </div>
              <span className="font-mono font-bold tabular-nums text-brand-strong">
                +{formatBRL(entry.amountBrl)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
