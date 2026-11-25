import { useState } from 'react';
import { Briefcase, DollarSign, Layers, ShieldCheck, Store } from 'lucide-react';
import { SellerPlanId } from '../../state/types.ts';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateTimeBR } from '../../lib/format.ts';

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
      {/* Top Separation Banner: Segregated Rewards vs Agency Revenue */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-indigo-900">
            <span>Receita Total Mansory (Modelo Híbrido C)</span>
            <DollarSign className="h-4 w-4 text-indigo-700" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-indigo-950">
            {formatBRL(totalAgencyFreeRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-indigo-800">
            Assinaturas + Comissão de Agência + Serviços + Tarifas + Patrocinados
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>Fundo Segregado dos Criadores (Carteira de Campanhas)</span>
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-950">
            {formatBRL(state.campaignWalletBalanceBrl + state.campaignWalletReservedBrl)}
          </p>
          <p className="mt-1 text-[11px] text-emerald-800">
            Dinheiro dos lojistas reservado para criadores — nunca misturado à receita livre da agência.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Receita Mensal Simulada de Assinaturas</span>
            <Layers className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatBRL(simulatedMrr)}
            <span className="text-xs font-normal text-slate-500">/mês</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {cohort.starterStores +
              cohort.standardStores +
              cohort.proStores +
              cohort.enterpriseStores}{' '}
            lojas ativas na simulação
          </p>
        </div>
      </div>

      {/* 5 Revenue Streams Breakdown */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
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
            <div key={item.label} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-slate-500">{item.label}</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900">
                {formatBRL(item.val)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* MRR Simulator + Growth Service Fee Entry */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">
            Simulador de Receita Recorrente Mensal
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-slate-500">Inicial (R$ 0)</label>
              <input
                type="number"
                min={0}
                value={cohort.starterStores}
                onChange={(e) =>
                  setCohort((p) => ({ ...p, starterStores: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-500">Padrão (R$ 297)</label>
              <input
                type="number"
                min={0}
                value={cohort.standardStores}
                onChange={(e) =>
                  setCohort((p) => ({ ...p, standardStores: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-500">Profissional (R$ 797)</label>
              <input
                type="number"
                min={0}
                value={cohort.proStores}
                onChange={(e) => setCohort((p) => ({ ...p, proStores: Number(e.target.value) }))}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-500">Empresarial (un.)</label>
              <input
                type="number"
                min={0}
                value={cohort.enterpriseStores}
                onChange={(e) =>
                  setCohort((p) => ({ ...p, enterpriseStores: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
            <span className="text-slate-600">
              Receita mensal projetada:{' '}
              <strong className="font-mono text-indigo-700">{formatBRL(simulatedMrr)}/mês</strong>
            </span>
            <button
              type="button"
              onClick={() => updateMrrCohort(cohort)}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800"
            >
              Salvar Simulação
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Faturar Taxa de Gestão e Serviço de Crescimento
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <input
              type="number"
              min={50}
              value={serviceFeeAmount}
              onChange={(e) => setServiceFeeAmount(e.target.value)}
              placeholder="Valor (R$)"
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              type="text"
              value={serviceFeeDesc}
              onChange={(e) => setServiceFeeDesc(e.target.value)}
              placeholder="Escopo (transmissões ao vivo, afiliados, vendas)"
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <button
            type="button"
            onClick={() => recordGrowthServiceFee(Number(serviceFeeAmount), serviceFeeDesc)}
            className="rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
          >
            Registrar Receita de Serviço Mansory
          </button>
        </div>
      </div>

      {/* Store Governance: Plans, Partner Agency Commission Split & Sponsored Flag */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Store className="h-4 w-4 text-slate-700" />
          <h3 className="text-sm font-bold text-slate-900">
            Governança das Lojas, Planos e Divisão de Comissão de Agência (Acordada)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Loja / Categoria</th>
                <th className="py-2 px-3 font-semibold">Plano</th>
                <th className="py-2 px-3 font-semibold">Orgânico</th>
                <th className="py-2 px-3 font-semibold">Divisão (Criador + Mansory)</th>
                <th className="py-2 pl-3 font-semibold">Destaque Patrocinado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.stores.map((st) => (
                <tr key={st.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-bold text-slate-900">{st.name}</p>
                    <p className="text-slate-500">{st.category}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      value={st.planId}
                      onChange={(e) => changeSellerPlan(st.id, e.target.value as SellerPlanId)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
                    >
                      {state.sellerPlans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name.replace(/^Mans[oa]ry\s+/i, '')}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700">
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
                        className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center"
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
                          ? 'bg-amber-100 text-amber-800'
                          : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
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
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Razão de Receita da Agência Mansory
        </h3>
        <div className="divide-y divide-slate-100 text-xs">
          {state.agencyRevenueLedger.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-semibold text-slate-900">
                  {formatSourceLabel(entry.source)} ·{' '}
                  <span className="font-normal text-slate-600">{entry.description}</span>
                </p>
                <p className="text-[11px] text-slate-400">{formatDateTimeBR(entry.createdAt)}</p>
              </div>
              <span className="font-mono font-bold tabular-nums text-indigo-700">
                +{formatBRL(entry.amountBrl)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
