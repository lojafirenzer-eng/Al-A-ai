import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Gift,
  Percent,
  ShieldCheck,
  Ticket,
  Truck,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateBR, formatDateTimeBR, safeHttpHref } from '../../lib/format.ts';
import { getDashboardImageObjectPosition } from '../../lib/dashboardMedia.ts';
import { EmptyState, StatusText } from '../ui/MansoryUI.tsx';

export type CreatorOfficialSubTab = 'samples' | 'commissions' | 'coupons';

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
  const { state, activeCreator, activeCreatorScore } = useCreatorRewardsStore();
  const [subTab, setSubTab] = useState<CreatorOfficialSubTab>(initialTab);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const visibleSamples = state.sampleCampaigns.filter((c) => c.creatorVisible);
  const visibleCommissions = state.commissionCampaigns.filter((c) => c.creatorVisible);
  const visibleCoupons = state.officialCoupons.filter((c) => c.creatorVisible);

  function copyRef(code: string) {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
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
              Amostras Grátis, Comissões e Cupons Oficiais das Lojas
            </h2>
            <p className="text-xs text-[#4A4B57] max-w-3xl">
              Todas as solicitações de amostra, aceites de comissão e uso de cupons oficiais
              acontecem diretamente na sua conta oficial do <strong className="text-[#111111]">TikTok Shop</strong> pelos links
              cadastrados e confirmados pelos lojistas.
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
              onClick={() => setSubTab('commissions')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                subTab === 'commissions'
                  ? 'bg-white text-[#70219A] shadow-xs'
                  : 'text-[#4A4B57] hover:text-[#111111]'
              }`}
            >
              <Percent className="h-3.5 w-3.5 text-[#A82BEF]" />
              Comissões ({visibleCommissions.length})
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

      {/* 1. OFFICIAL FREE SAMPLES (EXACT CTA: SOLICITAR AMOSTRA NO TIKTOK SHOP) */}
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
                const meetsScore = activeCreatorScore >= camp.minScoreRequired;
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
                            {camp.storeName} ·{' '}
                            {camp.collaborationMode === 'Target Collaboration'
                              ? 'Colaboração Direcionada'
                              : camp.collaborationMode === 'Open Collaboration'
                              ? 'Colaboração Aberta'
                              : camp.collaborationMode}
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
                            Comissão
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

                      {/* Requirements & Dual Status */}
                      <div className="space-y-1.5 text-xs text-[#4A4B57]">
                        <p>
                          <span className="font-semibold text-[#111111]">Requisitos:</span>{' '}
                          {camp.eligibleCreatorsScope}
                          {camp.minScoreRequired > 0
                            ? ` (Pontuação mín. ${camp.minScoreRequired} pts · sua pontuação: ${activeCreatorScore})`
                            : ''}
                        </p>
                        <p>
                          <span className="font-semibold text-[#111111]">Regras:</span> {camp.rules}
                        </p>
                        <p>
                          <span className="font-semibold text-[#111111]">Aprovação no TikTok:</span>{' '}
                          {camp.approvalMode === 'manual'
                            ? 'Aprovação manual pelo lojista no TikTok Seller Center'
                            : 'Aprovação automática configurada no TikTok Shop'}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#EEDCFA] bg-[#F8F2FC]/60 p-2.5 text-[11px] sm:grid-cols-2">
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Status Mansory
                          </p>
                          <StatusText
                            tone={
                              camp.internalStatus === 'Disponível para solicitação no TikTok'
                                ? 'success'
                                : 'warning'
                            }
                            label={camp.internalStatus}
                          />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Status TikTok Shop
                          </p>
                          <StatusText
                            tone={isConfirmed ? 'success' : 'neutral'}
                            label={camp.externalStatusConfirmed}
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
                              <strong className="text-[#111111]">{SAMPLE_STATUS_LABEL[req.status] || req.status}</strong>
                              {req.externalOrderId ? ` · Pedido ${req.externalOrderId}` : ''}
                              {req.trackingRef ? ` · Rastreio ${req.trackingRef}` : ''} ·{' '}
                              {formatDateTimeBR(req.confirmedAt)}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Official Direct Redirect Button — ZERO internal fake requests */}
                    <div className="space-y-1.5">
                      {hasOfficialLink ? (
                        <a
                          href={safeHttpHref(camp.officialLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold tracking-wide transition ${
                            meetsScore
                              ? 'bg-[#A82BEF] text-white shadow-sm shadow-[#A82BEF]/20 hover:bg-[#70219A]'
                              : 'bg-[#111111] text-white hover:bg-[#70219A]'
                          }`}
                        >
                          SOLICITAR AMOSTRA NO TIKTOK SHOP
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="min-h-[44px] w-full rounded-lg bg-[#F8F2FC] px-4 py-2.5 text-xs font-semibold text-[#6E7080] cursor-not-allowed"
                        >
                          Aguardando link oficial do lojista
                        </button>
                      )}
                      {!meetsScore && (
                        <p className="text-[11px] text-[#70219A]">
                          Atenção: o lojista recomenda Pontuação ≥ {camp.minScoreRequired} pts para
                          aprovação desta amostra.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. OFFICIAL COMMISSION COLLABORATION CAMPAIGNS */}
      {subTab === 'commissions' && (
        <div className="space-y-4">
          {visibleCommissions.length === 0 ? (
            <EmptyState
              title="Nenhuma campanha oficial de comissão publicada"
              description="Quando um lojista enviar o link oficial de uma Colaboração Direcionada ou Aberta do TikTok Shop, ela aparecerá aqui."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visibleCommissions.map((camp) => {
                const isConfirmed =
                  camp.externalStatusConfirmed === 'Colaboração ativa e comissão confirmada';
                return (
                  <div
                    key={camp.id}
                    className="rounded-xl border border-[#EEDCFA] bg-white p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold text-[#70219A]">
                            {camp.storeName} ·{' '}
                            {camp.collaborationMode === 'Target Collaboration'
                              ? 'Colaboração Direcionada'
                              : camp.collaborationMode === 'Open Collaboration'
                              ? 'Colaboração Aberta'
                              : camp.collaborationMode}
                          </p>
                          <h3 className="mt-0.5 text-base font-bold text-[#111111]">
                            {camp.campaignName}
                          </h3>
                          <p className="text-xs text-[#4A4B57] mt-0.5">{camp.productName}</p>
                        </div>
                        <div className="rounded-lg border border-[#EEDCFA] bg-[#F8F2FC] px-3 py-1.5 text-right shrink-0">
                          <p className="text-[10px] font-semibold uppercase text-[#70219A]">
                            Comissão
                          </p>
                          <p className="font-mono text-sm font-bold text-[#A82BEF] tabular-nums">
                            {camp.currentCommissionPct}% → {camp.desiredCommissionPct}%
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-[#4A4B57]">{camp.commercialRules}</p>

                      <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#EEDCFA] bg-[#F8F2FC]/60 p-3 text-[11px] sm:grid-cols-2">
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Status Mansory
                          </p>
                          <StatusText
                            tone={camp.internalStatus === 'Comissão confirmada' ? 'success' : 'warning'}
                            label={camp.internalStatus}
                          />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-[#6E7080]">
                            Status TikTok Shop
                          </p>
                          <StatusText
                            tone={isConfirmed ? 'success' : 'neutral'}
                            label={camp.externalStatusConfirmed}
                          />
                        </div>
                      </div>

                      <p className="text-[11px] text-[#6E7080] font-mono">
                        Período: {formatDateBR(camp.startDate)} → {formatDateBR(camp.endDate)}
                      </p>
                    </div>

                    {camp.officialLink ? (
                      <a
                        href={safeHttpHref(camp.officialLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors"
                      >
                        Abrir Colaboração Oficial no TikTok Shop
                        <ExternalLink className="h-3.5 w-3.5 text-[#EEDCFA]" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="min-h-[42px] w-full rounded-lg bg-[#F8F2FC] px-4 py-2 text-xs font-semibold text-[#6E7080] cursor-not-allowed"
                      >
                        Aguardando link oficial do lojista
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. OFFICIAL TIKTOK SHOP COUPONS */}
      {subTab === 'coupons' && (
        <div className="space-y-4">
          {visibleCoupons.length === 0 ? (
            <EmptyState
              title="Nenhum cupom oficial do TikTok Shop publicado"
              description="Quando os lojistas registrarem cupons ativos no TikTok Seller Center, os detalhes aparecerão aqui."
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
                        <span className="font-mono text-base font-bold text-[#A82BEF] tabular-nums shrink-0">
                          {cpn.discountType === 'percentual'
                            ? `${cpn.discountValue}% OFF`
                            : `${formatBRL(cpn.discountValue)} OFF`}
                        </span>
                      </div>

                      <dl className="space-y-1.5 text-xs text-[#4A4B57]">
                        <div className="flex justify-between">
                          <dt>Compra mínima:</dt>
                          <dd className="font-mono font-semibold text-[#111111] tabular-nums">
                            {formatBRL(cpn.minPurchaseBrl)}
                          </dd>
                        </div>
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
                          label={cpn.externalStatusConfirmed}
                        />
                        <p className="text-[#6E7080]">
                          Cupom configurado e validado diretamente na conta TikTok Shop da loja.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {cpn.couponCodeRef && (
                        <button
                          type="button"
                          onClick={() => copyRef(cpn.couponCodeRef!)}
                          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#EEDCFA] bg-[#F8F2FC] px-3 text-xs font-mono font-bold text-[#111111] hover:bg-[#EEDCFA]/60"
                        >
                          {copiedCode === cpn.couponCodeRef ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#A82BEF]" /> Código copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-[#70219A]" /> {cpn.couponCodeRef}
                            </>
                          )}
                        </button>
                      )}
                      {cpn.officialLink && (
                        <a
                          href={safeHttpHref(cpn.officialLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full bg-[#111111] px-3 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors"
                        >
                          Acessar Recurso Oficial no TikTok Shop
                          <ExternalLink className="h-3.5 w-3.5 text-[#C45BFA]" />
                        </a>
                      )}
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
