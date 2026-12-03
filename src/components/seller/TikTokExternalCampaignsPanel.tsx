import { authedFetch } from '../../lib/api.ts';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Gift,
  Link2,
  ListChecks,
  Percent,
  Plus,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Truck,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { getDashboardImageObjectPosition } from '../../lib/dashboardMedia.ts';
import {
  CommissionCampaign,
  CommissionExternalStatusConfirmed,
  CommissionInternalStatus,
  OfficialCouponExternalStatusConfirmed,
  OfficialCouponInternalStatus,
  OfficialTikTokCoupon,
  SampleCampaignExternalStatusConfirmed,
  SampleCampaignInternalStatus,
  SampleRequestTrackingStatus,
  CampaignCreatorFilterRules,
  SampleTikTokCampaign,
} from '../../state/types.ts';
import {
  COMMISSION_GUIDED_STEPS,
  COUPON_GUIDED_STEPS,
  SAMPLE_GUIDED_STEPS,
  TIKTOK_AFFILIATE_CENTER_URL,
  TIKTOK_SELLER_CENTER_URL,
  validateOfficialTikTokLink,
} from '../../lib/tiktokExternal.ts';
import { formatBRL, formatDateBR, formatDateTimeBR, safeHttpHref } from '../../lib/format.ts';
import { DetailDrawer, EmptyState, StatusText } from '../ui/MansoryUI.tsx';
import { CampaignCreatorFilterBox, DEFAULT_CAMPAIGN_CREATOR_FILTERS } from './CampaignCreatorFilterBox.tsx';

export type SellerExternalSection = 'commissions' | 'coupons' | 'samples';

const ALL_COMMISSION_INTERNAL_STATUSES: CommissionInternalStatus[] = [
  'Rascunho',
  'Aguardando configuração no TikTok',
  'Link recebido',
  'Convite enviado',
  'Aguardando aceite do Creator',
  'Comissão confirmada',
  'Expirada',
  'Cancelada',
  'Erro de validação',
];

const ALL_COMMISSION_EXTERNAL_STATUSES: CommissionExternalStatusConfirmed[] = [
  'Não configurado no TikTok',
  'Configuração pendente de confirmação',
  'Colaboração ativa e comissão confirmada',
  'Expirada no TikTok',
  'Cancelada no TikTok',
  'Divergência detectada',
];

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
  prefillCommissionProductId?: string | null;
  onClearPrefill?: () => void;
}

function defaultFutureDate(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function TikTokExternalCampaignsPanel({
  initialSection = 'commissions',
  prefillCommissionProductId,
  onClearPrefill,
}: TikTokExternalCampaignsPanelProps) {
  const {
    state,
    activeSellerStore,
    createCommissionCampaign,
    updateCommissionCampaign,
    createOfficialTikTokCoupon,
    updateOfficialTikTokCoupon,
    createSampleTikTokCampaign,
    updateSampleTikTokCampaign,
    recordSampleTikTokRequest,
  } = useCreatorRewardsStore();

  const [section, setSection] = useState<SellerExternalSection>(initialSection);
  const [busy, setBusy] = useState(false);

  // Scoped Seller products
  const sellerProducts = useMemo(() => {
    return state.products.filter((p) => p.storeId === activeSellerStore.id);
  }, [state.products, activeSellerStore.id]);

  // --- COMMISSION FORM STATE ---
  const [showCommForm, setShowCommForm] = useState(false);
  const [commName, setCommName] = useState('');
  const [commProductId, setCommProductId] = useState(sellerProducts[0]?.id || '');
  const [commMode, setCommMode] = useState<'Target Collaboration' | 'Open Collaboration'>(
    'Target Collaboration'
  );
  const [commScope, setCommScope] = useState<'specific_creators' | 'eligible_group'>(
    'specific_creators'
  );
  const [commCreatorIds, setCommCreatorIds] = useState<string[]>([]);
  const [commFilterRules, setCommFilterRules] = useState<CampaignCreatorFilterRules>({ ...DEFAULT_CAMPAIGN_CREATOR_FILTERS });
  const [commCurrentPct, setCommCurrentPct] = useState('10');
  const [commDesiredPct, setCommDesiredPct] = useState('15');
  const [commStart, setCommStart] = useState(defaultFutureDate(0));
  const [commEnd, setCommEnd] = useState(defaultFutureDate(30));
  const [commRules, setCommRules] = useState(
    'Comissão diferenciada válida para vídeos publicados durante a vigência com link oficial do TikTok Shop.'
  );
  const [commOfficialLink, setCommOfficialLink] = useState('');
  const [commInitialStatus, setCommInitialStatus] = useState<
    'Rascunho' | 'Aguardando configuração no TikTok'
  >('Aguardando configuração no TikTok');

  // Commission drawer state
  const [selectedComm, setSelectedComm] = useState<CommissionCampaign | null>(null);
  const [editCommLink, setEditCommLink] = useState('');
  const [editCommInternal, setEditCommInternal] = useState<CommissionInternalStatus>(
    'Aguardando configuração no TikTok'
  );
  const [editCommExternal, setEditCommExternal] = useState<CommissionExternalStatusConfirmed>(
    'Não configurado no TikTok'
  );
  const [editCommConfirmedBy, setEditCommConfirmedBy] = useState('');
  const [editCommEvidence, setEditCommEvidence] = useState('');
  const [editCommExternalId, setEditCommExternalId] = useState('');
  const [inspectMessage, setInspectMessage] = useState('');
  const [inspectBusy, setInspectBusy] = useState(false);

  // --- OFFICIAL COUPON FORM STATE ---
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [cpnName, setCpnName] = useState('');
  const [cpnProducts, setCpnProducts] = useState('');
  const [cpnType, setCpnType] = useState<'percentual' | 'valor_fixo'>('valor_fixo');
  const [cpnValue, setCpnValue] = useState('15');
  const [cpnMinPurchase, setCpnMinPurchase] = useState('79');
  const [cpnQty, setCpnQty] = useState('100');
  const [cpnValidUntil, setCpnValidUntil] = useState(defaultFutureDate(21));
  const [cpnLink, setCpnLink] = useState('');
  const [cpnCodeRef, setCpnCodeRef] = useState('');
  const [cpnExtId, setCpnExtId] = useState('');
  const [cpnConfirmed, setCpnConfirmed] = useState(false);
  const [cpnEvidence, setCpnEvidence] = useState('');

  // Official coupon drawer state
  const [selectedCoupon, setSelectedCoupon] = useState<OfficialTikTokCoupon | null>(null);
  const [editCpnLink, setEditCpnLink] = useState('');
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
  const [smpProdId, setSmpProdId] = useState(sellerProducts[0]?.id || '');
  const [smpQty, setSmpQty] = useState('20');
  const [smpScope, setSmpScope] = useState('Criadores aprovados com Pontuação ≥ 550');
  const [smpMinScore, setSmpMinScore] = useState('550');
  const [smpFilterRules, setSmpFilterRules] = useState<CampaignCreatorFilterRules>({ ...DEFAULT_CAMPAIGN_CREATOR_FILTERS, minScore: 550 });
  const [smpDeadline, setSmpDeadline] = useState(defaultFutureDate(21));
  const [smpRules, setSmpRules] = useState(
    'Publicar ao menos 1 vídeo demonstrando o produto no TikTok Shop em até 14 dias após o recebimento da amostra.'
  );
  const [smpCollabMode, setSmpCollabMode] = useState<'Open Collaboration' | 'Target Collaboration'>(
    'Open Collaboration'
  );
  const [smpApprovalMode, setSmpApprovalMode] = useState<'manual' | 'automatic'>('manual');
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

  useEffect(() => {
    if (!prefillCommissionProductId) return;
    const prod = state.products.find((p) => p.id === prefillCommissionProductId);
    if (!prod) return;
    setSection('commissions');
    setShowCommForm(true);
    setCommProductId(prod.id);
    setCommName(`Evolução ${prod.elevatedCommissionPct}% — ${prod.name}`);
    setCommCurrentPct(String(prod.baseCommissionPct || 10));
    setCommDesiredPct(String(prod.elevatedCommissionPct || 15));
    onClearPrefill?.();
  }, [prefillCommissionProductId, state.products, onClearPrefill]);

  useEffect(() => {
    if (!commProductId && sellerProducts[0]) {
      setCommProductId(sellerProducts[0].id);
      setCommCurrentPct(String(sellerProducts[0].baseCommissionPct || 10));
      setCommDesiredPct(String(sellerProducts[0].elevatedCommissionPct || 15));
    }
    if (!smpProdId && sellerProducts[0]) {
      setSmpProdId(sellerProducts[0].id);
    }
  }, [sellerProducts, commProductId, smpProdId]);

  // Keep drawers synchronized with live state updates
  const liveSelectedComm = selectedComm
    ? state.commissionCampaigns.find((c) => c.id === selectedComm.id) || selectedComm
    : null;
  const liveSelectedCoupon = selectedCoupon
    ? state.officialCoupons.find((c) => c.id === selectedCoupon.id) || selectedCoupon
    : null;
  const liveSelectedSample = selectedSample
    ? state.sampleCampaigns.find((c) => c.id === selectedSample.id) || selectedSample
    : null;

  function openCommDrawer(c: CommissionCampaign) {
    setSelectedComm(c);
    setEditCommLink(c.officialLink || '');
    setEditCommInternal(c.internalStatus);
    setEditCommExternal(c.externalStatusConfirmed);
    setEditCommConfirmedBy(c.confirmedBy || activeSellerStore.contactName || activeSellerStore.name);
    setEditCommEvidence(c.confirmationEvidence || '');
    setEditCommExternalId(c.externalId || '');
    setInspectMessage('');
  }

  function openCouponDrawer(cpn: OfficialTikTokCoupon) {
    setSelectedCoupon(cpn);
    setEditCpnLink(cpn.officialLink || '');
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

  async function inspectOfficialLink(url: string) {
    const check = validateOfficialTikTokLink(url, true);
    if (!check.valid) {
      setInspectMessage(check.error || 'Link inválido.');
      return;
    }
    setInspectBusy(true);
    setInspectMessage('Verificando link no TikTok Shop...');
    try {
      const resp = await authedFetch('/api/tiktok-shop/inspect-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: check.normalized }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        canonicalUrl?: string;
        tiktokProductId?: string;
        title?: string;
        extractionStatus?: string;
        message?: string;
      };
      if (resp.ok) {
        if (data.tiktokProductId && !editCommExternalId) {
          setEditCommExternalId(data.tiktokProductId);
        }
        setInspectMessage(
          `Link oficial validado (${data.extractionStatus || 'ok'})${
            data.title ? ` · Referência: ${data.title}` : ''
          }. Lembre-se: a leitura de link não ativa comissões; confirme manualmente após salvar no TikTok Shop.`
        );
      } else {
        setInspectMessage(
          'Domínio TikTok validado. Não foi possível ler metadados públicos (comum em links privados do Affiliate Center), mas o link pode ser salvo.'
        );
      }
    } catch {
      setInspectMessage(
        'Domínio TikTok validado localmente. Salve o link e confirme após verificar no TikTok Shop.'
      );
    } finally {
      setInspectBusy(false);
    }
  }

  async function handleCreateCommission(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const selectedNames = state.creators
      .filter((c) => commCreatorIds.includes(c.id))
      .map((c) => c.name);
    const res = await createCommissionCampaign({
      storeId: activeSellerStore.id,
      productId: commProductId,
      campaignName: commName,
      collaborationMode: commMode,
      targetScope: commScope,
      targetCreatorIds: commScope === 'specific_creators' ? commCreatorIds : [],
      targetCreatorNames:
        commScope === 'specific_creators'
          ? selectedNames.length > 0
            ? selectedNames
            : ['Criador específico a definir']
          : ['Grupo elegível da loja'],
      currentCommissionPct: Number(commCurrentPct) || 10,
      desiredCommissionPct: Number(commDesiredPct) || 15,
      startDate: commStart,
      endDate: commEnd,
      commercialRules: commRules,
      officialLink: commOfficialLink,
      initialStatus: commInitialStatus,
      creatorFilterRules: commFilterRules,
    });
    setBusy(false);
    if (res.ok) {
      setShowCommForm(false);
      setCommName('');
      setCommOfficialLink('');
    }
  }

  async function handleSaveCommissionUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!liveSelectedComm) return;
    setBusy(true);
    const res = await updateCommissionCampaign(
      liveSelectedComm.id,
      {
        officialLink: editCommLink,
        externalId: editCommExternalId,
        internalStatus: editCommInternal,
        externalStatusConfirmed: editCommExternal,
        confirmedBy: editCommConfirmedBy,
        confirmationEvidence: editCommEvidence,
        confirmationSource:
          editCommExternal === 'Colaboração ativa e comissão confirmada'
            ? 'seller_manual'
            : 'pending',
      },
      editCommExternal === 'Colaboração ativa e comissão confirmada'
        ? 'Comissão confirmada no TikTok Shop pelo Seller'
        : `Status atualizado pelo Seller (${editCommInternal})`
    );
    setBusy(false);
    if (res.ok) {
      setSelectedComm(null);
    }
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
      minPurchaseBrl: Number(cpnMinPurchase) || 0,
      availableQuantity: Number(cpnQty) || 50,
      validUntil: cpnValidUntil,
      officialLink: cpnLink,
      couponCodeRef: cpnCodeRef,
      externalId: cpnExtId,
      confirmedInTikTok: cpnConfirmed,
      confirmationEvidence: cpnEvidence,
    });
    setBusy(false);
    if (res.ok) {
      setShowCouponForm(false);
      setCpnName('');
      setCpnProducts('');
      setCpnLink('');
      setCpnCodeRef('');
      setCpnExtId('');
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
        officialLink: editCpnLink,
        internalStatus: editCpnInternal,
        externalStatusConfirmed: editCpnExternal,
        confirmedBy: editCpnConfirmedBy,
        confirmationEvidence: editCpnEvidence,
      },
      editCpnExternal === 'Cupom confirmado no TikTok Shop'
        ? 'Cupom confirmado ativo no TikTok Seller Center pelo Seller'
        : `Status do cupom atualizado pelo Seller (${editCpnInternal})`
    );
    setBusy(false);
    if (res.ok) {
      setSelectedCoupon(null);
    }
  }

  async function handleCreateSample(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createSampleTikTokCampaign({
      storeId: activeSellerStore.id,
      productId: smpProdId,
      sampleQuantity: Number(smpQty) || 10,
      eligibleCreatorsScope: smpScope,
      minScoreRequired: Number(smpMinScore) || 0,
      deadline: smpDeadline,
      rules: smpRules,
      collaborationMode: smpCollabMode,
      approvalMode: smpApprovalMode,
      officialLink: smpLink,
      confirmedInTikTok: smpConfirmed,
      confirmationEvidence: smpEvidence,
      creatorFilterRules: smpFilterRules,
    });
    setBusy(false);
    if (res.ok) {
      setShowSampleForm(false);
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
        ? 'Free Samples confirmado no TikTok Shop Affiliate Center pelo Seller'
        : `Status da campanha de amostras atualizado (${editSmpInternal})`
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
    state.commissionCampaigns.filter((c) => c.externalStatusConfirmed !== 'Colaboração ativa e comissão confirmada').length +
    state.officialCoupons.filter((c) => c.externalStatusConfirmed !== 'Cupom confirmado no TikTok Shop').length +
    state.sampleCampaigns.filter((c) => c.externalStatusConfirmed !== 'Free Samples habilitado e confirmado').length;

  return (
    <div className="space-y-5">
      {/* Operational Reality Governance Banner */}
      <div className="rounded-xl border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-success">
              <ShieldCheck className="h-4 w-4" />
              Fluxo Oficial Assistido · TikTok Shop
            </div>
            <h2 className="text-base font-bold text-ink">
              Comissões, Cupons Oficiais e Amostras Grátis (Sem Simulação)
            </h2>
            <p className="text-xs text-muted max-w-3xl leading-relaxed">
              A Mansory organiza campanhas, registra links oficiais e audita confirmações. As
              configurações oficiais de comissão, cupons e Amostras Grátis devem ser executadas na sua
              conta <strong>TikTok Shop Seller / Affiliate Center</strong> e confirmadas aqui pelo
              lojista responsável.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={TIKTOK_AFFILIATE_CENTER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-subtle"
            >
              Affiliate Center
              <ExternalLink className="h-3.5 w-3.5 text-faint" />
            </a>
            <a
              href={TIKTOK_SELLER_CENTER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-white hover:bg-ink"
            >
              TikTok Seller Center
              <ExternalLink className="h-3.5 w-3.5 text-success" />
            </a>
          </div>
        </div>

        {/* Sub-navigation between the 3 strictly separated domains */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-subtle p-1">
            <button
              type="button"
              onClick={() => setSection('commissions')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                section === 'commissions'
                  ? 'bg-white text-ink shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Percent className="h-3.5 w-3.5 text-success" />
              Aumentos de Comissão ({state.commissionCampaigns.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('coupons')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                section === 'coupons'
                  ? 'bg-white text-ink shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Ticket className="h-3.5 w-3.5 text-success" />
              Cupons Oficiais TikTok ({state.officialCoupons.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('samples')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                section === 'samples'
                  ? 'bg-white text-ink shadow-xs'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Gift className="h-3.5 w-3.5 text-success" />
              Amostras Grátis TikTok ({state.sampleCampaigns.length})
            </button>
          </div>

          {pendingConfigCount > 0 && (
            <span className="text-xs font-medium text-warning font-mono tabular-nums">
              {pendingConfigCount} operação(ões) aguardando confirmação externa no TikTok Shop
            </span>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 1: COMMISSION CAMPAIGNS (TARGET / OPEN COLLABORATION)         */}
      {/* ===================================================================== */}
      {section === 'commissions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Campanhas de Aumento de Comissão (Colaboração Direcionada ou Aberta)
              </h3>
              <p className="text-xs text-faint">
                Crie o registro na Mansory, configure a colaboração no TikTok Shop Affiliate Center,
                cole o link oficial e confirme após validar a ativação real.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCommForm((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
            >
              <Plus className="h-4 w-4" />
              {showCommForm ? 'Fechar formulário' : 'Nova Campanha de Comissão'}
            </button>
          </div>

          {showCommForm && (
            <form
              onSubmit={handleCreateCommission}
              className="rounded-xl border border-line bg-white p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
                <h4 className="text-sm font-bold text-ink">
                  Criar Campanha de Aumento de Comissão (Fluxo Assistido)
                </h4>
                <span className="text-[11px] font-medium text-warning">
                  A comissão só fica ativa após confirmação real no TikTok Shop
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Nome da campanha *
                  </label>
                  <input aria-label="Nome da campanha"
                    type="text"
                    required
                    value={commName}
                    onChange={(e) => setCommName(e.target.value)}
                    placeholder="Ex.: Colaboração Direcionada 18% — Criadores Ouro Maio"
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Produto ({activeSellerStore.name}) *
                  </label>
                  <select
                    required
                    value={commProductId}
                    onChange={(e) => {
                      setCommProductId(e.target.value);
                      const prod = sellerProducts.find((p) => p.id === e.target.value);
                      if (prod) {
                        setCommCurrentPct(String(prod.baseCommissionPct || 10));
                        setCommDesiredPct(String(prod.elevatedCommissionPct || 15));
                      }
                    }}
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    {sellerProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.baseCommissionPct}% → {p.elevatedCommissionPct}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Comissão atual (%)
                  </label>
                  <input aria-label="Comissão atual (%)"
                    type="number"
                    min={0}
                    max={79}
                    step="0.5"
                    value={commCurrentPct}
                    onChange={(e) => setCommCurrentPct(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Comissão desejada (%) *
                  </label>
                  <input aria-label="Comissão desejada (%)"
                    type="number"
                    min={1}
                    max={80}
                    step="0.5"
                    required
                    value={commDesiredPct}
                    onChange={(e) => setCommDesiredPct(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Modalidade no TikTok Shop
                  </label>
                  <select aria-label="Modalidade no TikTok Shop"
                    value={commMode}
                    onChange={(e) =>
                      setCommMode(e.target.value as 'Target Collaboration' | 'Open Collaboration')
                    }
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    <option value="Target Collaboration">Colaboração Direcionada (Target Collaboration)</option>
                    <option value="Open Collaboration">Colaboração Aberta (Open Collaboration)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Início</label>
                  <input aria-label="Início"
                    type="date"
                    value={commStart}
                    onChange={(e) => setCommStart(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Término</label>
                  <input aria-label="Término"
                    type="date"
                    value={commEnd}
                    onChange={(e) => setCommEnd(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Público / Criadores da Colaboração
                  </label>
                  <select aria-label="Público / Criadores da Colaboração"
                    value={commScope}
                    onChange={(e) =>
                      setCommScope(e.target.value as 'specific_creators' | 'eligible_group')
                    }
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    <option value="specific_creators">Criadores específicos</option>
                    <option value="eligible_group">Grupo elegível de Criadores</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Status inicial na Mansory
                  </label>
                  <select aria-label="Status inicial na Mansory"
                    value={commInitialStatus}
                    onChange={(e) =>
                      setCommInitialStatus(
                        e.target.value as 'Rascunho' | 'Aguardando configuração no TikTok'
                      )
                    }
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    <option value="Aguardando configuração no TikTok">
                      Aguardando configuração no TikTok
                    </option>
                    <option value="Rascunho">Rascunho</option>
                  </select>
                </div>

                <div className="sm:col-span-6">
                  <CampaignCreatorFilterBox
                    creators={state.creators}
                    weights={state.scoreWeights}
                    levels={state.scoreLevels}
                    rules={commFilterRules}
                    onChangeRules={(next) => {
                      setCommFilterRules(next);
                    }}
                    selectedCreatorIds={commCreatorIds}
                    onToggleCreatorId={(id) =>
                      setCommCreatorIds((prev) =>
                        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                      )
                    }
                    onSelectAllMatching={(ids) => setCommCreatorIds(ids)}
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Regras comerciais
                  </label>
                  <textarea aria-label="Regras comerciais"
                    rows={2}
                    value={commRules}
                    onChange={(e) => setCommRules(e.target.value)}
                    className="w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Link oficial da colaboração gerado pelo TikTok Shop (opcional agora — pode colar
                    depois)
                  </label>
                  <input aria-label="https://shop.tiktok.com/view/collaboration/..."
                    type="url"
                    value={commOfficialLink}
                    onChange={(e) => setCommOfficialLink(e.target.value)}
                    placeholder="https://shop.tiktok.com/view/collaboration/..."
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Guided 8-Step Checklist */}
              <div className="rounded-xl border border-line bg-subtle p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-ink flex items-center gap-1.5">
                    <ListChecks className="h-4 w-4 text-success" />
                    Passo a passo obrigatório no TikTok Shop Affiliate Center
                  </p>
                  <a
                    href={TIKTOK_AFFILIATE_CENTER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-success hover:underline inline-flex items-center gap-1"
                  >
                    Abrir TikTok Shop
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs text-muted list-decimal list-inside">
                  {COMMISSION_GUIDED_STEPS.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCommForm(false)}
                  className="min-h-[40px] rounded-full border border-line px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink disabled:opacity-60 transition-all"
                >
                  {busy ? 'Salvando...' : 'Salvar Campanha de Comissão'}
                </button>
              </div>
            </form>
          )}

          {state.commissionCampaigns.length === 0 ? (
            <EmptyState
              title="Nenhuma campanha de aumento de comissão cadastrada"
              description="Crie uma campanha assistida, configure a Colaboração Direcionada no TikTok Shop e cole o link oficial para liberar aos criadores."
            />
          ) : (
            <div className="space-y-3">
              {state.commissionCampaigns.map((camp) => {
                const isConfirmed =
                  camp.externalStatusConfirmed === 'Colaboração ativa e comissão confirmada';
                return (
                  <div
                    key={camp.id}
                    className="rounded-xl border border-line bg-white p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-faint">
                          <span className="font-semibold text-ink">{camp.storeName}</span>
                          <span>·</span>
                          <span>
                            {camp.collaborationMode === 'Target Collaboration'
                              ? 'Colaboração Direcionada'
                              : camp.collaborationMode === 'Open Collaboration'
                              ? 'Colaboração Aberta'
                              : camp.collaborationMode}
                          </span>
                          <span>·</span>
                          <span className="font-mono">
                            {formatDateBR(camp.startDate)} → {formatDateBR(camp.endDate)}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-ink">{camp.campaignName}</h4>
                        <p className="text-xs text-muted">
                          Produto: <strong>{camp.productName}</strong> · Alvo:{' '}
                          {camp.targetCreatorNames.join(', ') || 'Grupo elegível'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="rounded-lg border border-line bg-subtle px-3 py-1.5 text-right">
                          <p className="text-[11px] font-semibold uppercase text-faint">
                            Comissão
                          </p>
                          <p className="font-mono text-sm font-bold tabular-nums text-ink">
                            {camp.currentCommissionPct}% →{' '}
                            <span className="text-success">{camp.desiredCommissionPct}%</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openCommDrawer(camp)}
                          className="min-h-[40px] rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong transition-colors"
                        >
                          Gerenciar / Confirmar
                        </button>
                      </div>
                    </div>

                    {/* Strict Dual Status Bar: Internal vs Confirmed External */}
                    <div className="grid grid-cols-1 gap-2 rounded-lg border border-subtle bg-subtle/70 p-3 text-xs sm:grid-cols-3">
                      <div>
                        <p className="text-[11px] font-semibold text-faint">
                          Status Interno (Mansory)
                        </p>
                        <div className="mt-0.5">
                          <StatusText
                            tone={
                              camp.internalStatus === 'Comissão confirmada'
                                ? 'success'
                                : ['Cancelada', 'Expirada', 'Erro de validação'].includes(
                                    camp.internalStatus
                                  )
                                ? 'danger'
                                : 'warning'
                            }
                            label={camp.internalStatus}
                          />
                        </div>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-faint">
                          Status Externo (TikTok Shop)
                        </p>
                        <div className="mt-0.5">
                          <StatusText
                            tone={
                              isConfirmed
                                ? 'success'
                                : camp.externalStatusConfirmed === 'Divergência detectada'
                                ? 'danger'
                                : 'neutral'
                            }
                            label={camp.externalStatusConfirmed}
                          />
                        </div>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-faint">
                          Link Oficial TikTok Shop
                        </p>
                        {camp.officialLink ? (
                          <a
                            href={safeHttpHref(camp.officialLink)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 font-medium text-success hover:underline truncate max-w-full"
                          >
                            <Link2 className="h-3.5 w-3.5 shrink-0" />
                            Abrir colaboração
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <p className="mt-0.5 text-warning font-medium">
                            Aguardando link oficial
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: OFFICIAL TIKTOK SHOP COUPONS (SEPARATE FROM COMMISSIONS)   */}
      {/* ===================================================================== */}
      {section === 'coupons' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Cupons Oficiais da Conta TikTok Shop (Módulo Separado de Comissões)
              </h3>
              <p className="text-xs text-faint">
                Crie e ative o cupom no TikTok Seller Center. A Mansory registra as condições e o
                link oficial para consulta dos Creators — sem simular ativação automática.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCouponForm((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
            >
              <Plus className="h-4 w-4" />
              {showCouponForm ? 'Fechar formulário' : 'Registrar Cupom Oficial TikTok'}
            </button>
          </div>

          {showCouponForm && (
            <form
              onSubmit={handleCreateCoupon}
              className="rounded-xl border border-line bg-white p-5 space-y-4"
            >
              <div className="rounded-lg border border-warning/25 bg-warning-soft/70 p-3 text-xs text-warning">
                <strong>Transparência operacional:</strong> A Mansory não cria nem ativa cupons
                dentro da sua conta TikTok Shop. Configure primeiro em{' '}
                <strong>TikTok Seller Center → Promoções → Cupons</strong> e depois registre os
                dados abaixo.
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Nome do cupom *
                  </label>
                  <input aria-label="Nome do cupom"
                    type="text"
                    required
                    value={cpnName}
                    onChange={(e) => setCpnName(e.target.value)}
                    placeholder="Ex.: Cupom Lançamento R$ 15 OFF"
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Produto(s) elegíveis *
                  </label>
                  <input aria-label="Produto(s) elegíveis"
                    type="text"
                    required
                    value={cpnProducts}
                    onChange={(e) => setCpnProducts(e.target.value)}
                    placeholder="Ex.: Sérum Vitamina C 30ml e Kit Glow"
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Tipo de desconto
                  </label>
                  <select aria-label="Tipo de desconto"
                    value={cpnType}
                    onChange={(e) => setCpnType(e.target.value as 'percentual' | 'valor_fixo')}
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    <option value="valor_fixo">Valor Fixo (R$)</option>
                    <option value="percentual">Percentual (%)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    {cpnType === 'percentual' ? 'Percentual (%)' : 'Valor (R$)'} *
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    required
                    value={cpnValue}
                    onChange={(e) => setCpnValue(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Compra mínima (R$)
                  </label>
                  <input aria-label="Compra mínima (R$)"
                    type="number"
                    min={0}
                    step="1"
                    value={cpnMinPurchase}
                    onChange={(e) => setCpnMinPurchase(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Quantidade disponível
                  </label>
                  <input aria-label="Quantidade disponível"
                    type="number"
                    min={1}
                    value={cpnQty}
                    onChange={(e) => setCpnQty(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Validade *</label>
                  <input aria-label="Validade"
                    type="date"
                    required
                    value={cpnValidUntil}
                    onChange={(e) => setCpnValidUntil(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Código / Ref. (opcional)
                  </label>
                  <input aria-label="Código / Ref. (opcional)"
                    type="text"
                    value={cpnCodeRef}
                    onChange={(e) => setCpnCodeRef(e.target.value)}
                    placeholder="Ex.: TIKTOK15"
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Link oficial TikTok Shop (quando disponível)
                  </label>
                  <input aria-label="Link oficial TikTok Shop (quando disponível)"
                    type="url"
                    value={cpnLink}
                    onChange={(e) => setCpnLink(e.target.value)}
                    placeholder="https://shop.tiktok.com/..."
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    ID do cupom no Seller Center
                  </label>
                  <input aria-label="ID do cupom no Seller Center"
                    type="text"
                    value={cpnExtId}
                    onChange={(e) => setCpnExtId(e.target.value)}
                    placeholder="Ex.: CPN-98234"
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>

                <div className="sm:col-span-6 rounded-lg border border-line bg-subtle p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cpnConfirmed}
                      onChange={(e) => setCpnConfirmed(e.target.checked)}
                      className="h-4 w-4 rounded border-line-strong text-success"
                    />
                    Já criei e conferi este cupom ativo dentro da minha conta TikTok Seller Center
                  </label>
                  {cpnConfirmed && (
                    <input aria-label="Evidência obrigatória: ex. ID Promoção #CPN-98234 conferido no Seller Center"
                      type="text"
                      required
                      value={cpnEvidence}
                      onChange={(e) => setCpnEvidence(e.target.value)}
                      placeholder="Evidência obrigatória: ex. ID Promoção #CPN-98234 conferido no Seller Center"
                      className="min-h-[40px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs"
                    />
                  )}
                </div>
              </div>

              <ol className="rounded-lg border border-line bg-subtle p-3.5 text-xs text-muted list-decimal list-inside space-y-1">
                {COUPON_GUIDED_STEPS.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCouponForm(false)}
                  className="min-h-[40px] rounded-full border border-line px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink disabled:opacity-60 transition-all"
                >
                  {busy ? 'Salvando...' : 'Salvar Registro de Cupom'}
                </button>
              </div>
            </form>
          )}

          {state.officialCoupons.length === 0 ? (
            <EmptyState
              title="Nenhum cupom oficial TikTok Shop registrado"
              description="Cadastre cupons criados na sua conta TikTok Seller Center para compartilhar regras e link oficial com os Creators."
            />
          ) : (
            <div className="space-y-3">
              {state.officialCoupons.map((cpn) => (
                <div
                  key={cpn.id}
                  className="rounded-xl border border-line bg-white p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-semibold text-faint">
                        {cpn.storeName} · Validade {formatDateBR(cpn.validUntil)} ·{' '}
                        {cpn.availableQuantity} un.
                      </p>
                      <h4 className="text-sm font-bold text-ink">{cpn.couponName}</h4>
                      <p className="text-xs text-muted">
                        Produtos elegíveis: {cpn.eligibleProducts} · Compra mín.:{' '}
                        <span className="font-mono">{formatBRL(cpn.minPurchaseBrl)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="rounded-lg border border-success/25 bg-success-soft px-3 py-1.5 font-mono text-sm font-bold text-success tabular-nums">
                        {cpn.discountType === 'percentual'
                          ? `${cpn.discountValue}% OFF`
                          : `${formatBRL(cpn.discountValue)} OFF`}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCouponDrawer(cpn)}
                        className="min-h-[40px] rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong transition-colors"
                      >
                        Atualizar / Confirmar
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-subtle bg-subtle/70 p-3 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-faint">
                        Status Interno (Mansory)
                      </p>
                      <StatusText
                        tone={cpn.internalStatus === 'Disponível para Creators' ? 'success' : 'warning'}
                        label={cpn.internalStatus}
                      />
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-faint">
                        Status Externo (TikTok Shop)
                      </p>
                      <StatusText
                        tone={
                          cpn.externalStatusConfirmed === 'Cupom confirmado no TikTok Shop'
                            ? 'success'
                            : 'neutral'
                        }
                        label={cpn.externalStatusConfirmed}
                      />
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-faint">
                        Recurso Oficial
                      </p>
                      {cpn.officialLink ? (
                        <a
                          href={safeHttpHref(cpn.officialLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-success hover:underline"
                        >
                          Abrir no TikTok Shop <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-faint">
                          {cpn.couponCodeRef ? `Ref. ${cpn.couponCodeRef}` : 'Sem link oficial'}
                        </span>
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
      {/* SECTION 3: OFFICIAL TIKTOK SHOP FREE SAMPLES + MANUAL APPROVAL TRACK  */}
      {/* ===================================================================== */}
      {section === 'samples' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Campanhas de Amostras Grátis (Free Samples no TikTok Shop)
              </h3>
              <p className="text-xs text-faint">
                Habilite Free Samples no TikTok Shop Affiliate Center e cole o link oficial. O
                Creator solicita diretamente no TikTok Shop e você acompanha/confirma as etapas
                reais aqui.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSampleForm((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
            >
              <Plus className="h-4 w-4" />
              {showSampleForm ? 'Fechar formulário' : 'Nova Campanha de Amostras TikTok'}
            </button>
          </div>

          {showSampleForm && (
            <form
              onSubmit={handleCreateSample}
              className="rounded-xl border border-line bg-white p-5 space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-medium text-muted">Produto *</label>
                  <select aria-label="Produto"
                    required
                    value={smpProdId}
                    onChange={(e) => setSmpProdId(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    {sellerProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.sellerName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Qtd. Amostras *
                  </label>
                  <input aria-label="Qtd. Amostras"
                    type="number"
                    min={1}
                    required
                    value={smpQty}
                    onChange={(e) => setSmpQty(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Score mín.</label>
                  <input aria-label="Score mín."
                    type="number"
                    min={0}
                    max={1000}
                    value={smpMinScore}
                    onChange={(e) => setSmpMinScore(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Prazo *</label>
                  <input aria-label="Prazo"
                    type="date"
                    required
                    value={smpDeadline}
                    onChange={(e) => setSmpDeadline(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Modalidade no TikTok Shop
                  </label>
                  <select aria-label="Modalidade no TikTok Shop"
                    value={smpCollabMode}
                    onChange={(e) =>
                      setSmpCollabMode(
                        e.target.value as 'Open Collaboration' | 'Target Collaboration'
                      )
                    }
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    <option value="Open Collaboration">Open Collaboration</option>
                    <option value="Target Collaboration">Target Collaboration</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Aprovação no TikTok Shop
                  </label>
                  <select aria-label="Aprovação no TikTok Shop"
                    value={smpApprovalMode}
                    onChange={(e) =>
                      setSmpApprovalMode(e.target.value as 'manual' | 'automatic')
                    }
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    <option value="manual">Aprovação manual pelo Seller</option>
                    <option value="automatic">Aprovação automática (configurada no TikTok)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Creators elegíveis
                  </label>
                  <input aria-label="Creators elegíveis"
                    type="text"
                    value={smpScope}
                    onChange={(e) => setSmpScope(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-6">
                  <CampaignCreatorFilterBox
                    creators={state.creators}
                    weights={state.scoreWeights}
                    levels={state.scoreLevels}
                    rules={smpFilterRules}
                    onChangeRules={(next) => {
                      setSmpFilterRules(next);
                      setSmpMinScore(String(next.minScore || 0));
                    }}
                  />
                </div>
                <div className="sm:col-span-6">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Regras da amostra
                  </label>
                  <textarea aria-label="Regras da amostra"
                    rows={2}
                    value={smpRules}
                    onChange={(e) => setSmpRules(e.target.value)}
                    className="w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Link oficial da colaboração com Free Samples habilitado no TikTok Shop
                  </label>
                  <input aria-label="https://shop.tiktok.com/view/product/..."
                    type="url"
                    value={smpLink}
                    onChange={(e) => setSmpLink(e.target.value)}
                    placeholder="https://shop.tiktok.com/view/product/..."
                    className="min-h-[42px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-6 rounded-lg border border-line bg-subtle p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smpConfirmed}
                      onChange={(e) => setSmpConfirmed(e.target.checked)}
                      className="h-4 w-4 rounded border-line-strong text-success"
                    />
                    Já habilitei Free Samples no TikTok Shop Affiliate Center e conferi o link acima
                  </label>
                  {smpConfirmed && (
                    <input aria-label="Evidência obrigatória: ex. Free Samples 20 un. habilitado em Open Collaboration"
                      type="text"
                      required
                      value={smpEvidence}
                      onChange={(e) => setSmpEvidence(e.target.value)}
                      placeholder="Evidência obrigatória: ex. Free Samples 20 un. habilitado em Open Collaboration"
                      className="min-h-[40px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs"
                    />
                  )}
                </div>
              </div>

              {/* Guided 9-Step Free Samples Checklist */}
              <div className="rounded-xl border border-line bg-subtle p-4 space-y-2">
                <p className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <ListChecks className="h-4 w-4 text-success" />
                  Checklist obrigatório de Free Samples no TikTok Shop (9 passos)
                </p>
                <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs text-muted list-decimal list-inside">
                  {SAMPLE_GUIDED_STEPS.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSampleForm(false)}
                  className="min-h-[40px] rounded-full border border-line px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink disabled:opacity-60 transition-all"
                >
                  {busy ? 'Salvando...' : 'Salvar Campanha de Amostras'}
                </button>
              </div>
            </form>
          )}

          {state.sampleCampaigns.length === 0 ? (
            <EmptyState
              title="Nenhuma campanha oficial de Free Samples registrada"
              description="Crie sua campanha de amostras, habilite Free Samples no TikTok Shop e cole o link oficial para liberar o botão aos Creators."
            />
          ) : (
            <div className="space-y-3">
              {state.sampleCampaigns.map((camp) => (
                <div
                  key={camp.id}
                  className="rounded-xl border border-line bg-white p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-3 min-w-0">
                      <img
                        src={camp.productImageUrl}
                        alt={camp.productName}
                        className={`h-14 w-14 rounded-lg border border-line object-cover shrink-0 ${getDashboardImageObjectPosition(camp.productImageUrl)}`}
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-semibold text-faint">
                          {camp.storeName} · {camp.collaborationMode} · Aprovação{' '}
                          {camp.approvalMode === 'manual' ? 'Manual' : 'Automática'}
                        </p>
                        <h4 className="text-sm font-bold text-ink">{camp.productName}</h4>
                        <p className="text-xs text-muted font-mono">
                          {camp.sampleQuantity} amostras · Comissão {camp.commissionPct}% · Prazo{' '}
                          {formatDateBR(camp.deadline)} · {camp.requests.length} pedido(s)
                          acompanhado(s)
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openSampleDrawer(camp)}
                      className="min-h-[40px] rounded-lg bg-ink px-3.5 py-2 text-xs font-semibold text-white hover:bg-ink shrink-0"
                    >
                      Gerenciar & Pedidos ({camp.requests.length})
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-subtle bg-subtle/70 p-3 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-faint">
                        Status Interno (Mansory)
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
                      <p className="text-[11px] font-semibold uppercase text-faint">
                        Status Externo (TikTok Shop)
                      </p>
                      <StatusText
                        tone={
                          camp.externalStatusConfirmed === 'Free Samples habilitado e confirmado'
                            ? 'success'
                            : 'neutral'
                        }
                        label={camp.externalStatusConfirmed}
                      />
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-faint">
                        Link Oficial Free Samples
                      </p>
                      {camp.officialLink ? (
                        <a
                          href={safeHttpHref(camp.officialLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-success hover:underline"
                        >
                          Abrir link oficial <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-warning font-medium">Aguardando link oficial</span>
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
      {/* DRAWER 1: COMMISSION CAMPAIGN LINK + SELLER REAL CONFIRMATION         */}
      {/* ===================================================================== */}
      <DetailDrawer
        open={Boolean(liveSelectedComm)}
        onClose={() => setSelectedComm(null)}
        title={liveSelectedComm?.campaignName || 'Gerenciar Campanha de Comissão'}
        subtitle={
          liveSelectedComm
            ? `${liveSelectedComm.productName} · ${liveSelectedComm.currentCommissionPct}% → ${liveSelectedComm.desiredCommissionPct}%`
            : undefined
        }
      >
        {liveSelectedComm && (
          <form onSubmit={handleSaveCommissionUpdate} className="space-y-4">
            <div className="rounded-xl border border-line bg-subtle p-3.5 text-xs space-y-2">
              <p className="font-bold text-ink flex items-center gap-1.5">
                <ClipboardCheck className="h-4 w-4 text-success" />
                Checklist no TikTok Shop Affiliate Center
              </p>
              <ol className="list-decimal list-inside space-y-1 text-muted">
                {COMMISSION_GUIDED_STEPS.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
              <a
                href={TIKTOK_AFFILIATE_CENTER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-success hover:underline pt-1"
              >
                Abrir TikTok Shop Affiliate Center <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Link oficial gerado pelo TikTok Shop
                </label>
                <div className="flex gap-2">
                  <input aria-label="Link oficial gerado pelo TikTok Shop"
                    type="url"
                    value={editCommLink}
                    onChange={(e) => setEditCommLink(e.target.value)}
                    placeholder="https://shop.tiktok.com/view/collaboration/..."
                    className="min-h-[40px] flex-1 rounded-lg border border-line px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={inspectBusy || !editCommLink.trim()}
                    onClick={() => void inspectOfficialLink(editCommLink)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-muted hover:bg-subtle disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${inspectBusy ? 'animate-spin' : ''}`} />
                    Validar
                  </button>
                </div>
                {inspectMessage && (
                  <p className="mt-1 text-[11px] text-muted">{inspectMessage}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  ID / Referência externa da colaboração (opcional)
                </label>
                <input aria-label="ID / Referência externa da colaboração (opcional)"
                  type="text"
                  value={editCommExternalId}
                  onChange={(e) => setEditCommExternalId(e.target.value)}
                  placeholder="Ex.: TARGET-739201"
                  className="min-h-[40px] w-full rounded-lg border border-line px-3 py-2 font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Status Interno (Mansory — 9 estágios oficiais)
                </label>
                <select aria-label="Status Interno (Mansory — 9 estágios oficiais)"
                  value={editCommInternal}
                  onChange={(e) => setEditCommInternal(e.target.value as CommissionInternalStatus)}
                  className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium"
                >
                  {ALL_COMMISSION_INTERNAL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Status Externo Confirmado no TikTok Shop
                </label>
                <select aria-label="Status Externo Confirmado no TikTok Shop"
                  value={editCommExternal}
                  onChange={(e) =>
                    setEditCommExternal(e.target.value as CommissionExternalStatusConfirmed)
                  }
                  className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium"
                >
                  {ALL_COMMISSION_EXTERNAL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Responsável pela confirmação (Seller) *
                </label>
                <input aria-label="Responsável pela confirmação (Seller)"
                  type="text"
                  required
                  value={editCommConfirmedBy}
                  onChange={(e) => setEditCommConfirmedBy(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-line px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Evidência / Observação da conferência no TikTok Shop
                  {editCommExternal === 'Colaboração ativa e comissão confirmada' ? ' *' : ''}
                </label>
                <textarea
                  rows={2}
                  required={editCommExternal === 'Colaboração ativa e comissão confirmada'}
                  value={editCommEvidence}
                  onChange={(e) => setEditCommEvidence(e.target.value)}
                  placeholder="Ex.: Target Collaboration #TARGET-739201 enviada e ativa no Affiliate Center com 15%."
                  className="w-full rounded-lg border border-line px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="rounded-lg border border-warning/25 bg-warning-soft/70 p-3 text-[11px] text-warning flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
              <span>
                Somente marque <strong>Comissão confirmada</strong> após conferir no TikTok Shop
                Affiliate Center que a colaboração está realmente ativa.
              </span>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] w-full rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink disabled:opacity-60 transition-all"
            >
              {busy ? 'Salvando confirmação...' : 'Salvar Atualização e Registrar Histórico'}
            </button>
          </form>
        )}
      </DetailDrawer>

      {/* ===================================================================== */}
      {/* DRAWER 2: OFFICIAL COUPON UPDATE & CONFIRMATION                       */}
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
              <label className="mb-1 block text-xs font-semibold text-ink">
                Link oficial TikTok Shop
              </label>
              <input aria-label="Link oficial TikTok Shop"
                type="url"
                value={editCpnLink}
                onChange={(e) => setEditCpnLink(e.target.value)}
                placeholder="https://shop.tiktok.com/..."
                className="min-h-[40px] w-full rounded-lg border border-line px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Status Interno (Mansory)
              </label>
              <select aria-label="Status Interno (Mansory)"
                value={editCpnInternal}
                onChange={(e) =>
                  setEditCpnInternal(e.target.value as OfficialCouponInternalStatus)
                }
                className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs"
              >
                {(
                  [
                    'Rascunho',
                    'Aguardando configuração no TikTok',
                    'Link recebido',
                    'Disponível para Creators',
                    'Expirado',
                    'Cancelado',
                    'Erro de validação',
                  ] as OfficialCouponInternalStatus[]
                ).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Status Externo Confirmado (TikTok Shop)
              </label>
              <select aria-label="Status Externo Confirmado (TikTok Shop)"
                value={editCpnExternal}
                onChange={(e) =>
                  setEditCpnExternal(e.target.value as OfficialCouponExternalStatusConfirmed)
                }
                className="min-h-[42px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs"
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
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Responsável pela conferência *
              </label>
              <input aria-label="Responsável pela conferência"
                type="text"
                required
                value={editCpnConfirmedBy}
                onChange={(e) => setEditCpnConfirmedBy(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-line px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Evidência / ID no TikTok Seller Center
              </label>
              <textarea aria-label="Evidência / ID no TikTok Seller Center"
                rows={2}
                value={editCpnEvidence}
                onChange={(e) => setEditCpnEvidence(e.target.value)}
                placeholder="Ex.: Cupom #CPN-849201 ativo em Promoções no Seller Center."
                className="w-full rounded-lg border border-line px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] w-full rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink disabled:opacity-60 transition-all"
            >
              {busy ? 'Salvando...' : 'Salvar Atualização do Cupom'}
            </button>
          </form>
        )}
      </DetailDrawer>

      {/* ===================================================================== */}
      {/* DRAWER 3: FREE SAMPLES CAMPAIGN + MANUAL APPROVAL REQUEST TRACKING    */}
      {/* ===================================================================== */}
      <DetailDrawer
        open={Boolean(liveSelectedSample)}
        onClose={() => setSelectedSample(null)}
        title={liveSelectedSample?.productName || 'Gerenciar Amostras TikTok Shop'}
        subtitle={
          liveSelectedSample
            ? `${liveSelectedSample.storeName} · ${liveSelectedSample.collaborationMode} · Aprovação ${
                liveSelectedSample.approvalMode === 'manual' ? 'Manual' : 'Automática'
              }`
            : undefined
        }
      >
        {liveSelectedSample && (
          <div className="space-y-6">
            {/* Part A: Campaign Status & Official Link */}
            <form
              onSubmit={handleSaveSampleUpdate}
              className="space-y-3 rounded-xl border border-line bg-subtle/70 p-4"
            >
              <h4 className="text-xs font-bold text-ink flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-success" />
                1. Configuração Free Samples no TikTok Shop
              </h4>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Link oficial Free Samples (TikTok Shop)
                </label>
                <input aria-label="Link oficial Free Samples (TikTok Shop)"
                  type="url"
                  value={editSmpLink}
                  onChange={(e) => setEditSmpLink(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-line bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Status Interno (Mansory)
                  </label>
                  <select aria-label="Status Interno (Mansory)"
                    value={editSmpInternal}
                    onChange={(e) =>
                      setEditSmpInternal(e.target.value as SampleCampaignInternalStatus)
                    }
                    className="min-h-[40px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs"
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
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Status Externo (TikTok Shop)
                  </label>
                  <select aria-label="Status Externo (TikTok Shop)"
                    value={editSmpExternal}
                    onChange={(e) =>
                      setEditSmpExternal(e.target.value as SampleCampaignExternalStatusConfirmed)
                    }
                    className="min-h-[40px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs"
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
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input aria-label="Responsável (Seller)"
                  type="text"
                  required
                  value={editSmpConfirmedBy}
                  onChange={(e) => setEditSmpConfirmedBy(e.target.value)}
                  placeholder="Responsável (Seller)"
                  className="min-h-[38px] rounded-lg border border-line bg-white px-3 py-1.5 text-xs"
                />
                <input aria-label="Evidência / ID no TikTok Shop"
                  type="text"
                  value={editSmpEvidence}
                  onChange={(e) => setEditSmpEvidence(e.target.value)}
                  placeholder="Evidência / ID no TikTok Shop"
                  className="min-h-[38px] rounded-lg border border-line bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] w-full rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-60 transition-colors"
              >
                Salvar Status da Campanha
              </button>
            </form>

            {/* Part B: Manual Approval & Real Order Tracking */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-success" />
                  2. Acompanhamento de Solicitações & Aprovação Manual
                </h4>
                <a
                  href={TIKTOK_SELLER_CENTER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-success hover:underline"
                >
                  Aprovar / Recusar no TikTok Seller Center
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="rounded-lg border border-warning/25 bg-warning-soft/70 p-3 text-[11px] text-warning">
                Quando a aprovação for manual, aprove ou recuse a solicitação dentro do{' '}
                <strong>TikTok Seller Center</strong> e atualize abaixo o status confirmado com data,
                responsável e ID do pedido/evidência. A Mansory nunca aprova amostras
                automaticamente.
              </div>

              <form
                onSubmit={handleSaveSampleRequest}
                className="rounded-xl border border-line bg-white p-3.5 space-y-2.5"
              >
                <p className="text-xs font-bold text-ink">
                  {reqEditId
                    ? 'Atualizar pedido de amostra existente'
                    : 'Registrar / atualizar solicitação confirmada no TikTok Shop'}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted">
                      Criador
                    </label>
                    {state.creators.length > 0 ? (
                      <select aria-label="Criador"
                        value={reqCreatorId}
                        onChange={(e) => {
                          setReqCreatorId(e.target.value);
                          const found = state.creators.find((c) => c.id === e.target.value);
                          if (found) setReqCreatorName(found.name);
                        }}
                        className="min-h-[38px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs"
                      >
                        {state.creators.map((cr) => (
                          <option key={cr.id} value={cr.id}>
                            {cr.name} ({cr.tiktokHandle})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input aria-label="Nome / @ do Criador"
                        type="text"
                        required
                        value={reqCreatorName}
                        onChange={(e) => setReqCreatorName(e.target.value)}
                        placeholder="Nome / @ do Criador"
                        className="min-h-[38px] w-full rounded-lg border border-line px-2.5 py-1.5 text-xs"
                      />
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted">
                      Etapa confirmada no TikTok Shop
                    </label>
                    <select aria-label="Etapa confirmada no TikTok Shop"
                      value={reqStatus}
                      onChange={(e) =>
                        setReqStatus(e.target.value as SampleRequestTrackingStatus)
                      }
                      className="min-h-[38px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs"
                    >
                      {SAMPLE_REQUEST_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted">
                      ID do Pedido no TikTok Shop
                    </label>
                    <input aria-label="ID do Pedido no TikTok Shop"
                      type="text"
                      value={reqOrderId}
                      onChange={(e) => setReqOrderId(e.target.value)}
                      placeholder="Ex.: TTS-SMP-578192"
                      className="min-h-[38px] w-full rounded-lg border border-line px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted">
                      Código de rastreio (se enviado)
                    </label>
                    <input aria-label="Código de rastreio (se enviado)"
                      type="text"
                      value={reqTracking}
                      onChange={(e) => setReqTracking(e.target.value)}
                      placeholder="Ex.: BR892103441XX"
                      className="min-h-[38px] w-full rounded-lg border border-line px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted">
                      Responsável (Lojista) *
                    </label>
                    <input aria-label="Responsável (Lojista)"
                      type="text"
                      required
                      value={reqConfirmedBy}
                      onChange={(e) => setReqConfirmedBy(e.target.value)}
                      className="min-h-[38px] w-full rounded-lg border border-line px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted">
                      Evidência da conferência *
                    </label>
                    <input aria-label="Evidência da conferência"
                      type="text"
                      required
                      value={reqEvidence}
                      onChange={(e) => setReqEvidence(e.target.value)}
                      placeholder="Ex.: Aprovado no TikTok Seller Center em Amostras Grátis"
                      className="min-h-[38px] w-full rounded-lg border border-line px-2.5 py-1.5 text-xs"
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
                      className="min-h-[38px] rounded-full border border-line px-4 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
                    >
                      Novo registro
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[38px] flex-1 rounded-full bg-gradient-to-br from-ink to-ink px-4 py-1.5 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink disabled:opacity-60 transition-all"
                  >
                    {reqEditId ? 'Atualizar Pedido de Amostra' : 'Registrar Acompanhamento'}
                  </button>
                </div>
              </form>

              {/* Tracked Requests List */}
              {liveSelectedSample.requests.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase text-faint">
                    Solicitações e Pedidos Registrados ({liveSelectedSample.requests.length})
                  </p>
                  {liveSelectedSample.requests.map((req) => (
                    <div
                      key={req.requestId}
                      className="rounded-lg border border-line bg-white p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink">{req.creatorName}</span>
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
                          className="text-[11px] font-semibold text-success hover:underline"
                        >
                          Atualizar status
                        </button>
                      </div>
                      <p className="text-muted">
                        Status:{' '}
                        <strong>
                          {SAMPLE_REQUEST_STATUS_OPTIONS.find((o) => o.value === req.status)?.label ||
                            req.status}
                        </strong>
                        {req.externalOrderId ? ` · Pedido ${req.externalOrderId}` : ''}
                      </p>
                      <p className="text-[11px] text-faint">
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
