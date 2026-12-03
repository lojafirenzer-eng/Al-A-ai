import { useEffect, useMemo, useState } from 'react';
import { AdminScopeBar } from './ui/AdminScopeBar.tsx';
import {
  Award,
  Crown,
  ExternalLink,
  Gavel,
  LayoutDashboard,
  Link2,
  PlusCircle,
  Radio,
  Sparkles,
  Star,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import { computeCreatorScore, getScoreLevel } from '../state/scoreEngine.ts';
import { CampaignCreatorFilterRules, CreatorRecord, LiveBoostRequest, ProductItem } from '../state/types.ts';
import { useCreatorRewardsStore } from '../state/useCreatorRewardsStore.tsx';
import { useAuth } from '../state/AuthContext.tsx';
import { formatBRL, safeHttpHref } from '../lib/format.ts';
import {
  DASHBOARD_MEDIA,
  DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY,
} from '../lib/dashboardMedia.ts';
import { CreatorScoreEmblem } from './CreatorScoreEmblem.tsx';
import {
  SellerCampaignWalletTab,
  SellerCreatorMatchingTab,
  SellerPlansTab,
} from './seller/SellerPlansWalletMatching.tsx';
import { TikTokShopRealOnboardingTab } from './seller/TikTokShopRealOnboardingTab.tsx';
import { TikTokExternalCampaignsPanel } from './seller/TikTokExternalCampaignsPanel.tsx';
import { CampaignCreatorFilterBox, DEFAULT_CAMPAIGN_CREATOR_FILTERS, filterCreatorsByRules } from './seller/CampaignCreatorFilterBox.tsx';
import {
  ConfirmDialog,
  ConsolidatedStatusNotice,
  DataTable,
  DetailDrawer,
  EmptyState,
  KpiCard,
  MansoryAppShell,
  NavGroup,
  OperationalStep,
  PageHeader,
  StatusText,
  StepChecklist,
} from './ui/MansoryUI.tsx';

type SellerTabId =
  | 'overview'
  | 'tiktok_import'
  | 'campaigns'
  | 'lives'
  | 'matching'
  | 'creators'
  | 'wallet'
  | 'plans';

interface SellerModeViewProps {
  onGoToOfficialRegistration?: () => void;
  onReturnToSite?: () => void;
}

export function SellerModeView({
  onGoToOfficialRegistration,
  onReturnToSite,
}: SellerModeViewProps = {}) {
  const { user, isAdmin, signInWithGoogle, logout } = useAuth();
  const {
    state,
    brandOnboardingDraft,
    activeSellerStore,
    activeSellerPlan,
    setActiveSellerStoreId,
    createVideoCampaign,
    updateProductMinScore,
    createCouponOffer,
    createSampleOpportunity,
    selectSampleAuctionWinners,
    createLiveCampaign,
    respondLiveBoost,
    submitSellerReview,
  } = useCreatorRewardsStore();

  const [subTab, setSubTab] = useState<SellerTabId>(
    brandOnboardingDraft ? 'tiktok_import' : 'overview'
  );

  useEffect(() => {
    if (brandOnboardingDraft) {
      setSubTab('tiktok_import');
    }
  }, [brandOnboardingDraft]);
  const [campaignsSection, setCampaignsSection] = useState<'tiktok_official' | 'mansory_cc'>(
    'tiktok_official'
  );
  const [prefillCommissionProductId, setPrefillCommissionProductId] = useState<string | null>(null);

  // New Video Campaign Form
  const [campName, setCampName] = useState('');
  const [campCategory, setCampCategory] = useState('Beleza & Skincare');
  const [campPrice, setCampPrice] = useState('99.90');
  const [campLink, setCampLink] = useState('https://shop.tiktok.com/affiliate/novo-produto');
  const [campDailyLimit, setCampDailyLimit] = useState('3');
  const [campTargetVideos, setCampTargetVideos] = useState('15');
  const [campMinScore, setCampMinScore] = useState('400');
  const [showCampForm, setShowCampForm] = useState(false);
  const [campExistingProductId, setCampExistingProductId] = useState<string>('');
  const [campCreatorRules, setCampCreatorRules] = useState<CampaignCreatorFilterRules>({
    ...DEFAULT_CAMPAIGN_CREATOR_FILTERS,
  });


  // New Coupon Form
  const [cpnTitle, setCpnTitle] = useState('Cupom R$ 25 de desconto');
  const [cpnDiscount, setCpnDiscount] = useState('25');
  const [cpnCostCC, setCpnCostCC] = useState('18');
  const [cpnQuota, setCpnQuota] = useState('20');
  const [showCpnForm, setShowCpnForm] = useState(false);

  // New Sample Form
  const [smpMode, setSmpMode] = useState<'auction' | 'full_redemption'>('full_redemption');
  const [smpName, setSmpName] = useState('');
  const [smpValue, setSmpValue] = useState('119.90');
  const [smpCostCC, setSmpCostCC] = useState('40');
  const [smpUnits, setSmpUnits] = useState('10');
  const [smpMinScore, setSmpMinScore] = useState('400');
  const [showSmpForm, setShowSmpForm] = useState(false);

  // New Live Campaign Form
  const [lcpTitle, setLcpTitle] = useState('');
  const [lcpProd, setLcpProd] = useState(state.products[0]?.name || '');
  const [lcpSponsor, setLcpSponsor] = useState<'Seller' | 'Plataforma' | 'Seller + Plataforma'>(
    'Seller + Plataforma'
  );
  const [lcpSubsidy, setLcpSubsidy] = useState('45');
  const [lcpCommission, setLcpCommission] = useState('18');
  const [lcpBonusCC, setLcpBonusCC] = useState('40');
  const [lcpBonusBrl, setLcpBonusBrl] = useState('40');
  const [lcpMinScore, setLcpMinScore] = useState('600');

  // Boost response state
  const [boostSponsor, setBoostSponsor] = useState<LiveBoostRequest['sponsor']>('Seller + Plataforma');
  const [boostBudget, setBoostBudget] = useState('220');
  const [boostNote, setBoostNote] = useState('');

  // Seller creator filters + Review Drawer
  const [minScoreFilter, setMinScoreFilter] = useState(0);
  const [nicheFilter, setNicheFilter] = useState('Todos');
  const [liveFilter, setLiveFilter] = useState<'todos' | 'com_live'>('todos');
  const [minGmvFilter, setMinGmvFilter] = useState(0);
  const [availFilter, setAvailFilter] = useState(false);
  const [ufFilter, setUfFilter] = useState('Todos');
  const [minSamplesFilter, setMinSamplesFilter] = useState(0);

  const [reviewCreator, setReviewCreator] = useState<CreatorRecord | null>(null);
  const [reviewStars, setReviewStars] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [reviewCampaignTitle, setReviewCampaignTitle] = useState(
    state.products[0]?.name || 'Campanha TikTok Shop'
  );
  const [reviewComment, setReviewComment] = useState('');

  // Confirmations
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'emerald' | 'danger';
    onConfirm: () => void;
  } | null>(null);

  const storeProducts = useMemo(
    () => state.products.filter((p) => p.storeId === activeSellerStore.id),
    [state.products, activeSellerStore.id]
  );
  const storeWalletBalance = activeSellerStore.walletBalanceBrl ?? state.campaignWalletBalanceBrl;
  const storeWalletTransactions = useMemo(
    () => state.campaignWalletTransactions.filter((t) => t.storeId === activeSellerStore.id),
    [state.campaignWalletTransactions, activeSellerStore.id]
  );
  const realStores = state.stores.filter((s) => s.isRealRegistered);
  const realProducts = storeProducts.filter((p) => p.isRealImported);
  const awaitingCampaignProducts = storeProducts.filter((p) => !p.active || p.awaitingCampaign);
  const totalVideosValid = storeProducts.reduce((s, p) => s + p.validVideosCount, 0);
  const storeProductIds = useMemo(() => new Set(storeProducts.map((p) => p.id)), [storeProducts]);
  const pendingVideosCount = state.videos.filter(
    (v) => v.status === 'revisao_humana' && storeProductIds.has(v.productId)
  ).length;
  const totalGmv =
    activeSellerStore.totalGmvBrl ??
    storeWalletTransactions
      .filter((t) => t.grossAmountBrl > 0)
      .reduce((sum, t) => sum + t.grossAmountBrl, 0);
  const pendingBoostsCount = state.liveBoosts.filter((b) => b.status === 'pendente').length;
  const readyFor15Products = storeProducts.filter(
    (p) => p.validVideosCount >= p.targetValidVideos && !p.upgraded15Confirmed
  );
  const openAuctions = state.sampleOpportunities.filter(
    (o) => o.mode === 'auction' && o.status === 'aberta'
  );

  const filteredCreators = useMemo(() => {
    return state.creators.filter((c) => {
      const score = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
      if (score < minScoreFilter) return false;
      if (nicheFilter !== 'Todos' && !c.niches.includes(nicheFilter)) return false;
      if (liveFilter === 'com_live' && !c.hasLiveHistory) return false;
      if (c.gmvTotalBrl < minGmvFilter) return false;
      if (availFilter && !c.availableForSamples) return false;
      if (ufFilter !== 'Todos' && (c.uf || '').toUpperCase() !== ufFilter) return false;
      if ((c.samplesAcceptedCount ?? 0) < minSamplesFilter) return false;
      return true;
    });
  }, [state.creators, state.scoreWeights, minScoreFilter, nicheFilter, liveFilter, minGmvFilter, availFilter, ufFilter, minSamplesFilter]);

  const checklistSteps: OperationalStep[] = useMemo(() => {
    const hasRealStore = realStores.length > 0;
    const hasRealProduct = realProducts.length > 0;
    const hasCampaigns = state.products.length > 0;
    const hasVideos = totalVideosValid > 0 || pendingVideosCount > 0;
    const hasBudget = state.campaignWalletBalanceBrl > 0;

    return [
      {
        id: 'step-plan',
        number: 1,
        title: 'Plano e assinatura',
        done: Boolean(activeSellerPlan),
        actionLabel: 'Revisar plano',
        onAction: () => setSubTab('plans'),
      },
      {
        id: 'step-store',
        number: 2,
        title: 'Cadastrar loja',
        done: hasRealStore,
        actionLabel: 'Cadastrar loja',
        onAction: () => setSubTab('tiktok_import'),
      },
      {
        id: 'step-import',
        number: 3,
        title: 'Importar produtos',
        done: hasRealProduct,
        actionLabel: 'Importar link',
        onAction: () => setSubTab('tiktok_import'),
      },
      {
        id: 'step-review',
        number: 4,
        title: 'Revisar produtos',
        done: hasCampaigns,
        actionLabel: 'Ajustar critérios',
        onAction: () => setSubTab('creators'),
      },
      {
        id: 'step-campaigns',
        number: 5,
        title: 'Configurar campanhas',
        done: state.coupons.length > 0 || state.sampleOpportunities.length > 0,
        actionLabel: 'Gerir campanhas',
        onAction: () => setSubTab('campaigns'),
      },
      {
        id: 'step-creators',
        number: 6,
        title: 'Acompanhar criadores',
        done: state.creators.length > 0,
        actionLabel: 'Conectar criadores',
        onAction: () => setSubTab('matching'),
      },
      {
        id: 'step-videos',
        number: 7,
        title: 'Acompanhar vídeos',
        done: hasVideos,
        actionLabel: 'Ver campanhas',
        onAction: () => setSubTab('campaigns'),
      },
      {
        id: 'step-results',
        number: 8,
        title: 'Consultar resultados',
        done: hasBudget && totalGmv > 0,
        actionLabel: 'Abrir carteira',
        onAction: () => setSubTab('wallet'),
      },
    ];
  }, [
    realStores.length,
    realProducts.length,
    state.products.length,
    state.coupons.length,
    state.sampleOpportunities.length,
    state.creators.length,
    state.campaignWalletBalanceBrl,
    activeSellerPlan,
    totalVideosValid,
    pendingVideosCount,
    totalGmv,
  ]);

  const navGroups: NavGroup[] = [
    {
      label: 'Operação',
      items: [
        {
          id: 'overview',
          label: 'Visão Geral',
          shortLabel: 'Início',
          icon: LayoutDashboard,
          mobilePrimary: true,
        },
        {
          id: 'tiktok_import',
          label: 'Loja & Produtos TikTok',
          shortLabel: 'TikTok Shop',
          icon: Store,
          badge: realProducts.length || undefined,
          mobilePrimary: true,
        },
        {
          id: 'campaigns',
          label: 'Campanhas e Amostras',
          shortLabel: 'Campanhas',
          icon: Award,
          badge: readyFor15Products.length || undefined,
          mobilePrimary: true,
        },
        {
          id: 'lives',
          label: 'Campanhas ao Vivo',
          shortLabel: 'Lives',
          icon: Radio,
          badge: pendingBoostsCount || undefined,
        },
      ],
    },
    {
      label: 'Comercial & Criadores',
      items: [
        { id: 'matching', label: 'Conexão com Criadores', shortLabel: 'Conexão', icon: Sparkles },
        {
          id: 'creators',
          label: 'Criadores e Avaliações',
          shortLabel: 'Criadores',
          icon: Users,
          mobilePrimary: true,
        },
        { id: 'wallet', label: 'Carteira de Campanhas', shortLabel: 'Carteira', icon: Wallet },
        { id: 'plans', label: 'Planos Mansory', shortLabel: 'Planos', icon: Crown },
      ],
    },
  ];

  function handleCreateCamp(e: React.FormEvent) {
    e.preventDefault();
    const chosenExisting = campExistingProductId
      ? storeProducts.find((p) => p.id === campExistingProductId)
      : undefined;
    const finalName = chosenExisting ? chosenExisting.name : campName.trim();
    if (!finalName) return;
    createVideoCampaign({
      existingProductId: chosenExisting?.id,
      name: finalName,
      category: chosenExisting?.category || campCategory,
      storeId: activeSellerStore.id,
      sellerName: activeSellerStore.name,
      priceBrl: chosenExisting?.priceBrl ?? Number(campPrice),
      affiliateLink: chosenExisting?.affiliateLink || campLink,
      dailyLimit: Number(campDailyLimit),
      targetValidVideos: Number(campTargetVideos),
      minScoreRequired: Math.max(Number(campMinScore), campCreatorRules.minScore || 0),
      imageUrl:
        chosenExisting?.imageUrl ||
        DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY[campCategory] ||
        DASHBOARD_MEDIA.productSerum,
      creatorFilterRules: campCreatorRules,
    });
    setCampName('');
    setCampExistingProductId('');
    setShowCampForm(false);
  }

  function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    createCouponOffer({
      sellerName: activeSellerStore.name,
      title: cpnTitle,
      discountBrl: Number(cpnDiscount),
      costCC: Number(cpnCostCC),
      quotaRemaining: Number(cpnQuota),
      validUntil: '2026-12-31',
      eligibleProducts: `Catálogo ${activeSellerStore.name}`,
      rules: 'Emitido pelo Portal do Lojista para troca em Moedas de Criador.',
    });
    setShowCpnForm(false);
  }

  function handleCreateSample(e: React.FormEvent) {
    e.preventDefault();
    if (!smpName.trim()) return;
    createSampleOpportunity({
      mode: smpMode,
      productName: smpName,
      sellerName: activeSellerStore.name,
      category: activeSellerStore.category || 'Beleza & Skincare',
      imageUrl: DASHBOARD_MEDIA.productBbCream,
      referenceValueBrl: Number(smpValue),
      costOrMinBidCC: Number(smpCostCC),
      shippingBrl: 0,
      shippingSlaDays: 4,
      unitsTotal: Number(smpUnits),
      maxPerCreator: 1,
      minScoreRequired: Number(smpMinScore),
      rules:
        smpMode === 'auction'
          ? 'Seleção ponderada 40/30/20/10 com devolução 100% em Moedas para não selecionados.'
          : 'Resgate integral com envio em até 4 dias úteis.',
    });
    setSmpName('');
    setShowSmpForm(false);
  }

  function handleCreateLiveCamp(e: React.FormEvent) {
    e.preventDefault();
    if (!lcpTitle.trim()) return;
    createLiveCampaign({
      title: lcpTitle,
      sellerName: activeSellerStore.name,
      productName: lcpProd,
      sponsor: lcpSponsor,
      subsidyPct: Number(lcpSubsidy),
      commissionPct: Number(lcpCommission),
      completionBonusCC: Number(lcpBonusCC),
      cashBonusBrl: Number(lcpBonusBrl),
      targetLives: 4,
      minScoreRequired: Number(lcpMinScore),
    });
    setLcpTitle('');
  }

  return (
    <>
      <MansoryAppShell
        profileLabel="Portal do Lojista"
        profileSubtitle={activeSellerStore.name}
        navGroups={navGroups}
        activeTab={subTab}
        onSelectTab={(id) => setSubTab(id as SellerTabId)}
        hasTopBar={isAdmin}
        hideSubHeader={true}
        accountMenu={
          !isAdmin && onReturnToSite
            ? {
                displayName:
                  activeSellerStore.isRealRegistered
                    ? activeSellerStore.name
                    : user?.displayName || 'Lojista Mansory',
                email: user?.email || activeSellerStore.contactEmail || undefined,
                isAuthenticated: Boolean(user),
                onBackToSite: onReturnToSite,
                onSignIn: () => void signInWithGoogle(),
                onLogout: () => void logout(),
              }
            : undefined
        }
        sidebarFooter={
          <div className="space-y-2.5 text-xs">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-faint">
                <span>Loja Ativa ({state.stores.length})</span>
                <button
                  type="button"
                  onClick={() => setSubTab('tiktok_import')}
                  className="text-[11px] font-bold text-brand-strong hover:underline"
                >
                  + Nova Loja
                </button>
              </div>
              <select
                aria-label="Selecionar loja ativa"
                value={activeSellerStore.id}
                onChange={(e) => setActiveSellerStoreId(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-white px-2.5 py-1.5 text-xs font-semibold text-ink"
              >
                {state.stores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between text-faint pt-1 border-t border-line">
              <span>Carteira da Loja</span>
              <Wallet className="h-3.5 w-3.5 text-ink" />
            </div>
            <p className="font-mono text-base font-bold tabular-nums text-ink">
              {formatBRL(storeWalletBalance)}
            </p>
            <p className="text-[11px] text-faint">
              Plano <strong className="text-ink">{activeSellerPlan.name}</strong> · Taxa{' '}
              <span className="font-mono">{activeSellerPlan.rechargeFeePct}%</span>
            </p>
            <button
              type="button"
              onClick={() => setSubTab('wallet')}
              className="w-full min-h-[38px] rounded-full bg-gradient-to-br from-ink to-ink px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
            >
              Recarregar carteira
            </button>
          </div>
        }
      >
        <AdminScopeBar kind="seller" showSelector={false} />
        {/* Multi-Store Switcher & Isolation Bar (Admin / Multi-Store Lojista) */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <Store className="h-4 w-4 text-brand shrink-0" />
            <span className="text-xs font-semibold text-muted">Loja selecionada:</span>
            <select
              aria-label="Alternar loja"
              value={activeSellerStore.id}
              onChange={(e) => setActiveSellerStoreId(e.target.value)}
              className="min-h-[38px] rounded-xl border border-line-strong bg-subtle px-3 py-1.5 text-xs font-bold text-ink"
            >
              {state.stores.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} · {st.category}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-faint font-mono">
              {storeProducts.length} produto(s) · {awaitingCampaignProducts.length} aguardando campanha · Faturamento {formatBRL(totalGmv)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('tiktok_import')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong transition-colors whitespace-nowrap shrink-0"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Criar Loja / Importar Produtos
          </button>
        </div>

        {/* Single Consolidated Brand Onboarding Notice */}
        {activeSellerStore.onboardingPending && (
          <ConsolidatedStatusNotice
            tone="warning"
            statusLabel="Pendência de cadastro da marca"
            title={`Conclua os dados de ${activeSellerStore.name} para ativar vitrine e campanhas`}
            completedItems={['Acesso ao Portal do Lojista liberado']}
            pendingItems={['Dados da marca', 'Link TikTok Shop', 'Catálogo de produtos']}
            actionLabel="Ir para página de cadastro"
            onAction={() => onGoToOfficialRegistration?.()}
          />
        )}

        {/* TAB 0: VISÃO GERAL */}
        {subTab === 'overview' && (
          <div className="space-y-6">
            <PageHeader
              title={`Visão Geral — ${activeSellerStore.name}`}
              description={`Plano ${activeSellerPlan.name} · Tarifa de recarga ${activeSellerPlan.rechargeFeePct}% · Comissão acordada: ${activeSellerStore.creatorNetCommissionPct}% Criador + ${activeSellerStore.agencyFeePct}% Mansory.`}
              secondaryAction={
                activeSellerStore.tiktokShopUrl ? (
                  <a
                    href={safeHttpHref(activeSellerStore.tiktokShopUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
                  >
                    Loja no TikTok Shop <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : undefined
              }
              primaryAction={
                <button
                  type="button"
                  onClick={() => setSubTab('tiktok_import')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
                >
                  <Link2 className="h-4 w-4" />
                  Importar Produto TikTok
                </button>
              }
            />

            {/* Primary KPI Grid */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <KpiCard
                label="Orçamento Segregado"
                value={formatBRL(storeWalletBalance)}
                hint={`Plano ${activeSellerPlan.name} (${activeSellerPlan.rechargeFeePct}% recarga)`}
                tone="emerald"
                onClick={() => setSubTab('wallet')}
              />
              <KpiCard
                label="Produtos & Campanhas"
                value={storeProducts.length}
                hint={`${realProducts.length} importado(s) do TikTok Shop`}
                onClick={() => setSubTab('tiktok_import')}
              />
              <KpiCard
                label="Vídeos na Operação"
                value={totalVideosValid}
                hint={
                  pendingVideosCount > 0
                    ? `${pendingVideosCount} aguardando revisão do Admin`
                    : 'Sem pendências de aprovação'
                }
                tone={pendingVideosCount > 0 ? 'amber' : 'default'}
                onClick={() => setSubTab('campaigns')}
              />
              <KpiCard
                label="GMV & Ranking Orgânico"
                value={formatBRL(totalGmv)}
                hint={`Nota orgânica da loja: ${activeSellerStore.organicScore}/100`}
                onClick={() => setSubTab('creators')}
              />
            </div>

            {/* 8-Step Guided Checklist */}
            <StepChecklist
              title="Jornada Operacional do Lojista (8 Etapas)"
              steps={checklistSteps}
            />

            {/* Operational Priority Cards */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="rounded-2xl border border-line bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">
                    Pendências de Campanhas & Amostras
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSubTab('campaigns')}
                    className="text-xs font-semibold text-ink hover:underline"
                  >
                    Abrir tudo
                  </button>
                </div>

                {readyFor15Products.length === 0 && openAuctions.length === 0 ? (
                  <p className="text-xs text-faint py-3">
                    Nenhuma evolução de comissão para 15% ou leilão pendente no momento.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {readyFor15Products.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/20 bg-ink/[0.04] p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">{p.name}</p>
                          <p className="text-muted">
                            Meta atingida: {p.validVideosCount}/{p.targetValidVideos} vídeos válidos
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPrefillCommissionProductId(p.id);
                            setCampaignsSection('tiktok_official');
                            setSubTab('campaigns');
                          }}
                          className="min-h-[38px] rounded-full bg-gradient-to-br from-ink to-ink px-4 py-1.5 font-semibold text-white hover:from-brand-strong hover:to-ink shrink-0"
                        >
                          Configurar {p.elevatedCommissionPct}% no TikTok
                        </button>
                      </div>
                    ))}
                    {openAuctions.slice(0, 3).map((opp) => (
                      <div
                        key={opp.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">{opp.productName}</p>
                          <p className="text-faint">
                            Leilão aberto · {opp.bids.length} lance(s) · {opp.unitsRemaining} un.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSubTab('campaigns')}
                          className="min-h-[38px] rounded-full border border-line bg-white px-4 py-1.5 font-semibold text-ink hover:bg-subtle shrink-0"
                        >
                          Gerenciar leilão
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-line bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-ink">
                  Impulsos ao Vivo & Diretório de Criadores
                </h2>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-line bg-subtle p-3.5">
                    <p className="text-faint">Pedidos de Impulso Live</p>
                    <p className="mt-1 font-mono text-xl font-bold text-ink">
                      {pendingBoostsCount}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubTab('lives')}
                      className="mt-2 font-semibold text-ink hover:underline"
                    >
                      Analisar pedidos →
                    </button>
                  </div>
                  <div className="rounded-xl border border-line bg-subtle p-3.5">
                    <p className="text-faint">Criadores elegíveis</p>
                    <p className="mt-1 font-mono text-xl font-bold text-ink">
                      {state.creators.length}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubTab('creators')}
                      className="mt-2 font-semibold text-ink hover:underline"
                    >
                      Filtrar e avaliar →
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-faint leading-relaxed">
                  Importante: o cadastro de novos criadores é feito diretamente pelos próprios criadores no Portal do Criador e revisado pela Administração Mansory.
                </p>
              </section>
            </div>
          </div>
        )}

        {/* TAB 1: LOJA REAL & IMPORTAR LINK */}
        {subTab === 'tiktok_import' && (
          <div className="space-y-4">
            <PageHeader
              title="Loja Real & Importação TikTok Shop"
              description="Cadastre sua loja oficial, importe produtos diretamente pelo link do TikTok Shop e revise os dados antes de publicar."
            />
            <TikTokShopRealOnboardingTab />
          </div>
        )}

        {/* TAB 2: PLANOS */}
        {subTab === 'plans' && (
          <div className="space-y-4">
            <PageHeader
              title="Planos Comerciais Mansory"
              description="Compare recursos, taxas de recarga de campanha e divisão de comissão da sua assinatura."
            />
            <SellerPlansTab />
          </div>
        )}

        {/* TAB 3: CARTEIRA */}
        {subTab === 'wallet' && (
          <div className="space-y-4">
            <PageHeader
              title="Carteira de Campanhas (Orçamento Segregado)"
              description="Gerencie recargas, extratos de investimento em criadores e acompanhamento financeiro."
            />
            <SellerCampaignWalletTab />
          </div>
        )}

        {/* TAB 4: MATCHING */}
        {subTab === 'matching' && (
          <div className="space-y-4">
            <PageHeader
              title="Conexão Inteligente com Criadores"
              description="Encontre criadores recomendados por aderência de nicho, histórico de conversão e pontuação."
            />
            <SellerCreatorMatchingTab />
          </div>
        )}

        {/* TAB 5: CAMPANHAS E AMOSTRAS */}
        {subTab === 'campaigns' && (
          <div className="space-y-6">
            <PageHeader
              title="Campanhas, Comissões, Cupons e Amostras"
              description="Gerencie o fluxo oficial assistido no TikTok Shop separadamente dos benefícios internos em Moedas de Criador (CC)."
              secondaryAction={
                campaignsSection === 'mansory_cc' ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCpnForm((v) => !v)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <PlusCircle className="h-4 w-4" /> Cupom CC
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSmpForm((v) => !v)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <PlusCircle className="h-4 w-4" /> Amostra CC
                    </button>
                  </div>
                ) : undefined
              }
              primaryAction={
                campaignsSection === 'mansory_cc' ? (
                  <button
                    type="button"
                    onClick={() => setShowCampForm((v) => !v)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
                  >
                    <PlusCircle className="h-4 w-4" /> Nova Campanha de Vídeo
                  </button>
                ) : undefined
              }
            />

            {/* Clear Separation: Official TikTok Shop Flow vs Internal Mansory CC Benefits */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-line bg-subtle p-1 w-fit">
              <button
                type="button"
                onClick={() => setCampaignsSection('tiktok_official')}
                className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition ${
                  campaignsSection === 'tiktok_official'
                    ? 'bg-ink text-white shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Operações Oficiais TikTok Shop ({state.commissionCampaigns.length + state.officialCoupons.length + state.sampleCampaigns.length})
              </button>
              <button
                type="button"
                onClick={() => setCampaignsSection('mansory_cc')}
                className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition ${
                  campaignsSection === 'mansory_cc'
                    ? 'bg-ink text-white shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Benefícios aos Criadores · Moedas CC e Amostras ({state.products.length})
              </button>
            </div>

            {campaignsSection === 'tiktok_official' && (
              <TikTokExternalCampaignsPanel
                prefillCommissionProductId={prefillCommissionProductId}
                onClearPrefill={() => setPrefillCommissionProductId(null)}
              />
            )}

            {campaignsSection === 'mansory_cc' && (
              <div className="space-y-6">
            {showCampForm && (
              <form
                onSubmit={handleCreateCamp}
                className="rounded-xl border border-line bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-ink">Nova Campanha de Vídeo</h3>
                  <button
                    type="button"
                    onClick={() => setShowCampForm(false)}
                    className="text-xs font-medium text-faint hover:text-ink"
                  >
                    Fechar
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-brand-strong">
                      Produto já importado na loja ({storeProducts.length} no estoque · {awaitingCampaignProducts.length} ocultos aguardando campanha)
                    </label>
                    <select
                      aria-label="Selecionar produto importado da loja"
                      value={campExistingProductId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setCampExistingProductId(id);
                        const found = storeProducts.find((p) => p.id === id);
                        if (found) {
                          setCampName(found.name);
                          setCampCategory(found.category);
                          setCampPrice(String(found.priceBrl));
                          setCampLink(found.affiliateLink);
                        }
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-brand/40 bg-brand-soft/25 px-3 py-2 text-sm font-semibold text-ink"
                    >
                      <option value="">+ Criar novo produto avulso abaixo</option>
                      {storeProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {formatBRL(p.priceBrl)} {p.active && !p.awaitingCampaign ? '(Já ativo)' : '(Oculto · Liberar com esta campanha)'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Nome do produto TikTok Shop *
                    </label>
                    <input aria-label="Nome do produto TikTok Shop"
                      type="text"
                      required={!campExistingProductId}
                      value={campName}
                      onChange={(e) => setCampName(e.target.value)}
                      placeholder="Ex.: Sérum Vitamina C 15%"
                      className="min-h-[44px] w-full rounded-xl border border-line px-3 py-2 text-sm focus:border-ink focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Categoria</label>
                    <input aria-label="Categoria"
                      type="text"
                      value={campCategory}
                      onChange={(e) => setCampCategory(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-line px-3 py-2 text-sm focus:border-ink focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Preço (R$)</label>
                    <input aria-label="Preço (R$)"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      value={campPrice}
                      onChange={(e) => setCampPrice(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-line px-3 py-2 font-mono text-sm focus:border-ink focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Meta vídeos p/ 15%
                    </label>
                    <input aria-label="Meta vídeos p/ 15%"
                      type="number"
                      inputMode="numeric"
                      value={campTargetVideos}
                      onChange={(e) => setCampTargetVideos(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-line px-3 py-2 font-mono text-sm focus:border-ink focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Pontuação mínima (0–1000)
                    </label>
                    <input aria-label="Pontuação mínima (0–1000)"
                      type="number"
                      inputMode="numeric"
                      value={campMinScore}
                      onChange={(e) => setCampMinScore(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-line px-3 py-2 font-mono text-sm focus:border-ink focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Link oficial afiliado
                    </label>
                    <input aria-label="Link oficial afiliado"
                      type="url"
                      inputMode="url"
                      value={campLink}
                      onChange={(e) => setCampLink(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-line px-3 py-2 text-sm focus:border-ink focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="min-h-[44px] w-full rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
                    >
                      Publicar Campanha e Liberar Produto
                    </button>
                  </div>
                </div>
                <CampaignCreatorFilterBox
                  creators={state.creators}
                  weights={state.scoreWeights}
                  levels={state.scoreLevels}
                  rules={campCreatorRules}
                  onChangeRules={setCampCreatorRules}
                />
              </form>
            )}

            {showCpnForm && (
              <form
                onSubmit={handleCreateCoupon}
                className="rounded-xl border border-line bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-ink">Lançar Cupom de Criador</h3>
                  <button
                    type="button"
                    onClick={() => setShowCpnForm(false)}
                    className="text-xs font-medium text-faint hover:text-ink"
                  >
                    Fechar
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Título do cupom *
                    </label>
                    <input aria-label="Título do cupom"
                      type="text"
                      required
                      value={cpnTitle}
                      onChange={(e) => setCpnTitle(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Desconto (R$)</label>
                    <input aria-label="Desconto (R$)"
                      type="number"
                      inputMode="numeric"
                      value={cpnDiscount}
                      onChange={(e) => setCpnDiscount(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Custo (CC)</label>
                    <input aria-label="Custo (CC)"
                      type="number"
                      inputMode="numeric"
                      value={cpnCostCC}
                      onChange={(e) => setCpnCostCC(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="min-h-[44px] w-full rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink"
                    >
                      Lançar ({cpnQuota} cotas)
                    </button>
                  </div>
                </div>
              </form>
            )}

            {showSmpForm && (
              <form
                onSubmit={handleCreateSample}
                className="rounded-xl border border-line bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-ink">Publicar Amostra ou Leilão</h3>
                  <button
                    type="button"
                    onClick={() => setShowSmpForm(false)}
                    className="text-xs font-medium text-faint hover:text-ink"
                  >
                    Fechar
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Modalidade</label>
                    <select aria-label="Modalidade"
                      value={smpMode}
                      onChange={(e) => setSmpMode(e.target.value as 'auction' | 'full_redemption')}
                      className="min-h-[44px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                    >
                      <option value="full_redemption">Resgate Integral</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Produto da amostra *
                    </label>
                    <input aria-label="Produto da amostra"
                      type="text"
                      required
                      value={smpName}
                      onChange={(e) => setSmpName(e.target.value)}
                      placeholder="Nome do produto"
                      className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">CC mín./resgate</label>
                    <input aria-label="CC mín./resgate"
                      type="number"
                      inputMode="numeric"
                      value={smpCostCC}
                      onChange={(e) => setSmpCostCC(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Unidades</label>
                    <input aria-label="Unidades"
                      type="number"
                      inputMode="numeric"
                      value={smpUnits}
                      onChange={(e) => setSmpUnits(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="min-h-[44px] w-full rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
                    >
                      Publicar
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Campaigns & 15% upgrades DataTable */}
            <DataTable<ProductItem>
              rows={storeProducts}
              rowKey={(p) => p.id}
              searchPlaceholder="Buscar campanha por produto ou loja..."
              searchPredicate={(p, q) =>
                p.name.toLowerCase().includes(q) ||
                p.sellerName.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q)
              }
              emptyTitle="Nenhuma campanha encontrada"
              emptyDescription="Importe um produto do TikTok Shop ou crie sua primeira campanha de vídeo."
              columns={[
                {
                  key: 'product',
                  header: 'Produto / Loja',
                  render: (p) => (
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{p.name}</p>
                      <p className="text-[11px] text-faint">
                        {p.sellerName} · {formatBRL(p.priceBrl)}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'videos',
                  header: 'Vídeos / Meta',
                  render: (p) => (
                    <span className="font-mono font-semibold text-ink">
                      {p.validVideosCount} / {p.targetValidVideos}
                    </span>
                  ),
                },
                {
                  key: 'minScore',
                  header: 'Pontuação mín.',
                  render: (p) => <span className="font-mono">{p.minScoreRequired} pts</span>,
                },
                {
                  key: 'commission',
                  header: 'Evolução da Comissão',
                  render: (p) => {
                    const readyFor15 =
                      p.validVideosCount >= p.targetValidVideos && !p.upgraded15Confirmed;
                    if (p.upgraded15Confirmed) {
                      return <StatusText tone="success" label="Comissão 15% ativa" />;
                    }
                    if (readyFor15) {
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPrefillCommissionProductId(p.id);
                            setCampaignsSection('tiktok_official');
                          }}
                          className="min-h-[36px] rounded-full bg-gradient-to-br from-ink to-ink px-3.5 py-1 text-xs font-semibold text-white hover:from-brand-strong hover:to-ink"
                        >
                          Configurar {p.elevatedCommissionPct}% no TikTok
                        </button>
                      );
                    }
                    return (
                      <StatusText
                        tone="neutral"
                        label={`Em progresso (${p.baseCommissionPct}%)`}
                      />
                    );
                  },
                },
              ]}
              renderMobileCard={(p) => {
                const readyFor15 =
                  p.validVideosCount >= p.targetValidVideos && !p.upgraded15Confirmed;
                return (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink">{p.name}</p>
                        <p className="text-xs text-faint">
                          {p.sellerName} · {formatBRL(p.priceBrl)}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold text-ink shrink-0">
                        {p.validVideosCount}/{p.targetValidVideos} víd.
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line">
                      <span className="text-xs text-faint font-mono">
                        Pontuação ≥ {p.minScoreRequired} pts
                      </span>
                      {p.upgraded15Confirmed ? (
                        <StatusText tone="success" label="Comissão confirmada no TikTok" />
                      ) : readyFor15 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPrefillCommissionProductId(p.id);
                            setCampaignsSection('tiktok_official');
                          }}
                          className="min-h-[40px] rounded-full bg-gradient-to-br from-ink to-ink px-4 py-1.5 text-xs font-semibold text-white"
                        >
                          Configurar {p.elevatedCommissionPct}% no TikTok
                        </button>
                      ) : (
                        <StatusText tone="neutral" label={`Base ${p.baseCommissionPct}%`} />
                      )}
                    </div>
                  </div>
                );
              }}
            />

            {/* Active Auctions Control */}
            {state.sampleOpportunities.some((o) => o.mode === 'auction') && (
            <div className="rounded-2xl border border-line bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Gavel className="h-4 w-4 text-ink" />
                <h2 className="text-sm font-bold text-ink">
                  Leilões de Amostras (Seleção Ponderada 40/30/20/10)
                </h2>
              </div>
              <div className="space-y-3">
                {state.sampleOpportunities
                  .filter((o) => o.mode === 'auction')
                  .map((opp) => (
                    <div
                      key={opp.id}
                      className="rounded-xl border border-line p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="text-sm font-bold text-ink">{opp.productName}</p>
                        <div className="text-faint mt-0.5 flex flex-wrap items-center gap-2">
                          <span>
                            {opp.bids.length} lance(s) · {opp.unitsRemaining}/{opp.unitsTotal} un
                          </span>
                          <StatusText
                            tone={opp.status === 'aberta' ? 'success' : 'neutral'}
                            label={opp.status}
                          />
                        </div>
                      </div>
                      {opp.status === 'aberta' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              title: 'Encerrar leilão e selecionar vencedores',
                              description: `Deseja selecionar os criadores vencedores para "${opp.productName}"? Os demais participantes receberão 100% das Moedas de volta.`,
                              confirmLabel: 'Selecionar vencedores',
                              tone: 'emerald',
                              onConfirm: () => selectSampleAuctionWinners(opp.id),
                            })
                          }
                          className="min-h-[42px] rounded-full bg-ink px-5 py-2 font-semibold text-white hover:bg-brand-strong transition-colors shrink-0"
                        >
                          Selecionar vencedores e devolver moedas
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </div>
            )}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: TRANSMISSÕES AO VIVO */}
        {subTab === 'lives' && (
          <div className="space-y-6">
            <PageHeader
              title="Campanhas de Transmissão ao Vivo"
              description="Lance campanhas patrocinadas de LIVE e aprove, recuse ou negocie pedidos de impulso recebidos."
            />

            <form
              onSubmit={handleCreateLiveCamp}
              className="rounded-xl border border-line bg-white p-5 space-y-4"
            >
              <h2 className="text-sm font-bold text-ink">
                Criar Campanha Patrocinada de Transmissão ao Vivo
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Título da campanha ao vivo *
                  </label>
                  <input aria-label="Título da campanha ao vivo"
                    type="text"
                    required
                    value={lcpTitle}
                    onChange={(e) => setLcpTitle(e.target.value)}
                    placeholder="Ex.: Maratona Skincare de Inverno"
                    className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Produto em destaque
                  </label>
                  <input aria-label="Produto em destaque"
                    type="text"
                    value={lcpProd}
                    onChange={(e) => setLcpProd(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Patrocínio</label>
                  <select aria-label="Patrocínio"
                    value={lcpSponsor}
                    onChange={(e) =>
                      setLcpSponsor(
                        e.target.value as 'Seller' | 'Plataforma' | 'Seller + Plataforma'
                      )
                    }
                    className="min-h-[44px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
                  >
                    <option value="Seller">Lojista</option>
                    <option value="Seller + Plataforma">Lojista + Plataforma</option>
                    <option value="Plataforma">Plataforma</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Subsídio (%)</label>
                  <input aria-label="Subsídio (%)"
                    type="number"
                    inputMode="numeric"
                    value={lcpSubsidy}
                    onChange={(e) => setLcpSubsidy(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Comissão (%)</label>
                  <input aria-label="Comissão (%)"
                    type="number"
                    inputMode="numeric"
                    value={lcpCommission}
                    onChange={(e) => setLcpCommission(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Bônus (Moedas CC)
                  </label>
                  <input aria-label="Bônus (Moedas CC)"
                    type="number"
                    inputMode="numeric"
                    value={lcpBonusCC}
                    onChange={(e) => setLcpBonusCC(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="min-h-[44px] w-full rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
                  >
                    Publicar Campanha ao Vivo
                  </button>
                </div>
              </div>
            </form>

            <div className="rounded-xl border border-line bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-ink">
                Solicitações de Impulso ao Vivo Recebidas ({state.liveBoosts.length})
              </h2>
              {state.liveBoosts.length === 0 ? (
                <EmptyState
                  title="Nenhuma solicitação de impulso"
                  description="Quando criadores solicitarem apoio para transmissões ao vivo, aparecerão aqui."
                />
              ) : (
                state.liveBoosts.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl border border-line p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-ink">
                          {b.creatorName} · {b.format}
                        </p>
                        <p className="text-muted mt-0.5">
                          {b.plannedLives} transmissões ({b.durationMinutes} min) · Agenda:{' '}
                          {b.scheduleText} · Audiência est.: {b.estimatedAudience}
                        </p>
                      </div>
                      <StatusText
                        tone={
                          b.status === 'aprovada'
                            ? 'success'
                            : b.status === 'recusada'
                            ? 'danger'
                            : 'warning'
                        }
                        label={b.status}
                      />
                    </div>

                    {b.status === 'pendente' && (
                      <div className="grid grid-cols-1 gap-2 border-t border-subtle pt-3 sm:grid-cols-12">
                        <select
                          value={boostSponsor}
                          onChange={(e) =>
                            setBoostSponsor(e.target.value as LiveBoostRequest['sponsor'])
                          }
                          className="sm:col-span-3 min-h-[42px] rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="Seller">Patrocínio: Lojista</option>
                          <option value="Seller + Plataforma">Lojista + Plataforma</option>
                          <option value="Plataforma">Plataforma</option>
                        </select>
                        <input aria-label="R$"
                          type="number"
                          inputMode="numeric"
                          value={boostBudget}
                          onChange={(e) => setBoostBudget(e.target.value)}
                          className="sm:col-span-2 min-h-[42px] rounded-lg border border-line px-2.5 py-1.5 font-mono text-xs"
                          placeholder="R$"
                        />
                        <input aria-label="Nota ou contraproposta opcional"
                          type="text"
                          value={boostNote}
                          onChange={(e) => setBoostNote(e.target.value)}
                          placeholder="Nota ou contraproposta opcional"
                          className="sm:col-span-4 min-h-[42px] rounded-lg border border-line px-2.5 py-1.5 text-xs"
                        />
                        <div className="sm:col-span-3 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              respondLiveBoost(
                                b.id,
                                'aprovada',
                                boostSponsor,
                                Number(boostBudget),
                                boostNote
                              )
                            }
                            className="flex-1 min-h-[42px] rounded-full bg-gradient-to-br from-ink to-ink px-4 py-1.5 font-semibold text-white hover:from-brand-strong hover:to-ink"
                          >
                            Aprovar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              respondLiveBoost(
                                b.id,
                                'contraproposta',
                                boostSponsor,
                                Number(boostBudget),
                                boostNote || 'Ajuste de formato sugerido pelo lojista.'
                              )
                            }
                            className="flex-1 min-h-[42px] rounded-lg bg-warning px-3 py-1.5 font-semibold text-white hover:bg-warning"
                          >
                            Propor
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Recusar solicitação de impulso',
                                description: `Deseja recusar o pedido de impulso de ${b.creatorName}?`,
                                confirmLabel: 'Recusar pedido',
                                tone: 'danger',
                                onConfirm: () =>
                                  respondLiveBoost(b.id, 'recusada', boostSponsor, 0, boostNote),
                              })
                            }
                            className="min-h-[42px] rounded-lg border border-danger/25 px-3 py-1.5 font-semibold text-danger hover:bg-danger-soft"
                          >
                            Recusar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 7: CRIADORES E AVALIAÇÕES */}
        {subTab === 'creators' && (
          <div className="space-y-6">
            <PageHeader
              title="Criadores, Pontuação e Avaliações"
              description="Defina a pontuação mínima das suas campanhas, filtre criadores por nicho/vendas e registre avaliações de entrega."
            />

            {/* Campaign minScore Editor */}
            <div className="rounded-xl border border-line bg-white p-5">
              <h2 className="text-sm font-bold text-ink mb-3">
                Pontuação Mínima por Campanha
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {state.products.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-xs"
                  >
                    <span className="font-medium text-ink truncate flex-1 min-w-[140px]">
                      {p.name}
                    </span>
                    <select
                      value={p.minScoreRequired}
                      onChange={(e) => updateProductMinScore(p.id, Number(e.target.value))}
                      className="min-h-[38px] rounded-lg border border-line bg-white px-2.5 py-1 font-mono text-xs shrink-0"
                    >
                      <option value={0}>0 pts (Bronze+)</option>
                      <option value={400}>400 pts (Prata+)</option>
                      <option value={600}>600 pts (Ouro+)</option>
                      <option value={800}>800 pts (Diamante)</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Combined Filters */}
            <div className="rounded-xl border border-line bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-ink">Filtros Combinados de Criadores</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
                <div>
                  <label className="mb-1 block text-faint">Pontuação mínima</label>
                  <select aria-label="Pontuação mínima"
                    value={minScoreFilter}
                    onChange={(e) => setMinScoreFilter(Number(e.target.value))}
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5 font-mono"
                  >
                    <option value={0}>Todos (0+)</option>
                    <option value={400}>Prata (400+)</option>
                    <option value={600}>Ouro (600+)</option>
                    <option value={800}>Diamante (800+)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-faint">Nicho</label>
                  <select aria-label="Nicho"
                    value={nicheFilter}
                    onChange={(e) => setNicheFilter(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5"
                  >
                    <option value="Todos">Todos os nichos</option>
                    <option value="Beleza & Skincare">Beleza & Skincare</option>
                    <option value="Tech & Áudio">Tecnologia e Áudio</option>
                    <option value="Fitness & Hidratação">Fitness e Hidratação</option>
                    <option value="Casa & Cozinha">Casa e Cozinha</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-faint">Histórico ao Vivo</label>
                  <select aria-label="Histórico ao Vivo"
                    value={liveFilter}
                    onChange={(e) => setLiveFilter(e.target.value as 'todos' | 'com_live')}
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5"
                  >
                    <option value="todos">Todos</option>
                    <option value="com_live">Com transmissões ao vivo</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-faint">Vendas mínimas (R$)</label>
                  <input aria-label="Vendas mínimas (R$)"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={500}
                    value={minGmvFilter}
                    onChange={(e) => setMinGmvFilter(Number(e.target.value))}
                    className="min-h-[42px] w-full rounded-lg border border-line px-2.5 py-1.5 font-mono"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-faint">Estado (UF)</label>
                  <select
                    aria-label="Estado (UF)"
                    value={ufFilter}
                    onChange={(e) => setUfFilter(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-line bg-white px-2.5 py-1.5 font-mono"
                  >
                    <option value="Todos">Todos os estados</option>
                    {['SP', 'RJ', 'MG', 'PR', 'RS', 'SC', 'BA', 'PE', 'CE', 'GO', 'DF'].map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-faint">Mín. amostras aceitas</label>
                  <input
                    aria-label="Mín. amostras aceitas"
                    type="number"
                    min={0}
                    value={minSamplesFilter}
                    onChange={(e) => setMinSamplesFilter(Number(e.target.value))}
                    className="min-h-[42px] w-full rounded-lg border border-line px-2.5 py-1.5 font-mono"
                  />
                </div>

                <label className="flex min-h-[42px] items-center gap-2 pt-2 lg:pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={availFilter}
                    onChange={(e) => setAvailFilter(e.target.checked)}
                    className="h-4 w-4 rounded border-line accent-ink"
                  />
                  <span className="text-muted font-medium">Disponível p/ amostras</span>
                </label>
              </div>
            </div>

            <DataTable<CreatorRecord>
              rows={filteredCreators}
              rowKey={(c) => c.id}
              searchPlaceholder="Buscar criador por nome ou @tiktok..."
              searchPredicate={(c, q) =>
                c.name.toLowerCase().includes(q) ||
                c.tiktokHandle.toLowerCase().includes(q) ||
                c.niches.join(' ').toLowerCase().includes(q)
              }
              onRowClick={(c) => setReviewCreator(c)}
              emptyTitle="Nenhum criador com esses filtros"
              emptyDescription="Reduza a pontuação mínima ou altere o filtro de nicho para visualizar mais criadores."
              columns={[
                {
                  key: 'creator',
                  header: 'Criador',
                  render: (c) => {
                    const score = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
                    const level = getScoreLevel(score, state.scoreLevels);
                    return (
                      <div className="flex items-center gap-2.5">
                        <CreatorScoreEmblem levelId={level.id} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">{c.name}</p>
                          <p className="text-[11px] text-faint truncate">
                            {c.tiktokHandle} · {c.niches.slice(0, 2).join(', ')}
                          </p>
                        </div>
                      </div>
                    );
                  },
                },
                {
                  key: 'metrics',
                  header: 'Produção & Vendas',
                  render: (c) => (
                    <div className="text-xs">
                      <p className="font-mono font-semibold text-ink">
                        {formatBRL(c.gmvTotalBrl)}
                      </p>
                      <p className="text-[11px] text-faint">
                        {c.validVideosTotal} vídeos · {c.liveCount} lives
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'score',
                  header: 'Pontuação',
                  render: (c) => {
                    const score = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
                    const level = getScoreLevel(score, state.scoreLevels);
                    return (
                      <div>
                        <p className="font-mono font-bold text-ink">{score} pts</p>
                        <p className="text-[11px] font-medium text-success">{level.name}</p>
                      </div>
                    );
                  },
                },
                {
                  key: 'action',
                  header: 'Ação',
                  align: 'right',
                  render: (c) => (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReviewCreator(c);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                    >
                      <Star className="h-3.5 w-3.5 text-warning" />
                      Avaliar
                    </button>
                  ),
                },
              ]}
              renderMobileCard={(c) => {
                const score = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
                const level = getScoreLevel(score, state.scoreLevels);
                return (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CreatorScoreEmblem levelId={level.id} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-ink truncate">{c.name}</p>
                          <p className="text-xs text-faint truncate">{c.tiktokHandle}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-ink">{score} pts</p>
                        <p className="text-[11px] font-semibold text-success">{level.name}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted pt-2 border-t border-subtle">
                      <span>
                        {c.validVideosTotal} víd. · {c.liveCount} lives ·{' '}
                        <strong className="font-mono text-ink">{formatBRL(c.gmvTotalBrl)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReviewCreator(c);
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-line bg-white px-3 py-1.5 font-semibold text-ink"
                      >
                        <Star className="h-3.5 w-3.5 text-warning" />
                        Avaliar
                      </button>
                    </div>
                  </div>
                );
              }}
            />
          </div>
        )}
      </MansoryAppShell>

      {/* Creator Evaluation Drawer */}
      <DetailDrawer
        open={Boolean(reviewCreator)}
        onClose={() => setReviewCreator(null)}
        title={reviewCreator ? `Avaliar ${reviewCreator.name}` : 'Avaliar Criador'}
        subtitle={
          reviewCreator
            ? `${reviewCreator.tiktokHandle} · Impacta a Pontuação do Criador em tempo real`
            : undefined
        }
        footer={
          reviewCreator ? (
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewCreator(null)}
                className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-semibold text-muted hover:bg-subtle"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  submitSellerReview({
                    creatorId: reviewCreator.id,
                    sellerName: activeSellerStore.name,
                    stars: reviewStars,
                    campaignTitle: reviewCampaignTitle,
                    comment: reviewComment || 'Avaliação registrada pelo lojista.',
                  });
                  setReviewCreator(null);
                  setReviewComment('');
                }}
                className="min-h-[44px] rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
              >
                Confirmar Avaliação
              </button>
            </div>
          ) : null
        }
      >
        {reviewCreator && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-subtle p-3.5 text-xs">
              <div>
                <p className="text-faint">Vídeos válidos</p>
                <p className="mt-0.5 font-mono text-base font-bold text-ink">
                  {reviewCreator.validVideosTotal}
                </p>
              </div>
              <div>
                <p className="text-faint">Vendas atribuídas</p>
                <p className="mt-0.5 font-mono text-base font-bold text-success">
                  {formatBRL(reviewCreator.gmvTotalBrl)}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-faint">Nichos</p>
                <p className="mt-0.5 font-medium text-ink">
                  {reviewCreator.niches.join(', ') || 'Geral'}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">
                Classificação da entrega (1★ a 5★)
              </label>
              <select aria-label="Classificação da entrega (1★ a 5★)"
                value={reviewStars}
                onChange={(e) => setReviewStars(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                className="min-h-[44px] w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
              >
                <option value={5}>5 ★ — Entrega excepcional (+4 pts)</option>
                <option value={4}>4 ★ — Boa entrega (+2 pts)</option>
                <option value={3}>3 ★ — Regular (0 pts)</option>
                <option value={2}>2 ★ — Abaixo das diretrizes (-3 pts)</option>
                <option value={1}>1 ★ — Descumprimento (-6 pts)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">
                Campanha avaliada
              </label>
              <input aria-label="Campanha avaliada"
                type="text"
                value={reviewCampaignTitle}
                onChange={(e) => setReviewCampaignTitle(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-line px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">
                Comentário objetivo
              </label>
              <textarea aria-label="Comentário objetivo"
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Descreva a qualidade do vídeo, cumprimento do roteiro e prazos..."
                className="w-full rounded-xl border border-line bg-subtle px-3.5 py-2 text-sm text-ink focus:border-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>
        )}
      </DetailDrawer>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          confirmAction?.onConfirm();
          setConfirmAction(null);
        }}
        title={confirmAction?.title || ''}
        description={confirmAction?.description || ''}
        confirmLabel={confirmAction?.confirmLabel || 'Confirmar'}
        tone={confirmAction?.tone || 'emerald'}
      />
    </>
  );
}
