import { useEffect, useMemo, useState } from 'react';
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
import { CreatorRecord, LiveBoostRequest, ProductItem } from '../state/types.ts';
import { useCreatorRewardsStore } from '../state/useCreatorRewardsStore.tsx';
import { useFirebaseAuth } from '../state/FirebaseAuthContext.tsx';
import { formatBRL, safeHttpHref } from '../lib/format.ts';
import {
  DASHBOARD_MEDIA,
  DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY,
} from '../lib/dashboardMedia.ts';
import { CreatorScoreEmblem } from './CreatorScoreEmblem.tsx';
import { CompleteBrandOnboardingModal } from './CompleteOnboardingModals.tsx';
import {
  SellerCampaignWalletTab,
  SellerCreatorMatchingTab,
  SellerPlansTab,
} from './seller/SellerPlansWalletMatching.tsx';
import { TikTokShopRealOnboardingTab } from './seller/TikTokShopRealOnboardingTab.tsx';
import { TikTokExternalCampaignsPanel } from './seller/TikTokExternalCampaignsPanel.tsx';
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
  onReturnToSite?: () => void;
}

export function SellerModeView({ onReturnToSite }: SellerModeViewProps = {}) {
  const { user, isAdmin, signInWithGoogle, logout } = useFirebaseAuth();
  const {
    state,
    brandOnboardingDraft,
    activeSellerStore,
    activeSellerPlan,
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
  const [completeBrandOpen, setCompleteBrandOpen] = useState(false);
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

  // New Coupon Form
  const [cpnTitle, setCpnTitle] = useState('Cupom R$ 25 de desconto');
  const [cpnDiscount, setCpnDiscount] = useState('25');
  const [cpnCostCC, setCpnCostCC] = useState('18');
  const [cpnQuota, setCpnQuota] = useState('20');
  const [showCpnForm, setShowCpnForm] = useState(false);

  // New Sample Form
  const [smpMode, setSmpMode] = useState<'auction' | 'full_redemption'>('auction');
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

  const realStores = state.stores.filter((s) => s.isRealRegistered);
  const realProducts = state.products.filter((p) => p.isRealImported);
  const totalVideosValid = state.products.reduce((s, p) => s + p.validVideosCount, 0);
  const pendingVideosCount = state.videos.filter((v) => v.status === 'revisao_humana').length;
  const totalGmv = state.creators.reduce((s, c) => s + c.gmvTotalBrl, 0);
  const pendingBoostsCount = state.liveBoosts.filter((b) => b.status === 'pendente').length;
  const readyFor15Products = state.products.filter(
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
      return true;
    });
  }, [state.creators, state.scoreWeights, minScoreFilter, nicheFilter, liveFilter, minGmvFilter, availFilter]);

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
    if (!campName.trim()) return;
    createVideoCampaign({
      name: campName,
      category: campCategory,
      storeId: activeSellerStore.id,
      sellerName: activeSellerStore.name,
      priceBrl: Number(campPrice),
      affiliateLink: campLink,
      dailyLimit: Number(campDailyLimit),
      targetValidVideos: Number(campTargetVideos),
      minScoreRequired: Number(campMinScore),
      imageUrl:
        DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY[campCategory] || DASHBOARD_MEDIA.productSerum,
    });
    setCampName('');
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
            <div className="flex items-center justify-between text-[#6E7080]">
              <span>Carteira Segregada</span>
              <Wallet className="h-3.5 w-3.5 text-[#0B1530]" />
            </div>
            <p className="font-mono text-base font-bold tabular-nums text-[#0F1016]">
              {formatBRL(state.campaignWalletBalanceBrl)}
            </p>
            <p className="text-[11px] text-[#6E7080]">
              Plano <strong className="text-[#0F1016]">{activeSellerPlan.name}</strong> · Taxa{' '}
              <span className="font-mono">{activeSellerPlan.rechargeFeePct}%</span>
            </p>
            <button
              type="button"
              onClick={() => setSubTab('wallet')}
              className="w-full min-h-[38px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
            >
              Recarregar carteira
            </button>
          </div>
        }
      >
        {/* Single Consolidated Brand Onboarding Notice */}
        {activeSellerStore.onboardingPending && (
          <ConsolidatedStatusNotice
            tone="warning"
            statusLabel="Pendência de cadastro da marca · Etapa 2 de 2"
            title={`Conclua os dados de ${activeSellerStore.name} para ativar vitrine e campanhas`}
            completedItems={['Acesso ao Portal do Lojista liberado']}
            pendingItems={['CNPJ e categoria', 'Link TikTok Shop', 'Comissão média e amostras']}
            actionLabel="Concluir cadastro da marca"
            onAction={() => setCompleteBrandOpen(true)}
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
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
                  >
                    Loja no TikTok Shop <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : undefined
              }
              primaryAction={
                <button
                  type="button"
                  onClick={() => setSubTab('tiktok_import')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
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
                value={formatBRL(state.campaignWalletBalanceBrl)}
                hint={`Plano ${activeSellerPlan.name} (${activeSellerPlan.rechargeFeePct}% recarga)`}
                tone="emerald"
                onClick={() => setSubTab('wallet')}
              />
              <KpiCard
                label="Produtos & Campanhas"
                value={state.products.length}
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
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F1016]">
                    Pendências de Campanhas & Amostras
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSubTab('campaigns')}
                    className="text-xs font-semibold text-[#0B1530] hover:underline"
                  >
                    Abrir tudo
                  </button>
                </div>

                {readyFor15Products.length === 0 && openAuctions.length === 0 ? (
                  <p className="text-xs text-[#6E7080] py-3">
                    Nenhuma evolução de comissão para 15% ou leilão pendente no momento.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {readyFor15Products.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0B1530]/20 bg-[#0B1530]/[0.04] p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F1016] truncate">{p.name}</p>
                          <p className="text-[#4A4B57]">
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
                          className="min-h-[38px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-1.5 font-semibold text-white hover:from-[#132652] hover:to-[#0B1530] shrink-0"
                        >
                          Configurar {p.elevatedCommissionPct}% no TikTok
                        </button>
                      </div>
                    ))}
                    {openAuctions.slice(0, 3).map((opp) => (
                      <div
                        key={opp.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F1016] truncate">{opp.productName}</p>
                          <p className="text-[#6E7080]">
                            Leilão aberto · {opp.bids.length} lance(s) · {opp.unitsRemaining} un.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSubTab('campaigns')}
                          className="min-h-[38px] rounded-full border border-[#E2E8F0] bg-white px-4 py-1.5 font-semibold text-[#0F1016] hover:bg-[#F1F5FA] shrink-0"
                        >
                          Gerenciar leilão
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#0F1016]">
                  Impulsos ao Vivo & Diretório de Criadores
                </h2>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5">
                    <p className="text-[#6E7080]">Pedidos de Impulso Live</p>
                    <p className="mt-1 font-mono text-xl font-bold text-[#0F1016]">
                      {pendingBoostsCount}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubTab('lives')}
                      className="mt-2 font-semibold text-[#0B1530] hover:underline"
                    >
                      Analisar pedidos →
                    </button>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5">
                    <p className="text-[#6E7080]">Criadores elegíveis</p>
                    <p className="mt-1 font-mono text-xl font-bold text-[#0F1016]">
                      {state.creators.length}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubTab('creators')}
                      className="mt-2 font-semibold text-[#0B1530] hover:underline"
                    >
                      Filtrar e avaliar →
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-[#6E7080] leading-relaxed">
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
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA]"
                    >
                      <PlusCircle className="h-4 w-4" /> Cupom CC
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSmpForm((v) => !v)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA]"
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
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                  >
                    <PlusCircle className="h-4 w-4" /> Nova Campanha de Vídeo
                  </button>
                ) : undefined
              }
            />

            {/* Clear Separation: Official TikTok Shop Flow vs Internal Mansory CC Benefits */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F1F5FA] p-1 w-fit">
              <button
                type="button"
                onClick={() => setCampaignsSection('tiktok_official')}
                className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition ${
                  campaignsSection === 'tiktok_official'
                    ? 'bg-[#0F1016] text-white shadow-xs'
                    : 'text-[#4A4B57] hover:text-[#0F1016]'
                }`}
              >
                Operações Oficiais TikTok Shop ({state.commissionCampaigns.length + state.officialCoupons.length + state.sampleCampaigns.length})
              </button>
              <button
                type="button"
                onClick={() => setCampaignsSection('mansory_cc')}
                className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition ${
                  campaignsSection === 'mansory_cc'
                    ? 'bg-[#0F1016] text-white shadow-xs'
                    : 'text-[#4A4B57] hover:text-[#0F1016]'
                }`}
              >
                Benefícios Internos Mansory · Moedas CC ({state.products.length})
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
                className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">Nova Campanha de Vídeo</h3>
                  <button
                    type="button"
                    onClick={() => setShowCampForm(false)}
                    className="text-xs font-medium text-gray-500 hover:text-gray-900"
                  >
                    Fechar
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Nome do produto TikTok Shop *
                    </label>
                    <input
                      type="text"
                      required
                      value={campName}
                      onChange={(e) => setCampName(e.target.value)}
                      placeholder="Ex.: Sérum Vitamina C 15%"
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0B1530] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Categoria</label>
                    <input
                      type="text"
                      value={campCategory}
                      onChange={(e) => setCampCategory(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0B1530] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Preço (R$)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      value={campPrice}
                      onChange={(e) => setCampPrice(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-mono text-sm focus:border-[#0B1530] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Meta vídeos p/ 15%
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={campTargetVideos}
                      onChange={(e) => setCampTargetVideos(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-mono text-sm focus:border-[#0B1530] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Pontuação mínima (0–1000)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={campMinScore}
                      onChange={(e) => setCampMinScore(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 font-mono text-sm focus:border-[#0B1530] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Link oficial afiliado
                    </label>
                    <input
                      type="url"
                      inputMode="url"
                      value={campLink}
                      onChange={(e) => setCampLink(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0B1530] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="min-h-[44px] w-full rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                    >
                      Publicar Campanha
                    </button>
                  </div>
                </div>
              </form>
            )}

            {showCpnForm && (
              <form
                onSubmit={handleCreateCoupon}
                className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">Lançar Cupom de Criador</h3>
                  <button
                    type="button"
                    onClick={() => setShowCpnForm(false)}
                    className="text-xs font-medium text-gray-500 hover:text-gray-900"
                  >
                    Fechar
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Título do cupom *
                    </label>
                    <input
                      type="text"
                      required
                      value={cpnTitle}
                      onChange={(e) => setCpnTitle(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Desconto (R$)</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={cpnDiscount}
                      onChange={(e) => setCpnDiscount(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Custo (CC)</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={cpnCostCC}
                      onChange={(e) => setCpnCostCC(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="min-h-[44px] w-full rounded-lg bg-gray-900 px-4 py-2 text-xs font-semibold text-white hover:bg-gray-800"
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
                className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">Publicar Amostra ou Leilão</h3>
                  <button
                    type="button"
                    onClick={() => setShowSmpForm(false)}
                    className="text-xs font-medium text-gray-500 hover:text-gray-900"
                  >
                    Fechar
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Modalidade</label>
                    <select
                      value={smpMode}
                      onChange={(e) => setSmpMode(e.target.value as 'auction' | 'full_redemption')}
                      className="min-h-[44px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="auction">Leilão de Amostra</option>
                      <option value="full_redemption">Resgate Integral</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-gray-700">
                      Produto da amostra *
                    </label>
                    <input
                      type="text"
                      required
                      value={smpName}
                      onChange={(e) => setSmpName(e.target.value)}
                      placeholder="Nome do produto"
                      className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">CC mín./resgate</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={smpCostCC}
                      onChange={(e) => setSmpCostCC(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Unidades</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={smpUnits}
                      onChange={(e) => setSmpUnits(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="min-h-[44px] w-full rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                    >
                      Publicar
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Campaigns & 15% upgrades DataTable */}
            <DataTable<ProductItem>
              rows={state.products}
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
                      <p className="font-semibold text-gray-900">{p.name}</p>
                      <p className="text-[11px] text-gray-500">
                        {p.sellerName} · {formatBRL(p.priceBrl)}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'videos',
                  header: 'Vídeos / Meta',
                  render: (p) => (
                    <span className="font-mono font-semibold text-gray-900">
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
                          className="min-h-[36px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-3.5 py-1 text-xs font-semibold text-white hover:from-[#132652] hover:to-[#0B1530]"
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
                        <p className="text-sm font-bold text-[#0F1016]">{p.name}</p>
                        <p className="text-xs text-[#6E7080]">
                          {p.sellerName} · {formatBRL(p.priceBrl)}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold text-[#0F1016] shrink-0">
                        {p.validVideosCount}/{p.targetValidVideos} víd.
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]">
                      <span className="text-xs text-[#6E7080] font-mono">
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
                          className="min-h-[40px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-1.5 text-xs font-semibold text-white"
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
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Gavel className="h-4 w-4 text-[#0B1530]" />
                <h2 className="text-sm font-bold text-[#0F1016]">
                  Leilões de Amostras (Seleção Ponderada 40/30/20/10)
                </h2>
              </div>
              <div className="space-y-3">
                {state.sampleOpportunities
                  .filter((o) => o.mode === 'auction')
                  .map((opp) => (
                    <div
                      key={opp.id}
                      className="rounded-xl border border-[#E2E8F0] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#0F1016]">{opp.productName}</p>
                        <div className="text-[#6E7080] mt-0.5 flex flex-wrap items-center gap-2">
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
                          className="min-h-[42px] rounded-full bg-[#0F1016] px-5 py-2 font-semibold text-white hover:bg-[#132652] transition-colors shrink-0"
                        >
                          Selecionar vencedores e devolver moedas
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </div>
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
              className="rounded-xl border border-gray-200 bg-white p-5 space-y-4"
            >
              <h2 className="text-sm font-bold text-gray-900">
                Criar Campanha Patrocinada de Transmissão ao Vivo
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Título da campanha ao vivo *
                  </label>
                  <input
                    type="text"
                    required
                    value={lcpTitle}
                    onChange={(e) => setLcpTitle(e.target.value)}
                    placeholder="Ex.: Maratona Skincare de Inverno"
                    className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Produto em destaque
                  </label>
                  <input
                    type="text"
                    value={lcpProd}
                    onChange={(e) => setLcpProd(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Patrocínio</label>
                  <select
                    value={lcpSponsor}
                    onChange={(e) =>
                      setLcpSponsor(
                        e.target.value as 'Seller' | 'Plataforma' | 'Seller + Plataforma'
                      )
                    }
                    className="min-h-[44px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Seller">Lojista</option>
                    <option value="Seller + Plataforma">Lojista + Plataforma</option>
                    <option value="Plataforma">Plataforma</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Subsídio (%)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={lcpSubsidy}
                    onChange={(e) => setLcpSubsidy(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Comissão (%)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={lcpCommission}
                    onChange={(e) => setLcpCommission(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Bônus (Moedas CC)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={lcpBonusCC}
                    onChange={(e) => setLcpBonusCC(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="min-h-[44px] w-full rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                  >
                    Publicar Campanha ao Vivo
                  </button>
                </div>
              </div>
            </form>

            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-gray-900">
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
                    className="rounded-xl border border-gray-200 p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-gray-900">
                          {b.creatorName} · {b.format}
                        </p>
                        <p className="text-gray-600 mt-0.5">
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
                      <div className="grid grid-cols-1 gap-2 border-t border-gray-100 pt-3 sm:grid-cols-12">
                        <select
                          value={boostSponsor}
                          onChange={(e) =>
                            setBoostSponsor(e.target.value as LiveBoostRequest['sponsor'])
                          }
                          className="sm:col-span-3 min-h-[42px] rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="Seller">Patrocínio: Lojista</option>
                          <option value="Seller + Plataforma">Lojista + Plataforma</option>
                          <option value="Plataforma">Plataforma</option>
                        </select>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={boostBudget}
                          onChange={(e) => setBoostBudget(e.target.value)}
                          className="sm:col-span-2 min-h-[42px] rounded-lg border border-gray-200 px-2.5 py-1.5 font-mono text-xs"
                          placeholder="R$"
                        />
                        <input
                          type="text"
                          value={boostNote}
                          onChange={(e) => setBoostNote(e.target.value)}
                          placeholder="Nota ou contraproposta opcional"
                          className="sm:col-span-4 min-h-[42px] rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs"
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
                            className="flex-1 min-h-[42px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-1.5 font-semibold text-white hover:from-[#132652] hover:to-[#0B1530]"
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
                            className="flex-1 min-h-[42px] rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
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
                            className="min-h-[42px] rounded-lg border border-red-200 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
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
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <h2 className="text-sm font-bold text-gray-900 mb-3">
                Pontuação Mínima por Campanha
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {state.products.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 p-3 text-xs"
                  >
                    <span className="font-medium text-gray-900 truncate flex-1 min-w-[140px]">
                      {p.name}
                    </span>
                    <select
                      value={p.minScoreRequired}
                      onChange={(e) => updateProductMinScore(p.id, Number(e.target.value))}
                      className="min-h-[38px] rounded-lg border border-gray-200 bg-white px-2.5 py-1 font-mono text-xs shrink-0"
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
            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-gray-900">Filtros Combinados de Criadores</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
                <div>
                  <label className="mb-1 block text-gray-500">Pontuação mínima</label>
                  <select
                    value={minScoreFilter}
                    onChange={(e) => setMinScoreFilter(Number(e.target.value))}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 font-mono"
                  >
                    <option value={0}>Todos (0+)</option>
                    <option value={400}>Prata (400+)</option>
                    <option value={600}>Ouro (600+)</option>
                    <option value={800}>Diamante (800+)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-gray-500">Nicho</label>
                  <select
                    value={nicheFilter}
                    onChange={(e) => setNicheFilter(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="Todos">Todos os nichos</option>
                    <option value="Beleza & Skincare">Beleza & Skincare</option>
                    <option value="Tech & Áudio">Tecnologia e Áudio</option>
                    <option value="Fitness & Hidratação">Fitness e Hidratação</option>
                    <option value="Casa & Cozinha">Casa e Cozinha</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-gray-500">Histórico ao Vivo</label>
                  <select
                    value={liveFilter}
                    onChange={(e) => setLiveFilter(e.target.value as 'todos' | 'com_live')}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5"
                  >
                    <option value="todos">Todos</option>
                    <option value="com_live">Com transmissões ao vivo</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-gray-500">Vendas mínimas (R$)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={500}
                    value={minGmvFilter}
                    onChange={(e) => setMinGmvFilter(Number(e.target.value))}
                    className="min-h-[42px] w-full rounded-lg border border-gray-200 px-2.5 py-1.5 font-mono"
                  />
                </div>

                <label className="flex min-h-[42px] items-center gap-2 pt-2 lg:pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={availFilter}
                    onChange={(e) => setAvailFilter(e.target.checked)}
                    className="h-4 w-4 rounded border-[#E2E8F0] accent-[#0B1530]"
                  />
                  <span className="text-gray-700 font-medium">Disponível p/ amostras</span>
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
                          <p className="font-semibold text-gray-900 truncate">{c.name}</p>
                          <p className="text-[11px] text-gray-500 truncate">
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
                      <p className="font-mono font-semibold text-gray-900">
                        {formatBRL(c.gmvTotalBrl)}
                      </p>
                      <p className="text-[11px] text-gray-500">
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
                        <p className="font-mono font-bold text-gray-900">{score} pts</p>
                        <p className="text-[11px] font-medium text-emerald-700">{level.name}</p>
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
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                    >
                      <Star className="h-3.5 w-3.5 text-amber-500" />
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
                          <p className="text-sm font-bold text-gray-900 truncate">{c.name}</p>
                          <p className="text-xs text-gray-500 truncate">{c.tiktokHandle}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-gray-900">{score} pts</p>
                        <p className="text-[11px] font-semibold text-emerald-700">{level.name}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-600 pt-2 border-t border-gray-100">
                      <span>
                        {c.validVideosTotal} víd. · {c.liveCount} lives ·{' '}
                        <strong className="font-mono text-gray-900">{formatBRL(c.gmvTotalBrl)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReviewCreator(c);
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 font-semibold text-gray-900"
                      >
                        <Star className="h-3.5 w-3.5 text-amber-500" />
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
                className="min-h-[44px] rounded-full border border-[#E2E8F0] bg-white px-5 py-2 text-sm font-semibold text-[#4A4B57] hover:bg-[#F1F5FA]"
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
                className="min-h-[44px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
              >
                Confirmar Avaliação
              </button>
            </div>
          ) : null
        }
      >
        {reviewCreator && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-xs">
              <div>
                <p className="text-gray-500">Vídeos válidos</p>
                <p className="mt-0.5 font-mono text-base font-bold text-gray-900">
                  {reviewCreator.validVideosTotal}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Vendas atribuídas</p>
                <p className="mt-0.5 font-mono text-base font-bold text-emerald-700">
                  {formatBRL(reviewCreator.gmvTotalBrl)}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-gray-500">Nichos</p>
                <p className="mt-0.5 font-medium text-gray-900">
                  {reviewCreator.niches.join(', ') || 'Geral'}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                Classificação da entrega (1★ a 5★)
              </label>
              <select
                value={reviewStars}
                onChange={(e) => setReviewStars(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                className="min-h-[44px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
              >
                <option value={5}>5 ★ — Entrega excepcional (+4 pts)</option>
                <option value={4}>4 ★ — Boa entrega (+2 pts)</option>
                <option value={3}>3 ★ — Regular (0 pts)</option>
                <option value={2}>2 ★ — Abaixo das diretrizes (-3 pts)</option>
                <option value={1}>1 ★ — Descumprimento (-6 pts)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                Campanha avaliada
              </label>
              <input
                type="text"
                value={reviewCampaignTitle}
                onChange={(e) => setReviewCampaignTitle(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                Comentário objetivo
              </label>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Descreva a qualidade do vídeo, cumprimento do roteiro e prazos..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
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

      <CompleteBrandOnboardingModal
        open={completeBrandOpen}
        store={activeSellerStore}
        onClose={() => setCompleteBrandOpen(false)}
      />
    </>
  );
}
