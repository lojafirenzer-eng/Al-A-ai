import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Gift,
  ListChecks,
  Plus,
  ShieldCheck,
  Ticket,
  Truck,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { getDashboardImageObjectPosition } from '../../lib/dashboardMedia.ts';
import {
  OfficialCouponExternalStatusConfirmed,
  OfficialCouponInternalStatus,
  OfficialTikTokCoupon,
  SampleCampaignExternalStatusConfirmed,
  SampleCampaignInternalStatus,
  SampleRequestTrackingStatus,
  SampleTikTokCampaign,
} from '../../state/types.ts';
import {
  COUPON_GUIDED_STEPS,
  formatCollaborationModePtBr,
  formatTikTokStatusPtBr,
  SAMPLE_GUIDED_STEPS,
  TIKTOK_AFFILIATE_CENTER_URL,
  TIKTOK_SELLER_CENTER_URL,
} from '../../lib/tiktokExternal.ts';
import { formatBRL, formatDateBR, formatDateTimeBR, safeHttpHref } from '../../lib/format.ts';
import { DetailDrawer, EmptyState, StatusText } from '../ui/MansoryUI.tsx';

export type SellerExternalSection = 'coupons' | 'samples';

const SAMPLE_REQUEST_STATUS_OPTIONS: Array<{
  value: SampleRequestTrackingStatus;
  label: string;
}> = [
  { value: 'amostra_solicitada', label: 'Amostra solicitada' },
  { value: 'amostra_aprovada', label: 'Amostra aprovada' },
  { value: 'amostra_recusada', label: 'Amostra recusada' },
  { value: 'aguardando_envio', label: 'Pedido aguardando envio' },
  { value: 'enviada', label: 'Pedido enviado' },
  { value: 'concluida', label: 'Entregue / Concluída' },
];

interface TikTokExternalCampaignsPanelProps {
  initialSection?: SellerExternalSection;
}

function defaultFutureDate(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function TikTokExternalCampaignsPanel({
  initialSection = 'coupons',
}: TikTokExternalCampaignsPanelProps) {
  const {
    state,
    activeSellerStore,
    createOfficialTikTokCoupon,
    updateOfficialTikTokCoupon,
    createSampleTikTokCampaign,
    updateSampleTikTokCampaign,
    recordSampleTikTokRequest,
  } = useCreatorRewardsStore();

  const [section, setSection] = useState<SellerExternalSection>(initialSection);
  const [busy, setBusy] = useState(false);

  // Optional product name suggestions from existing store catalog (if any)
  const sellerProducts = useMemo(() => {
    const byStore = state.products.filter((p) => p.storeId === activeSellerStore.id);
    return byStore.length > 0 ? byStore : state.products;
  }, [state.products, activeSellerStore.id]);

  // --- OFFICIAL COUPON FORM STATE ---
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [cpnName, setCpnName] = useState('');
  const [cpnProducts, setCpnProducts] = useState('');
  const [cpnType, setCpnType] = useState<'percentual' | 'valor_fixo'>('valor_fixo');
  const [cpnValue, setCpnValue] = useState('15');
  const [cpnQty, setCpnQty] = useState('100');
  const [cpnValidUntil, setCpnValidUntil] = useState(defaultFutureDate(21));
  const [cpnConfirmed, setCpnConfirmed] = useState(false);
  const [cpnEvidence, setCpnEvidence] = useState('');

  // Official coupon drawer state
  const [selectedCoupon, setSelectedCoupon] = useState<OfficialTikTokCoupon | null>(null);
  const [editCpnInternal, setEditCpnInternal] = useState<OfficialCouponInternalStatus>(
    'Aguardando configuração no TikTok'
  );
  const [editCpnExternal, setEditCpnExternal] = useState<OfficialCouponExternalStatusConfirmed>(
    'Não confirmado no TikTok'
  );
  const [editCpnConfirmedBy, setEditCpnConfirmedBy] = useState('');
  const [editCpnEvidence, setEditCpnEvidence] = useState('');

  // --- OFFICIAL SAMPLE FORM STATE ---
  const [showSampleForm, setShowSampleForm] = useState(false);
  const [smpProductName, setSmpProductName] = useState('');
  const [smpQty, setSmpQty] = useState('20');
  const [smpMinScore, setSmpMinScore] = useState('0');
  const [smpDeadline, setSmpDeadline] = useState(defaultFutureDate(21));
  const [smpCollabMode, setSmpCollabMode] = useState<'Open Collaboration' | 'Target Collaboration'>(
    'Open Collaboration'
  );
  const [smpLink, setSmpLink] = useState('');
  const [smpConfirmed, setSmpConfirmed] = useState(false);
  const [smpEvidence, setSmpEvidence] = useState('');

  // Sample campaign drawer + request tracking
  const [selectedSample, setSelectedSample] = useState<SampleTikTokCampaign | null>(null);
  const [editSmpLink, setEditSmpLink] = useState('');
  const [editSmpInternal, setEditSmpInternal] = useState<SampleCampaignInternalStatus>(
    'Aguardando configuração no TikTok'
  );
  const [editSmpExternal, setEditSmpExternal] = useState<SampleCampaignExternalStatusConfirmed>(
    'Não configurado no TikTok'
  );
  const [editSmpConfirmedBy, setEditSmpConfirmedBy] = useState('');
  const [editSmpEvidence, setEditSmpEvidence] = useState('');

  // Sample Request Tracking form
  const [reqEditId, setReqEditId] = useState<string | undefined>(undefined);
  const [reqCreatorId, setReqCreatorId] = useState(state.creators[0]?.id || '');
  const [reqCreatorName, setReqCreatorName] = useState(state.creators[0]?.name || '');
  const [reqOrderId, setReqOrderId] = useState('');
  const [reqStatus, setReqStatus] = useState<SampleRequestTrackingStatus>('amostra_solicitada');
  const [reqTracking, setReqTracking] = useState('');
  const [reqConfirmedBy, setReqConfirmedBy] = useState('');
  const [reqEvidence, setReqEvidence] = useState('');

  // Keep drawers synchronized with live state updates
  const liveSelectedCoupon = selectedCoupon
    ? state.officialCoupons.find((c) => c.id === selectedCoupon.id) || selectedCoupon
    : null;
  const liveSelectedSample = selectedSample
    ? state.sampleCampaigns.find((c) => c.id === selectedSample.id) || selectedSample
    : null;

  function openCouponDrawer(cpn: OfficialTikTokCoupon) {
    setSelectedCoupon(cpn);
    setEditCpnInternal(cpn.internalStatus);
    setEditCpnExternal(cpn.externalStatusConfirmed);
    setEditCpnConfirmedBy(cpn.confirmedBy || activeSellerStore.contactName || activeSellerStore.name);
    setEditCpnEvidence(cpn.confirmationEvidence || '');
  }

  function openSampleDrawer(camp: SampleTikTokCampaign) {
    setSelectedSample(camp);
    setEditSmpLink(camp.officialLink || '');
    setEditSmpInternal(camp.internalStatus);
    setEditSmpExternal(camp.externalStatusConfirmed);
    setEditSmpConfirmedBy(
      camp.confirmedBy || activeSellerStore.contactName || activeSellerStore.name
    );
    setEditSmpEvidence(camp.confirmationEvidence || '');
    setReqEditId(undefined);
    setReqCreatorId(state.creators[0]?.id || '');
    setReqCreatorName(state.creators[0]?.name || '');
    setReqOrderId('');
    setReqStatus('amostra_solicitada');
    setReqTracking('');
    setReqConfirmedBy(activeSellerStore.contactName || activeSellerStore.name);
    setReqEvidence('');
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createOfficialTikTokCoupon({
      storeId: activeSellerStore.id,
      couponName: cpnName,
      eligibleProducts: cpnProducts,
      discountType: cpnType,
      discountValue: Number(cpnValue) || 10,
      minPurchaseBrl: 0,
      availableQuantity: Number(cpnQty) || 50,
      validUntil: cpnValidUntil,
      officialLink: '',
      couponCodeRef: '',
      externalId: '',
      confirmedInTikTok: cpnConfirmed,
      confirmationEvidence: cpnEvidence,
    });
    setBusy(false);
    if (res.ok) {
      setShowCouponForm(false);
      setCpnName('');
      setCpnProducts('');
      setCpnEvidence('');
      setCpnConfirmed(false);
    }
  }

  async function handleSaveCouponUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!liveSelectedCoupon) return;
    setBusy(true);
    const res = await updateOfficialTikTokCoupon(
      liveSelectedCoupon.id,
      {
        officialLink: liveSelectedCoupon.officialLink || '',
        internalStatus: editCpnInternal,
        externalStatusConfirmed: editCpnExternal,
        confirmedBy: editCpnConfirmedBy,
        confirmationEvidence: editCpnEvidence,
      },
      editCpnExternal === 'Cupom confirmado no TikTok Shop'
        ? 'Cupom confirmado ativo na Central do Vendedor do TikTok Shop pelo lojista'
        : `Situação do cupom atualizada pelo lojista (${formatTikTokStatusPtBr(editCpnInternal)})`
    );
    setBusy(false);
    if (res.ok) {
      setSelectedCoupon(null);
    }
  }

  async function handleCreateSample(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const matchedProd = sellerProducts.find(
      (p) => p.name.toLowerCase() === smpProductName.trim().toLowerCase()
    );
    const res = await createSampleTikTokCampaign({
      storeId: activeSellerStore.id,
      productId: matchedProd?.id,
      productName: smpProductName.trim(),
      sampleQuantity: Number(smpQty) || 10,
      eligibleCreatorsScope: 'Todos os criadores',
      minScoreRequired: Number(smpMinScore) || 0,
      deadline: smpDeadline,
      rules: '',
      collaborationMode: smpCollabMode,
      approvalMode: 'manual',
      officialLink: smpLink,
      confirmedInTikTok: smpConfirmed,
      confirmationEvidence: smpEvidence,
    });
    setBusy(false);
    if (res.ok) {
      setShowSampleForm(false);
      setSmpProductName('');
      setSmpLink('');
      setSmpEvidence('');
      setSmpConfirmed(false);
    }
  }

  async function handleSaveSampleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!liveSelectedSample) return;
    setBusy(true);
    const res = await updateSampleTikTokCampaign(
      liveSelectedSample.id,
      {
        officialLink: editSmpLink,
        internalStatus: editSmpInternal,
        externalStatusConfirmed: editSmpExternal,
        confirmedBy: editSmpConfirmedBy,
        confirmationEvidence: editSmpEvidence,
      },
      editSmpExternal === 'Free Samples habilitado e confirmado'
        ? 'Amostras Grátis confirmadas na Central de Afiliados do TikTok Shop pelo lojista'
        : `Situação da campanha de amostras atualizada (${formatTikTokStatusPtBr(editSmpInternal)})`
    );
    setBusy(false);
    if (res.ok) {
      setSelectedSample(null);
    }
  }

  async function handleSaveSampleRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!liveSelectedSample) return;
    setBusy(true);
    const res = await recordSampleTikTokRequest(liveSelectedSample.id, {
      requestId: reqEditId,
      creatorId: reqCreatorId || 'creator-externo',
      creatorName: reqCreatorName,
      externalOrderId: reqOrderId,
      status: reqStatus,
      trackingRef: reqTracking,
      confirmedBy: reqConfirmedBy,
      evidence: reqEvidence,
    });
    setBusy(false);
    if (res.ok) {
      setReqEditId(undefined);
      setReqOrderId('');
      setReqTracking('');
      setReqEvidence('');
    }
  }

  const pendingConfigCount =
    state.officialCoupons.filter((c) => c.externalStatusConfirmed !== 'Cupom confirmado no TikTok Shop').length +
    state.sampleCampaigns.filter((c) => c.externalStatusConfirmed !== 'Free Samples habilitado e confirmado').length;

  return (
    <div className="space-y-5">
      {/* Operational Reality Governance Banner */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              Fluxo Oficial Assistido · TikTok Shop
            </div>
            <h2 className="text-base font-bold text-gray-900">
              Cupons Oficiais e Amostras Grátis
            </h2>
            <p className="text-xs text-gray-600 max-w-3xl leading-relaxed">
              Gerencie seus cupons e campanhas de Amostras Grátis com comissão padrão da loja. As
              configurações oficiais devem ser executadas na sua conta{' '}
              <strong>Central do Vendedor / Afiliados do TikTok Shop</strong> e confirmadas aqui
              pelo lojista responsável.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={TIKTOK_AFFILIATE_CENTER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50"
            >
              Central de Afiliados
              <ExternalLink className="h-3.5 w-3.5 text-gray-500" />
            </a>
            <a
              href={TIKTOK_SELLER_CENTER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-xs font-semibold text-white hover:bg-gray-800"
            >
              Central do Vendedor
              <ExternalLink className="h-3.5 w-3.5 text-emerald-400" />
            </a>
          </div>
        </div>

        {/* Sub-navigation: Coupons & Samples ONLY */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => setSection('coupons')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                section === 'coupons'
                  ? 'bg-white text-gray-900 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Ticket className="h-3.5 w-3.5 text-emerald-600" />
              Cupons Oficiais ({state.officialCoupons.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('samples')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                section === 'samples'
                  ? 'bg-white text-gray-900 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Gift className="h-3.5 w-3.5 text-emerald-600" />
              Amostras Grátis ({state.sampleCampaigns.length})
            </button>
          </div>

          {pendingConfigCount > 0 && (
            <span className="text-xs font-medium text-amber-800 font-mono tabular-nums">
              {pendingConfigCount} operação(ões) aguardando confirmação externa no TikTok Shop
            </span>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 1: OFFICIAL TIKTOK SHOP COUPONS                               */}
      {/* ===================================================================== */}
      {section === 'coupons' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Cupons Oficiais da Conta TikTok Shop
              </h3>
              <p className="text-xs text-gray-500">
                Crie e ative o cupom na Central do Vendedor do TikTok Shop e registre as condições
                abaixo para consulta dos criadores.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCouponForm((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
            >
              <Plus className="h-4 w-4" />
              {showCouponForm ? 'Fechar formulário' : 'Registrar Cupom Oficial TikTok'}
            </button>
          </div>

          {showCouponForm && (
            <form
              onSubmit={handleCreateCoupon}
              className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"
            >
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
                <strong>Transparência operacional:</strong> A Mansory não cria nem ativa cupons
                dentro da sua conta TikTok Shop. Configure primeiro na{' '}
                <strong>Central do Vendedor do TikTok Shop → Promoções → Cupons</strong> e depois
                registre os dados abaixo.
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Nome do cupom *
                  </label>
                  <input
                    type="text"
                    required
                    value={cpnName}
                    onChange={(e) => setCpnName(e.target.value)}
                    placeholder="Ex.: Cupom Lançamento R$ 15 de desconto"
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Produto(s) elegíveis *
                  </label>
                  <input
                    type="text"
                    required
                    value={cpnProducts}
                    onChange={(e) => setCpnProducts(e.target.value)}
                    placeholder="Ex.: Sérum Vitamina C 30ml e Kit Glow"
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Tipo de desconto
                  </label>
                  <select
                    value={cpnType}
                    onChange={(e) => setCpnType(e.target.value as 'percentual' | 'valor_fixo')}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="valor_fixo">Valor Fixo (R$)</option>
                    <option value="percentual">Percentual (%)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    {cpnType === 'percentual' ? 'Percentual (%)' : 'Valor (R$)'} *
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    required
                    value={cpnValue}
                    onChange={(e) => setCpnValue(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Quantidade disponível
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={cpnQty}
                    onChange={(e) => setCpnQty(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-700">Validade *</label>
                  <input
                    type="date"
                    required
                    value={cpnValidUntil}
                    onChange={(e) => setCpnValidUntil(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-6 rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cpnConfirmed}
                      onChange={(e) => setCpnConfirmed(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-emerald-600"
                    />
                    Já criei e conferi este cupom ativo dentro da minha Central do Vendedor do TikTok Shop
                  </label>
                  {cpnConfirmed && (
                    <input
                      type="text"
                      required
                      value={cpnEvidence}
                      onChange={(e) => setCpnEvidence(e.target.value)}
                      placeholder="Evidência obrigatória: ex. Cupom ativo em Promoções na Central do Vendedor"
                      className="min-h-[40px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
                    />
                  )}
                </div>
              </div>

              <ol className="rounded-lg border border-gray-200 bg-gray-50 p-3.5 text-xs text-gray-700 list-decimal list-inside space-y-1">
                {COUPON_GUIDED_STEPS.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCouponForm(false)}
                  className="min-h-[40px] rounded-full border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] disabled:opacity-60 transition-all"
                >
                  {busy ? 'Salvando...' : 'Salvar Registro de Cupom'}
                </button>
              </div>
            </form>
          )}

          {state.officialCoupons.length === 0 ? (
            <EmptyState
              title="Nenhum cupom oficial TikTok Shop registrado"
              description="Cadastre cupons criados na sua Central do Vendedor do TikTok Shop para compartilhar as condições com os criadores."
            />
          ) : (
            <div className="space-y-3">
              {state.officialCoupons.map((cpn) => (
                <div
                  key={cpn.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-semibold text-gray-500">
                        {cpn.storeName} · Validade {formatDateBR(cpn.validUntil)} ·{' '}
                        {cpn.availableQuantity} un.
                      </p>
                      <h4 className="text-sm font-bold text-gray-900">{cpn.couponName}</h4>
                      <p className="text-xs text-gray-600">
                        Produtos elegíveis: {cpn.eligibleProducts}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-mono text-xs font-bold text-emerald-900 tabular-nums">
                        {cpn.discountType === 'percentual'
                          ? `${cpn.discountValue}% de desconto`
                          : `${formatBRL(cpn.discountValue)} de desconto`}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCouponDrawer(cpn)}
                        className="min-h-[40px] rounded-full bg-[#0F1016] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132652] transition-colors"
                      >
                        Atualizar / Confirmar
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-gray-100 bg-gray-50/70 p-3 text-xs sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-gray-500">
                        Situação Interna (Mansory)
                      </p>
                      <StatusText
                        tone={cpn.internalStatus === 'Disponível para Creators' ? 'success' : 'warning'}
                        label={formatTikTokStatusPtBr(cpn.internalStatus)}
                      />
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-gray-500">
                        Situação Externa (TikTok Shop)
                      </p>
                      <StatusText
                        tone={
                          cpn.externalStatusConfirmed === 'Cupom confirmado no TikTok Shop'
                            ? 'success'
                            : 'neutral'
                        }
                        label={formatTikTokStatusPtBr(cpn.externalStatusConfirmed)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: OFFICIAL TIKTOK SHOP FREE SAMPLES                          */}
      {/* ===================================================================== */}
      {section === 'samples' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900">
                Campanhas de Amostras Grátis no TikTok Shop
              </h3>
              <p className="text-xs text-gray-500">
                Habilite Amostras Grátis na Central de Afiliados do TikTok Shop e cole o link
                oficial da colaboração. Esse link será entregue diretamente ao criador ao aceitar
                participar da campanha de amostra.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSampleForm((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
            >
              <Plus className="h-4 w-4" />
              {showSampleForm ? 'Fechar formulário' : 'Nova Campanha de Amostras TikTok'}
            </button>
          </div>

          {showSampleForm && (
            <form
              onSubmit={handleCreateSample}
              className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Produto da amostra *
                  </label>
                  <input
                    type="text"
                    required
                    list="seller-sample-product-suggestions"
                    value={smpProductName}
                    onChange={(e) => setSmpProductName(e.target.value)}
                    placeholder="Ex.: Sérum Facial Vitamina C 30ml"
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
                  />
                  {sellerProducts.length > 0 && (
                    <datalist id="seller-sample-product-suggestions">
                      {sellerProducts.map((p) => (
                        <option key={p.id} value={p.name} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Qtd. Amostras *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={smpQty}
                    onChange={(e) => setSmpQty(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Pontuação mín.</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={smpMinScore}
                    onChange={(e) => setSmpMinScore(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Prazo *</label>
                  <input
                    type="date"
                    required
                    value={smpDeadline}
                    onChange={(e) => setSmpDeadline(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Modalidade no TikTok Shop
                  </label>
                  <select
                    value={smpCollabMode}
                    onChange={(e) =>
                      setSmpCollabMode(
                        e.target.value as 'Open Collaboration' | 'Target Collaboration'
                      )
                    }
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Open Collaboration">Colaboração Aberta</option>
                    <option value="Target Collaboration">Colaboração Direcionada</option>
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Link oficial da colaboração com Amostras Grátis habilitadas no TikTok Shop *
                  </label>
                  <input
                    type="url"
                    required
                    value={smpLink}
                    onChange={(e) => setSmpLink(e.target.value)}
                    placeholder="https://shop.tiktok.com/view/product/..."
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                  <p className="mt-1 text-[11px] text-gray-500">
                    Este link será entregue ao criador assim que ele aceitar participar da campanha,
                    com um botão direto para abrir e aceitar a amostra no TikTok Shop.
                  </p>
                </div>

                <div className="sm:col-span-6 rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smpConfirmed}
                      onChange={(e) => setSmpConfirmed(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-emerald-600"
                    />
                    Já habilitei Amostras Grátis na Central de Afiliados do TikTok Shop e conferi o link acima
                  </label>
                  {smpConfirmed && (
                    <input
                      type="text"
                      required
                      value={smpEvidence}
                      onChange={(e) => setSmpEvidence(e.target.value)}
                      placeholder="Evidência obrigatória: ex. Amostras Grátis 20 un. habilitadas em Colaboração Aberta"
                      className="min-h-[40px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
                    />
                  )}
                </div>
              </div>

              {/* Guided Free Samples Checklist */}
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2">
                <p className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                  <ListChecks className="h-4 w-4 text-emerald-700" />
                  Passo a passo de Amostras Grátis no TikTok Shop ({SAMPLE_GUIDED_STEPS.length} etapas)
                </p>
                <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs text-gray-700 list-decimal list-inside">
                  {SAMPLE_GUIDED_STEPS.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSampleForm(false)}
                  className="min-h-[40px] rounded-full border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] disabled:opacity-60 transition-all"
                >
                  {busy ? 'Salvando...' : 'Salvar Campanha de Amostras'}
                </button>
              </div>
            </form>
          )}

          {state.sampleCampaigns.length === 0 ? (
            <EmptyState
              title="Nenhuma campanha oficial de Amostras Grátis registrada"
              description="Crie sua campanha de amostras, habilite Amostras Grátis no TikTok Shop e cole o link oficial para liberar o botão direto aos criadores."
            />
          ) : (
            <div className="space-y-3">
              {state.sampleCampaigns.map((camp) => (
                <div
                  key={camp.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3 min-w-0">
                      <img
                        src={camp.productImageUrl}
                        alt={camp.productName}
                        className={`h-14 w-14 rounded-lg border border-gray-200 object-cover shrink-0 ${getDashboardImageObjectPosition(camp.productImageUrl)}`}
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-semibold text-gray-500">
                          {camp.storeName} · {formatCollaborationModePtBr(camp.collaborationMode)}
                        </p>
                        <h4 className="text-sm font-bold text-gray-900">{camp.productName}</h4>
                        <p className="text-xs text-gray-600 font-mono">
                          {camp.sampleQuantity} amostras · Comissão padrão {camp.commissionPct}% ·
                          Prazo {formatDateBR(camp.deadline)} · {camp.requests.length} pedido(s)
                          acompanhado(s)
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openSampleDrawer(camp)}
                      className="min-h-[40px] rounded-lg bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white hover:bg-gray-800 shrink-0"
                    >
                      Gerenciar & Pedidos ({camp.requests.length})
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-gray-100 bg-gray-50/70 p-3 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-gray-500">
                        Situação Interna (Mansory)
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
                      <p className="text-[10px] font-semibold uppercase text-gray-500">
                        Situação Externa (TikTok Shop)
                      </p>
                      <StatusText
                        tone={
                          camp.externalStatusConfirmed === 'Free Samples habilitado e confirmado'
                            ? 'success'
                            : 'neutral'
                        }
                        label={formatTikTokStatusPtBr(camp.externalStatusConfirmed)}
                      />
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-gray-500">
                        Link Oficial das Amostras Grátis
                      </p>
                      {camp.officialLink ? (
                        <a
                          href={safeHttpHref(camp.officialLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                        >
                          Abrir link oficial <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-amber-700 font-medium">Aguardando link oficial</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* DRAWER 1: OFFICIAL COUPON UPDATE & CONFIRMATION                       */}
      {/* ===================================================================== */}
      <DetailDrawer
        open={Boolean(liveSelectedCoupon)}
        onClose={() => setSelectedCoupon(null)}
        title={liveSelectedCoupon?.couponName || 'Atualizar Cupom Oficial'}
        subtitle={liveSelectedCoupon?.storeName}
      >
        {liveSelectedCoupon && (
          <form onSubmit={handleSaveCouponUpdate} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-800">
                Situação Interna (Mansory)
              </label>
              <select
                value={editCpnInternal}
                onChange={(e) =>
                  setEditCpnInternal(e.target.value as OfficialCouponInternalStatus)
                }
                className="min-h-[42px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
              >
                {(
                  [
                    'Rascunho',
                    'Aguardando configuração no TikTok',
                    'Disponível para Creators',
                    'Expirado',
                    'Cancelado',
                    'Erro de validação',
                  ] as OfficialCouponInternalStatus[]
                ).map((st) => (
                  <option key={st} value={st}>
                    {formatTikTokStatusPtBr(st)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-800">
                Situação Externa Confirmada (TikTok Shop)
              </label>
              <select
                value={editCpnExternal}
                onChange={(e) =>
                  setEditCpnExternal(e.target.value as OfficialCouponExternalStatusConfirmed)
                }
                className="min-h-[42px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
              >
                {(
                  [
                    'Não confirmado no TikTok',
                    'Cupom confirmado no TikTok Shop',
                    'Expirado no TikTok',
                    'Cancelado no TikTok',
                    'Divergência detectada',
                  ] as OfficialCouponExternalStatusConfirmed[]
                ).map((st) => (
                  <option key={st} value={st}>
                    {formatTikTokStatusPtBr(st)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-800">
                Responsável pela conferência *
              </label>
              <input
                type="text"
                required
                value={editCpnConfirmedBy}
                onChange={(e) => setEditCpnConfirmedBy(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-gray-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-800">
                Evidência / Observação da conferência
              </label>
              <textarea
                rows={2}
                value={editCpnEvidence}
                onChange={(e) => setEditCpnEvidence(e.target.value)}
                placeholder="Ex.: Cupom conferido e ativo em Promoções na Central do Vendedor."
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] w-full rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] disabled:opacity-60 transition-all"
            >
              {busy ? 'Salvando...' : 'Salvar Atualização do Cupom'}
            </button>
          </form>
        )}
      </DetailDrawer>

      {/* ===================================================================== */}
      {/* DRAWER 2: FREE SAMPLES CAMPAIGN + REQUEST TRACKING                    */}
      {/* ===================================================================== */}
      <DetailDrawer
        open={Boolean(liveSelectedSample)}
        onClose={() => setSelectedSample(null)}
        title={liveSelectedSample?.productName || 'Gerenciar Amostras TikTok Shop'}
        subtitle={
          liveSelectedSample
            ? `${liveSelectedSample.storeName} · ${formatCollaborationModePtBr(liveSelectedSample.collaborationMode)}`
            : undefined
        }
      >
        {liveSelectedSample && (
          <div className="space-y-6">
            {/* Part A: Campaign Status & Official Link */}
            <form
              onSubmit={handleSaveSampleUpdate}
              className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4"
            >
              <h4 className="text-xs font-bold uppercase tracking-wide text-gray-800 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                1. Configuração de Amostras Grátis no TikTok Shop
              </h4>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">
                  Link oficial da colaboração com Amostras Grátis habilitadas no TikTok Shop
                </label>
                <input
                  type="url"
                  value={editSmpLink}
                  onChange={(e) => setEditSmpLink(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Situação Interna (Mansory)
                  </label>
                  <select
                    value={editSmpInternal}
                    onChange={(e) =>
                      setEditSmpInternal(e.target.value as SampleCampaignInternalStatus)
                    }
                    className="min-h-[40px] w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {(
                      [
                        'Rascunho',
                        'Aguardando configuração no TikTok',
                        'Link recebido',
                        'Disponível para solicitação no TikTok',
                        'Encerrada',
                        'Cancelada',
                        'Erro de validação',
                      ] as SampleCampaignInternalStatus[]
                    ).map((st) => (
                      <option key={st} value={st}>
                        {formatTikTokStatusPtBr(st)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Situação Externa (TikTok Shop)
                  </label>
                  <select
                    value={editSmpExternal}
                    onChange={(e) =>
                      setEditSmpExternal(e.target.value as SampleCampaignExternalStatusConfirmed)
                    }
                    className="min-h-[40px] w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {(
                      [
                        'Não configurado no TikTok',
                        'Free Samples habilitado e confirmado',
                        'Esgotada no TikTok',
                        'Cancelada no TikTok',
                        'Divergência detectada',
                      ] as SampleCampaignExternalStatusConfirmed[]
                    ).map((st) => (
                      <option key={st} value={st}>
                        {formatTikTokStatusPtBr(st)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={editSmpConfirmedBy}
                  onChange={(e) => setEditSmpConfirmedBy(e.target.value)}
                  placeholder="Responsável (Lojista)"
                  className="min-h-[38px] rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={editSmpEvidence}
                  onChange={(e) => setEditSmpEvidence(e.target.value)}
                  placeholder="Evidência / Observação no TikTok Shop"
                  className="min-h-[38px] rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] w-full rounded-full bg-[#0F1016] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132652] disabled:opacity-60 transition-colors"
              >
                Salvar Situação da Campanha
              </button>
            </form>

            {/* Part B: Real Order Tracking */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-gray-800 flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-emerald-700" />
                  2. Acompanhamento de Solicitações de Amostra
                </h4>
                <a
                  href={TIKTOK_SELLER_CENTER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Abrir Central do Vendedor
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <form
                onSubmit={handleSaveSampleRequest}
                className="rounded-xl border border-gray-200 bg-white p-3.5 space-y-2.5"
              >
                <p className="text-xs font-bold text-gray-900">
                  {reqEditId
                    ? 'Atualizar pedido de amostra existente'
                    : 'Registrar / atualizar solicitação confirmada no TikTok Shop'}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      Criador
                    </label>
                    {state.creators.length > 0 ? (
                      <select
                        value={reqCreatorId}
                        onChange={(e) => {
                          setReqCreatorId(e.target.value);
                          const found = state.creators.find((c) => c.id === e.target.value);
                          if (found) setReqCreatorName(found.name);
                        }}
                        className="min-h-[38px] w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {state.creators.map((cr) => (
                          <option key={cr.id} value={cr.id}>
                            {cr.name} ({cr.tiktokHandle})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        required
                        value={reqCreatorName}
                        onChange={(e) => setReqCreatorName(e.target.value)}
                        placeholder="Nome / @ do Criador"
                        className="min-h-[38px] w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs"
                      />
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      Etapa confirmada no TikTok Shop
                    </label>
                    <select
                      value={reqStatus}
                      onChange={(e) =>
                        setReqStatus(e.target.value as SampleRequestTrackingStatus)
                      }
                      className="min-h-[38px] w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      {SAMPLE_REQUEST_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      ID do Pedido no TikTok Shop
                    </label>
                    <input
                      type="text"
                      value={reqOrderId}
                      onChange={(e) => setReqOrderId(e.target.value)}
                      placeholder="Ex.: TTS-SMP-578192"
                      className="min-h-[38px] w-full rounded-lg border border-gray-200 px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      Código de rastreio (se enviado)
                    </label>
                    <input
                      type="text"
                      value={reqTracking}
                      onChange={(e) => setReqTracking(e.target.value)}
                      placeholder="Ex.: BR892103441XX"
                      className="min-h-[38px] w-full rounded-lg border border-gray-200 px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      Responsável (Lojista) *
                    </label>
                    <input
                      type="text"
                      required
                      value={reqConfirmedBy}
                      onChange={(e) => setReqConfirmedBy(e.target.value)}
                      className="min-h-[38px] w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-gray-600">
                      Evidência da conferência *
                    </label>
                    <input
                      type="text"
                      required
                      value={reqEvidence}
                      onChange={(e) => setReqEvidence(e.target.value)}
                      placeholder="Ex.: Conferido na Central do Vendedor em Amostras Grátis"
                      className="min-h-[38px] w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  {reqEditId && (
                    <button
                      type="button"
                      onClick={() => {
                        setReqEditId(undefined);
                        setReqOrderId('');
                        setReqTracking('');
                        setReqEvidence('');
                      }}
                      className="min-h-[38px] rounded-full border border-[#E2E8F0] px-4 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
                    >
                      Novo registro
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[38px] flex-1 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-1.5 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] disabled:opacity-60 transition-all"
                  >
                    {reqEditId ? 'Atualizar Pedido de Amostra' : 'Registrar Acompanhamento'}
                  </button>
                </div>
              </form>

              {/* Tracked Requests List */}
              {liveSelectedSample.requests.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase text-gray-500">
                    Solicitações e Pedidos Registrados ({liveSelectedSample.requests.length})
                  </p>
                  {liveSelectedSample.requests.map((req) => (
                    <div
                      key={req.requestId}
                      className="rounded-lg border border-gray-200 bg-white p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-900">{req.creatorName}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setReqEditId(req.requestId);
                            setReqCreatorId(req.creatorId);
                            setReqCreatorName(req.creatorName);
                            setReqOrderId(req.externalOrderId || '');
                            setReqStatus(req.status);
                            setReqTracking(req.trackingRef || '');
                            setReqConfirmedBy(req.confirmedBy || '');
                            setReqEvidence(req.evidence || '');
                          }}
                          className="text-[11px] font-semibold text-emerald-700 hover:underline"
                        >
                          Atualizar situação
                        </button>
                      </div>
                      <p className="text-gray-600">
                        Situação:{' '}
                        <strong>
                          {SAMPLE_REQUEST_STATUS_OPTIONS.find((o) => o.value === req.status)?.label ||
                            req.status}
                        </strong>
                        {req.externalOrderId ? ` · Pedido ${req.externalOrderId}` : ''}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        Confirmado por {req.confirmedBy} em {formatDateTimeBR(req.confirmedAt)} ·{' '}
                        {req.evidence}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
