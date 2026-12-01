import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileVideo,
  Info,
  Megaphone,
  Radio,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
} from 'lucide-react';
import { StoreProfile } from '../../state/types.ts';
import {
  getProgressiveVideoTier,
  useCreatorRewardsStore,
} from '../../state/useCreatorRewardsStore.tsx';
import { safeHttpHref } from '../../lib/format.ts';
import { getDashboardImageObjectPosition } from '../../lib/dashboardMedia.ts';
import { DetailDrawer } from '../ui/MansoryUI.tsx';
import { useTrack } from '../../state/useTrack.ts';
import {
  findStoreForProduct,
  getProductsForStore,
  ProductAnglesPanel,
  ProductCard,
  VideoSubmissionWorkspace,
} from './ProductsSubmitTab.tsx';

export type StoresHubSection = 'ranking' | 'products' | 'submit';

interface StoreRankingTabProps {
  initialSection?: StoresHubSection;
  initialProductId?: string;
  navigationNonce?: number;
}

export function StoreRankingTab({
  initialSection = 'ranking',
  initialProductId,
  navigationNonce = 0,
}: StoreRankingTabProps) {
  const { state, activeCreator, activeCreatorScore } = useCreatorRewardsStore();
  const track = useTrack('creator');

  // Top-level integrated section inside Classificação de Lojas
  const [activeSection, setActiveSection] = useState<StoresHubSection>(initialSection);

  // Ranking filters & drill-down state
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [storeInnerTab, setStoreInnerTab] = useState<'products' | 'submit'>('products');

  // Unified catalog filters
  const [productSearch, setProductSearch] = useState('');

  // search_performed: debounced, and the typed text is NEVER recorded (privacy).
  useEffect(() => {
    if (productSearch.trim().length < 2) return;
    const t = setTimeout(() => track('search_performed', { page: 'products' }), 1200);
    return () => clearTimeout(t);
  }, [productSearch]);
  const [productStoreFilter, setProductStoreFilter] = useState<string>('all');

  // Shared product selection for angles & video submission
  const [selectedAnglesProductId, setSelectedAnglesProductId] = useState<string>(
    initialProductId || state.products[0]?.id || ''
  );
  const [selectedSubmitProductId, setSelectedSubmitProductId] = useState<string | undefined>(
    initialProductId || state.products[0]?.id
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inspectStore, setInspectStore] = useState<StoreProfile | null>(null);

  const anglesPanelRef = useRef<HTMLDivElement | null>(null);

  // Sync external navigation triggers (e.g. "+ Enviar Novo Vídeo" from Dashboard or CreatorScoreTab)
  useEffect(() => {
    if (navigationNonce === 0) return;
    setSelectedStoreId(null);
    setActiveSection(initialSection);
    if (initialProductId) {
      setSelectedSubmitProductId(initialProductId);
      setSelectedAnglesProductId(initialProductId);
    }
  }, [initialSection, initialProductId, navigationNonce]);

  const categories = useMemo(
    () => [
      'Todas',
      ...Array.from(
        new Set([...state.stores.map((s) => s.category), ...state.products.map((p) => p.category)])
      ),
    ],
    [state.stores, state.products]
  );

  const organicStores = useMemo(
    () =>
      [...state.stores]
        .filter((s) => selectedCategory === 'Todas' || s.category === selectedCategory)
        .sort((a, b) => b.organicScore - a.organicScore),
    [state.stores, selectedCategory]
  );

  const organicRankMap = useMemo(() => {
    const map = new Map<string, number>();
    organicStores.forEach((st, index) => map.set(st.id, index + 1));
    return map;
  }, [organicStores]);

  const sponsoredStores = useMemo(
    () =>
      state.stores.filter(
        (s) => s.isSponsoredHighlight && (selectedCategory === 'Todas' || s.category === selectedCategory)
      ),
    [state.stores, selectedCategory]
  );

  const selectedStore: StoreProfile | undefined = state.stores.find(
    (s) => s.id === selectedStoreId
  );

  const myVideosCount = state.videos.filter((v) => v.creatorId === activeCreator.id).length;
  const currentTier = getProgressiveVideoTier(
    activeCreator.validVideosTotal,
    state.economyConfig
  );

  const filteredCatalogProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return state.products.filter((p) => {
      if (selectedCategory !== 'Todas' && p.category !== selectedCategory) return false;
      if (productStoreFilter !== 'all') {
        const targetStore = state.stores.find((s) => s.id === productStoreFilter);
        if (targetStore) {
          const storeProds = getProductsForStore(targetStore, [p]);
          if (storeProds.length === 0) return false;
        }
      }
      if (q) {
        const match =
          p.name.toLowerCase().includes(q) ||
          p.sellerName.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [state.products, state.stores, selectedCategory, productStoreFilter, productSearch]);

  function copyLink(id: string, link: string) {
    navigator.clipboard?.writeText(link);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  function openStoreHub(storeId: string, innerTab: 'products' | 'submit' = 'products') {
    const store = state.stores.find((s) => s.id === storeId);
    setSelectedStoreId(storeId);
    setStoreInnerTab(innerTab);
    if (store) {
      const storeProds = getProductsForStore(store, state.products);
      if (storeProds[0]) {
        setSelectedAnglesProductId(storeProds[0].id);
        setSelectedSubmitProductId(storeProds[0].id);
      }
    }
  }

  function handleSelectAngles(productId: string) {
    setSelectedAnglesProductId(productId);
    track('product_viewed', { page: 'stores_hub', entityType: 'product', entityId: productId });
    setTimeout(() => {
      anglesPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
  }

  function handleSelectForSubmission(productId: string) {
    setSelectedSubmitProductId(productId);
    if (selectedStore) {
      setStoreInnerTab('submit');
    } else {
      setActiveSection('submit');
    }
  }

  // =========================================================================
  // VIEW A: SELECTED STORE INTEGRATED HUB (Store + Products + AI + Submit)
  // =========================================================================
  if (selectedStore) {
    const storeProducts = getProductsForStore(selectedStore, state.products);
    const storeProductIds = new Set(storeProducts.map((p) => p.id));
    const storeVideoCount = state.videos.filter(
      (v) => v.creatorId === activeCreator.id && storeProductIds.has(v.productId)
    ).length;

    const activeStoreAnglesProduct =
      storeProducts.find((p) => p.id === selectedAnglesProductId) || storeProducts[0];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedStoreId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar para Classificação de Lojas
          </button>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => setStoreInnerTab('products')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap shrink-0 transition ${
                storeInnerTab === 'products'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Produtos e Roteiros ({storeProducts.length})
            </button>
            <button
              type="button"
              onClick={() => setStoreInnerTab('submit')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap shrink-0 transition ${
                storeInnerTab === 'submit'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileVideo className="h-3.5 w-3.5" />
              Enviar Vídeo na Loja ({storeVideoCount})
            </button>
          </div>
        </div>

        {/* Storefront Banner */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="grid grid-cols-1 lg:grid-cols-3 items-stretch">
            <div className="relative h-52 lg:h-full bg-slate-100">
              <img
                src={selectedStore.bannerImageUrl}
                alt={selectedStore.name}
                referrerPolicy="no-referrer"
                className={`h-full w-full object-cover ${getDashboardImageObjectPosition(selectedStore.bannerImageUrl)}`}
              />
            </div>
            <div className="lg:col-span-2 p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-indigo-700">{selectedStore.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Nota Orgânica {selectedStore.organicScore}/100
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Conversão {selectedStore.conversionRatePct}%
                  </span>
                  {selectedStore.isRealRegistered && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-emerald-700">Loja Real Cadastrada</span>
                    </>
                  )}
                  {selectedStore.isSponsoredHighlight && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-700">
                        {selectedStore.sponsoredPositionLabel ||
                          'Destaque Patrocinado · Publicidade'}
                      </span>
                    </>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <h1 className="text-2xl font-bold text-slate-900">{selectedStore.name}</h1>
                  {selectedStore.tiktokShopUrl && (
                    <a
                      href={safeHttpHref(selectedStore.tiktokShopUrl)}
                      onClick={() =>
                        track('tiktok_link_clicked', { page: 'store_hub', entityType: 'store', entityId: selectedStore.id })
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 whitespace-nowrap shrink-0"
                    >
                      Abrir loja no TikTok Shop
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {selectedStore.description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-slate-500 block">Comissão Criador</span>
                  <span className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                    {selectedStore.creatorNetCommissionPct}% líq.
                  </span>
                  <span className="block text-[11px] text-slate-400 font-mono tabular-nums">
                    ({selectedStore.avgCommissionPct}% total · {selectedStore.agencyFeePct}% agência)
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Amostras disponíveis</span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {selectedStore.sampleStockTotal} un
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Elegibilidade</span>
                  <span className="font-semibold text-slate-900">
                    {selectedStore.acceptsAiVideos ? 'Vídeos IA' : 'Sem IA'} ·{' '}
                    {selectedStore.acceptsLives ? 'Aceita Ao Vivo' : 'Apenas vídeos'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Pontuação mínima</span>
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {selectedStore.minScoreRequired} pts
                  </span>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                <span className="font-semibold text-slate-900">Recompensas extras da loja:</span>{' '}
                {selectedStore.extraRewardsNote}
              </div>
            </div>
          </div>
        </div>

        {/* Store Inner Tab 1: Products + AI Scripts */}
        {storeInnerTab === 'products' && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                Produtos da Loja para Divulgação ({storeProducts.length})
              </h2>
              <p className="text-xs text-gray-500">
                Escolha um produto para abrir roteiros com IA ou enviar um vídeo vinculado.
              </p>
            </div>

            {storeProducts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <span>Esta loja ainda não possui produtos vinculados nesta sessão.</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStoreId(null);
                    setActiveSection('products');
                  }}
                  className="rounded-lg bg-slate-900 px-3.5 py-2 font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Explorar produtos de todas as lojas
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {storeProducts.map((prod) => (
                    <ProductCard
                      key={prod.id}
                      product={prod}
                      store={selectedStore}
                      isSelected={activeStoreAnglesProduct?.id === prod.id}
                      activeCreatorScore={activeCreatorScore}
                      copiedId={copiedId}
                      onSelectAngles={handleSelectAngles}
                      onCopyLink={copyLink}
                      onSelectForSubmission={handleSelectForSubmission}
                    />
                  ))}
                </div>

                {activeStoreAnglesProduct && (
                  <div ref={anglesPanelRef}>
                    <ProductAnglesPanel
                      product={activeStoreAnglesProduct}
                      activeCreatorScore={activeCreatorScore}
                      onSelectForSubmission={handleSelectForSubmission}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Store Inner Tab 2: Submit Video Scoped to Store */}
        {storeInnerTab === 'submit' && (
          <VideoSubmissionWorkspace
            scopedStore={selectedStore}
            availableProducts={storeProducts}
            selectedProductId={selectedSubmitProductId}
            onSelectProductId={setSelectedSubmitProductId}
            onSwitchToAllProducts={() => {
              setSelectedStoreId(null);
              setActiveSection('products');
            }}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW B: UNIFIED CLASSIFICAÇÃO DE LOJAS HUB (Ranking + Products + Submit)
  // =========================================================================
  const activeCatalogAnglesProduct =
    filteredCatalogProducts.find((p) => p.id === selectedAnglesProductId) ||
    filteredCatalogProducts[0];

  return (
    <div className="space-y-6">
      {/* Unified Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Classificação de Lojas, Produtos e Envio de Vídeos
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Explore lojas parceiras do TikTok Shop, acesse os produtos e roteiros 9:16 com IA e
            envie seus vídeos para avaliação de qualidade em um só lugar.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs">
          <span className="text-slate-500">Faixa atual de vídeo:</span>{' '}
          <strong className="font-mono tabular-nums text-emerald-700">
            +{currentTier.baseCC} CC/vídeo
          </strong>
          <span className="text-slate-400"> · </span>
          <span className="font-mono tabular-nums text-slate-700">
            Pontuação {activeCreatorScore} pts
          </span>
        </div>
      </div>

      {/* Integrated Workspace Segmented Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveSection('ranking')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              activeSection === 'ranking'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Store className="h-3.5 w-3.5" />
            Classificação de Lojas ({state.stores.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('products')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              activeSection === 'products'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Produtos e Roteiros IA ({state.products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('submit')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              activeSection === 'submit'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileVideo className="h-3.5 w-3.5" />
            Enviar Vídeos e Histórico ({myVideosCount})
          </button>
        </div>

        {/* Category Filter (shared across Ranking & Products) */}
        {activeSection !== 'submit' && (
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  track('filter_applied', { page: 'stores_ranking', entityType: 'category', entityId: cat });
                }}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 1: RANKING DE LOJAS */}
      {activeSection === 'ranking' && (
        <div className="space-y-6">
          {/* FAIXA PATROCINADA COMPACTA (PUBLICIDADE · SEM DUPLICAR CARD COMPLETO) */}
          {sponsoredStores.length > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/45 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-amber-700 shrink-0" />
                  <h2 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    Destaque Patrocinado · Publicidade
                  </h2>
                </div>
                <span className="text-[11px] text-amber-800">
                  Espaço promocional separado — não altera a posição orgânica por mérito
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                {sponsoredStores.map((st) => {
                  const organicPos = organicRankMap.get(st.id);
                  return (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-white p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={st.bannerImageUrl}
                          alt={st.name}
                          referrerPolicy="no-referrer"
                          className={`h-12 w-12 rounded-lg border border-gray-200 object-cover shrink-0 ${getDashboardImageObjectPosition(st.bannerImageUrl)}`}
                        />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-amber-700 truncate">
                            Publicidade{organicPos ? ` · Orgânico #${organicPos}` : ''}
                          </p>
                          <p className="text-sm font-bold text-gray-900 truncate">{st.name}</p>
                          <p className="text-[11px] font-mono text-gray-600 tabular-nums truncate">
                            {st.creatorNetCommissionPct}% comissão · {st.sampleStockTotal} amostras
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openStoreHub(st.id, 'products')}
                        className="min-h-[38px] shrink-0 rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 transition-colors whitespace-nowrap"
                      >
                        Abrir loja
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* RANKING ORGÂNICO INDEPENDENTE POR MÉRITO (CARDS ENXUTOS + PAINEL DE DETALHES) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-600 shrink-0" />
                <h2 className="text-sm font-bold text-gray-900">
                  Classificação Orgânica por Mérito ({organicStores.length})
                </h2>
              </div>
              <span className="text-xs text-gray-500">
                Ordem independente baseada em comissão, conversão, amostras e reputação
              </span>
            </div>

            {organicStores.length === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white p-6 text-xs text-gray-600">
                Nenhuma loja encontrada nesta categoria.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {organicStores.map((st, idx) => {
                  const stProducts = getProductsForStore(st, state.products);
                  return (
                    <div
                      key={st.id}
                      className="overflow-hidden rounded-xl border border-gray-200 bg-white flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative h-36 bg-gray-100">
                          <img
                            src={st.bannerImageUrl}
                            alt={st.name}
                            referrerPolicy="no-referrer"
                            className={`h-full w-full object-cover ${getDashboardImageObjectPosition(st.bannerImageUrl)}`}
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 py-2.5 text-white">
                            <p className="text-[11px] font-mono tabular-nums text-gray-200">
                              #{idx + 1} Orgânico · Nota {st.organicScore}/100
                              {st.isRealRegistered ? ' · Real' : ''}
                              {st.isSponsoredHighlight ? ' · Destaque ativo' : ''}
                            </p>
                            <h3 className="text-base font-bold leading-snug truncate">{st.name}</h3>
                          </div>
                        </div>

                        <div className="p-4 space-y-3 text-xs">
                          <p className="text-gray-500 truncate">
                            {st.category} ·{' '}
                            <span className="font-mono tabular-nums">
                              {stProducts.length || st.productsCount} produtos
                            </span>{' '}
                            · Pontuação ≥{' '}
                            <span className="font-mono tabular-nums">{st.minScoreRequired}</span>
                          </p>

                          <div className="grid grid-cols-3 gap-2 border-y border-gray-100 py-2.5 font-mono tabular-nums">
                            <div>
                              <span className="font-sans text-[11px] text-gray-500 block">
                                Comissão
                              </span>
                              <span className="font-bold text-emerald-700">
                                {st.creatorNetCommissionPct}%
                              </span>
                            </div>
                            <div>
                              <span className="font-sans text-[11px] text-gray-500 block">
                                Amostras
                              </span>
                              <span className="font-bold text-gray-900">
                                {st.sampleStockTotal} un
                              </span>
                            </div>
                            <div>
                              <span className="font-sans text-[11px] text-gray-500 block">
                                Satisfação
                              </span>
                              <span className="font-bold text-gray-900">
                                {st.creatorSatisfaction}/5.0
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="px-4 pb-4 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setInspectStore(st)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Info className="h-3.5 w-3.5 shrink-0" />
                          Detalhes
                        </button>
                        <button
                          type="button"
                          onClick={() => openStoreHub(st.id, 'products')}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all whitespace-nowrap"
                        >
                          <Store className="h-3.5 w-3.5 shrink-0" />
                          Abrir loja
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: CATÁLOGO UNIFICADO DE PRODUTOS E ROTEIROS IA */}
      {activeSection === 'products' && (
        <div className="space-y-5">
          {/* Search & Store filter toolbar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Buscar produto, loja ou categoria..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <select
              value={productStoreFilter}
              onChange={(e) => {
                setProductStoreFilter(e.target.value);
                track('filter_applied', { page: 'products', entityType: 'store', entityId: e.target.value });
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="all">Todas as lojas ({state.stores.length})</option>
              {state.stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {filteredCatalogProducts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3">
              <span>Nenhum produto encontrado com os filtros aplicados.</span>
              <button
                type="button"
                onClick={() => {
                  setProductSearch('');
                  setProductStoreFilter('all');
                  setSelectedCategory('Todas');
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredCatalogProducts.map((prod) => {
                  const store = findStoreForProduct(prod, state.stores);
                  return (
                    <ProductCard
                      key={prod.id}
                      product={prod}
                      store={store}
                      isSelected={activeCatalogAnglesProduct?.id === prod.id}
                      activeCreatorScore={activeCreatorScore}
                      copiedId={copiedId}
                      onSelectAngles={handleSelectAngles}
                      onCopyLink={copyLink}
                      onSelectForSubmission={handleSelectForSubmission}
                      onOpenStore={(stId) => openStoreHub(stId, 'products')}
                    />
                  );
                })}
              </div>

              {activeCatalogAnglesProduct && (
                <div ref={anglesPanelRef}>
                  <ProductAnglesPanel
                    product={activeCatalogAnglesProduct}
                    activeCreatorScore={activeCreatorScore}
                    onSelectForSubmission={handleSelectForSubmission}
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SECTION 3: ENVIAR VÍDEOS E HISTÓRICO INTEGRADO */}
      {activeSection === 'submit' && (
        <VideoSubmissionWorkspace
          selectedProductId={selectedSubmitProductId}
          onSelectProductId={setSelectedSubmitProductId}
        />
      )}

      {/* STORE SECONDARY DETAILS DRAWER (Keeps ranking cards lean) */}
      <DetailDrawer
        open={Boolean(inspectStore)}
        onClose={() => setInspectStore(null)}
        title={inspectStore?.name || 'Detalhes da Loja'}
        subtitle={
          inspectStore
            ? `${inspectStore.category} · Orgânico #${organicRankMap.get(inspectStore.id) || '—'} · Nota ${inspectStore.organicScore}/100`
            : undefined
        }
        footer={
          inspectStore && (
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = inspectStore.id;
                  setInspectStore(null);
                  openStoreHub(id, 'submit');
                }}
                className="min-h-[44px] flex-1 rounded-full border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
              >
                Enviar vídeo nesta loja
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = inspectStore.id;
                  setInspectStore(null);
                  openStoreHub(id, 'products');
                }}
                className="min-h-[44px] flex-1 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
              >
                Ver produtos e roteiros
              </button>
            </div>
          )
        }
      >
        {inspectStore && (
          <div className="space-y-4 text-xs">
            <img
              src={inspectStore.bannerImageUrl}
              alt={inspectStore.name}
              referrerPolicy="no-referrer"
              className={`h-40 w-full rounded-xl border border-gray-200 object-cover ${getDashboardImageObjectPosition(inspectStore.bannerImageUrl)}`}
            />

            <p className="text-sm text-gray-700 leading-relaxed">{inspectStore.description}</p>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 font-mono tabular-nums">
              <div>
                <span className="font-sans text-[11px] text-gray-500 block">Comissão Criador</span>
                <span className="text-sm font-bold text-emerald-700">
                  {inspectStore.creatorNetCommissionPct}% líq.
                </span>
                <span className="block text-[10px] text-gray-400">
                  ({inspectStore.avgCommissionPct}% total · {inspectStore.agencyFeePct}% ag.)
                </span>
              </div>
              <div>
                <span className="font-sans text-[11px] text-gray-500 block">Conversão média</span>
                <span className="text-sm font-bold text-gray-900">
                  {inspectStore.conversionRatePct}%
                </span>
              </div>
              <div>
                <span className="font-sans text-[11px] text-gray-500 block">Amostras / Campanhas</span>
                <span className="text-sm font-bold text-gray-900">
                  {inspectStore.sampleStockTotal} un · {inspectStore.activeCampaignsCount} camp.
                </span>
              </div>
              <div>
                <span className="font-sans text-[11px] text-gray-500 block">Pontuação mínima</span>
                <span className="text-sm font-bold text-gray-900">
                  ≥ {inspectStore.minScoreRequired} pts
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-700">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                {inspectStore.acceptsAiVideos ? 'Aceita Vídeos IA' : 'Sem vídeos IA'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-4 w-4 text-emerald-600" />
                {inspectStore.acceptsLives ? 'Aceita Transmissões ao Vivo' : 'Foco vídeos curtos'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <CheckCircle2 className="h-4 w-4 text-gray-500" />
                Satisfação {inspectStore.creatorSatisfaction}/5.0
              </span>
            </div>

            {inspectStore.extraRewardsNote && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-gray-700">
                <strong className="text-gray-900">Recompensas extras:</strong>{' '}
                {inspectStore.extraRewardsNote}
              </div>
            )}

            {inspectStore.tiktokShopUrl && (
              <a
                href={safeHttpHref(inspectStore.tiktokShopUrl)}
                onClick={() =>
                  track('tiktok_link_clicked', { page: 'store_drawer', entityType: 'store', entityId: inspectStore.id })
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:underline"
              >
                Abrir loja oficial no TikTok Shop
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
