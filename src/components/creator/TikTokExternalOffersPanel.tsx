import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Gift,
  ShieldCheck,
  Ticket,
  Truck,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateBR, formatDateTimeBR, safeHttpHref } from '../../lib/format.ts';
import {
  formatCollaborationModePtBr,
  formatTikTokStatusPtBr,
} from '../../lib/tiktokExternal.ts';
import { getDashboardImageObjectPosition } from '../../lib/dashboardMedia.ts';
import { EmptyState, StatusText } from '../ui/MansoryUI.tsx';

export type CreatorOfficialSubTab = 'samples' | 'coupons';

const SAMPLE_STATUS_LABEL: Record<string, string> = {
  amostra_solicitada: 'Amostra solicitada no TikTok Shop',
  amostra_aprovada: 'Amostra aprovada pelo Lojista',
  amostra_recusada: 'Solicitação recusada pelo Lojista',
  aguardando_envio: 'Pedido aguardando envio',
  enviada: 'Pedido enviado',
  concluida: 'Entregue / Concluída',
};

export function TikTokExternalOffersPanel({
  initialTab = 'samples',
}: {
  initialTab?: CreatorOfficialSubTab;
}) {
  const { state, activeCreator } = useCreatorRewardsStore();
  const [subTab, setSubTab] = useState<CreatorOfficialSubTab>(initialTab);
  const [acceptedSampleIds, setAcceptedSampleIds] = useState<Record<string, boolean>>({});

  const visibleSamples = state.sampleCampaigns.filter((c) => c.creatorVisible);
  const visibleCoupons = state.officialCoupons.filter((c) => c.creatorVisible);

  function handleAcceptSampleCampaign(campaignId: string) {
    setAcceptedSampleIds((prev) => ({ ...prev, [campaignId]: true }));
  }

  return (
    <div className="space-y-5">
      {/* Transparency Banner */}
      <div className="rounded-xl border border-[#EEDCFA] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#70219A]">
              <ShieldCheck className="h-4 w-4 text-[#A82BEF]" />
              Operações Oficiais TikTok Shop
            </div>
            <h2 className="text-base font-bold text-[#111111]">
              Amostras Grátis e Cupons Oficiais das Lojas
            </h2>
            <p className="text-xs text-[#4A4B57] max-w-3xl">
              Aceite participar das campanhas de amostras grátis para receber o link oficial da
              colaboração no <strong className="text-[#111111]">TikTok Shop</strong> e consultar os
              cupons ativos cadastrados pelos lojistas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F8F2FC] border border-[#EEDCFA] p-1 shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('samples')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                subTab === 'samples'
                  ? 'bg-white text-[#70219A] shadow-xs'
                  : 'text-[#4A4B57] hover:text-[#111111]'
              }`}
            >
              <Gift className="h-3.5 w-3.5 text-[#A82BEF]" />
              Amostras Grátis ({visibleSamples.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('coupons')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                subTab === 'coupons'
                  ? 'bg-white text-[#70219A] shadow-xs'
                  : 'text-[#4A4B57] hover:text-[#111111]'
              }`}
            >
              <Ticket className="h-3.5 w-3.5 text-[#A82BEF]" />
              Cupons Oficiais ({visibleCoupons.length})
            </button>
          </div>
        </div>
      </div>

      {/* 1. OFFICIAL FREE SAMPLES */}
      {subTab === 'samples' && (
        <div className="space-y-4">
          {visibleSamples.length === 0 ? (
            <EmptyState
              title="Nenhuma campanha oficial de Amostras Grátis disponível no momento"
              description="Assim que um lojista habilitar Amostras Grátis no TikTok Shop e vincular o link oficial, a oferta aparecerá aqui."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visibleSamples.map((camp) => {
                const hasOfficialLink = Boolean(camp.officialLink);
                const isConfirmed =
                  camp.externalStatusConfirmed === 'Free Samples habilitado e confirmado';
                const isAccepted = Boolean(acceptedSampleIds[camp.id]);
                const myRequests = camp.requests.filter(
                  (r) =>
                    r.creatorId === activeCreator.id ||
                    r.creatorName.toLowerCase() === activeCreator.name.toLowerCase()
                );

                return (
                  <div
                    key={camp.id}
                    className="rounded-xl border border-[#EEDCFA] bg-white p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start gap-3.5">
                        <img
                          src={camp.productImageUrl}
                          alt={camp.productName}
                          className={`h-16 w-16 rounded-xl border border-[#EEDCFA] object-cover shrink-0 ${getDashboardImageObjectPosition(camp.productImageUrl)}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-[#70219A]">
                            {camp.storeName} · {formatCollaborationModePtBr(camp.collaborationMode)}
                          </p>
                          <h3 className="mt-0.5 text-base font-bold text-[#111111] leading-snug">
                            {camp.productName}
                          </h3>
                          <p className="mt-1 text-xs text-[#4A4B57] line-clamp-2">
                            {camp.productDescription}
                          </p>
                        </div>
                      </div>

                      {/* Key Commercial Metrics */}
                      <dl className="grid grid-cols-3 gap-2 rounded-lg border border-[#EEDCFA] bg-[#F8F2FC] p-3 text-xs">
                        <div>
                          <dt className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Comissão Padrão
                          </dt>
                          <dd className="mt-0.5 font-mono text-sm font-bold text-[#70219A] tabular-nums">
                            {camp.commissionPct}%
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Amostras
                          </dt>
                          <dd className="mt-0.5 font-mono text-sm font-bold text-[#111111] tabular-nums">
                            {camp.sampleQuantity} un.
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Prazo
                          </dt>
                          <dd className="mt-0.5 font-mono text-xs font-bold text-[#111111] tabular-nums">
                            {formatDateBR(camp.deadline)}
                          </dd>
                        </div>
                      </dl>

                      <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#EEDCFA] bg-[#F8F2FC]/60 p-2.5 text-[11px] sm:grid-cols-2">
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Situação na Mansory
                          </p>
                          <StatusText
                            tone={
                              camp.internalStatus === 'Disponível para solicitação no TikTok'
                                ? 'success'
                                : 'warning'
                            }
                            label={formatTikTokStatusPtBr(camp.internalStatus)}
                          />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Situação no TikTok Shop
                          </p>
                          <StatusText
                            tone={isConfirmed ? 'success' : 'neutral'}
                            label={formatTikTokStatusPtBr(camp.externalStatusConfirmed)}
                          />
                        </div>
                      </div>

                      {myRequests.length > 0 && (
                        <div className="rounded-lg border border-[#EEDCFA] bg-[#F8F2FC] p-3 text-xs space-y-1">
                          <p className="font-semibold text-[#70219A] flex items-center gap-1.5">
                            <Truck className="h-3.5 w-3.5 text-[#A82BEF]" />
                            Seu acompanhamento confirmado pelo lojista
                          </p>
                          {myRequests.map((req) => (
                            <div key={req.requestId} className="text-[11px] text-[#4A4B57]">
                              <strong className="text-[#111111]">
                                {SAMPLE_STATUS_LABEL[req.status] || req.status}
                              </strong>
                              {req.externalOrderId ? ` · Pedido ${req.externalOrderId}` : ''}
                              {req.trackingRef ? ` · Rastreio ${req.trackingRef}` : ''} ·{' '}
                              {formatDateTimeBR(req.confirmedAt)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Accept Participation -> Receive Direct Official TikTok Shop Sample Link */}
                    <div className="space-y-2">
                      {hasOfficialLink ? (
                        !isAccepted ? (
                          <button
                            type="button"
                            onClick={() => handleAcceptSampleCampaign(camp.id)}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-4 py-2.5 text-xs font-bold tracking-wide text-white shadow-sm shadow-[#A82BEF]/20 hover:bg-[#70219A] transition"
                          >
                            <Gift className="h-4 w-4" />
                            ACEITAR PARTICIPAR DA CAMPANHA DE AMOSTRA
                          </button>
                        ) : (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                              Participação aceita! Abra o link abaixo para aceitar sua amostra no
                              TikTok Shop:
                            </p>
                            <a
                              href={safeHttpHref(camp.officialLink)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-4 py-2.5 text-xs font-bold tracking-wide text-white shadow-sm shadow-[#A82BEF]/20 hover:bg-[#70219A] transition"
                            >
                              ABRIR E ACEITAR AMOSTRA NO TIKTOK SHOP
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          </div>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="min-h-[44px] w-full rounded-lg bg-[#F8F2FC] px-4 py-2.5 text-xs font-semibold text-[#6E7080] cursor-not-allowed"
                        >
                          Aguardando link oficial do lojista
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. OFFICIAL TIKTOK SHOP COUPONS */}
      {subTab === 'coupons' && (
        <div className="space-y-4">
          {visibleCoupons.length === 0 ? (
            <EmptyState
              title="Nenhum cupom oficial do TikTok Shop publicado"
              description="Quando os lojistas registrarem cupons ativos na Central do Vendedor do TikTok Shop, os detalhes aparecerão aqui."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visibleCoupons.map((cpn) => {
                const confirmed =
                  cpn.externalStatusConfirmed === 'Cupom confirmado no TikTok Shop';
                return (
                  <div
                    key={cpn.id}
                    className="rounded-xl border border-[#EEDCFA] bg-white p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold text-[#70219A]">
                            {cpn.storeName}
                          </p>
                          <h3 className="mt-0.5 text-base font-bold text-[#111111]">
                            {cpn.couponName}
                          </h3>
                        </div>
                        <span className="font-mono text-sm font-bold text-[#A82BEF] tabular-nums shrink-0">
                          {cpn.discountType === 'percentual'
                            ? `${cpn.discountValue}% de desconto`
                            : `${formatBRL(cpn.discountValue)} de desconto`}
                        </span>
                      </div>

                      <dl className="space-y-1.5 text-xs text-[#4A4B57]">
                        <div className="flex justify-between">
                          <dt>Qtd. informada:</dt>
                          <dd className="font-mono tabular-nums">{cpn.availableQuantity} un.</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>Validade:</dt>
                          <dd className="font-mono tabular-nums">{formatDateBR(cpn.validUntil)}</dd>
                        </div>
                      </dl>

                      <p className="text-xs text-[#4A4B57]">
                        <span className="font-semibold text-[#111111]">Elegível:</span>{' '}
                        {cpn.eligibleProducts}
                      </p>

                      <div className="rounded-lg border border-[#EEDCFA] bg-[#F8F2FC]/60 p-2.5 text-[11px] space-y-1">
                        <StatusText
                          tone={confirmed ? 'success' : 'warning'}
                          label={formatTikTokStatusPtBr(cpn.externalStatusConfirmed)}
                        />
                        <p className="text-[#6E7080]">
                          Cupom configurado e validado diretamente na conta TikTok Shop da loja.
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
