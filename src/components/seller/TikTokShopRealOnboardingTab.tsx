import { authedFetch } from '../../lib/api.ts';
import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  ImagePlus,
  Link2,
  Loader2,
  Package,
  Pencil,
  ShieldAlert,
  Sparkles,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { useAuth } from '../../state/AuthContext.tsx';
import { SellerAutomationConsent } from './SellerAutomationConsent.tsx';
import { StoreProfile } from '../../state/types.ts';
import { formatBRL, safeHttpHref } from '../../lib/format.ts';
import { generateSampleProductsCsv, parseProductImportFile, type ImportedProductDraft } from '../../lib/productFileImport.ts';
import {
  DASHBOARD_MEDIA,
  DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY,
  DASHBOARD_STORE_BANNERS_BY_CATEGORY,
} from '../../lib/dashboardMedia.ts';

const CATEGORIES = [
  'Beleza & Skincare',
  'Casa & Cozinha',
  'Fitness & Hidratação',
  'Tech & Áudio',
  'Moda & Acessórios',
  'Saúde & Bem-estar',
  'Pet & Utilidades',
];

const DEFAULT_STORE_BANNERS: Record<string, string> = {
  ...DASHBOARD_STORE_BANNERS_BY_CATEGORY,
};

const DEFAULT_PRODUCT_IMAGES: Record<string, string> = {
  ...DASHBOARD_PRODUCT_IMAGES_BY_CATEGORY,
};

interface LinkInspectResponse {
  ok: true;
  status: 'extracted' | 'partial' | 'captcha_protected';
  originalUrl: string;
  resolvedUrl: string;
  canonicalUrl: string;
  linkType: 'product' | 'store' | 'short_link' | 'unknown';
  productId: string | null;
  shopHandle: string | null;
  shopId: string | null;
  source: string | null;
  hasEncodeParams: boolean;
  extracted: {
    name: string | null;
    priceBrl: number | null;
    sellerName: string | null;
    category: string | null;
    description: string | null;
    imageUrl: string | null;
    commissionPct: number | null;
  };
  diagnostics: {
    httpStatus: number | null;
    captchaDetected: boolean;
    hops: number;
    message: string;
  };
}

function readAndCompressImage(file: File, maxDim = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo não é uma imagem válida.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponível.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function ProductThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-line bg-subtle text-faint">
        <Package className="h-6 w-6" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-16 w-16 shrink-0 rounded-lg border border-line object-cover bg-subtle"
    />
  );
}

export function TikTokShopRealOnboardingTab() {
  const {
    state,
    brandOnboardingDraft,
    clearBrandOnboardingDraft,
    activeSellerStore,
    setMode,
    setActiveSellerStoreId,
    registerRealTikTokStore,
    updateRealTikTokStore,
    deleteRealTikTokStore,
    importRealTikTokProduct,
    importProductsBatchFromFile,
    activateProductWithCampaign,
    deleteRealTikTokProduct,
  } = useCreatorRewardsStore();
  // The Mansory fee is defined only by the administration (enforced by private.guard_stores in supabase/migrations).
  const { isAdmin: canEditAgencyFee } = useAuth();

  const realStores = state.stores.filter((s) => s.isRealRegistered || s.id === activeSellerStore.id);
  const storeProductsAll = state.products.filter((p) => p.storeId === activeSellerStore.id);
  const realProducts = storeProductsAll.length > 0 ? storeProductsAll : state.products.filter((p) => p.isRealImported);

  // ==================== SECTION 1: REAL STORE REGISTRATION ====================
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [storeUrl, setStoreUrl] = useState('');
  const [storeName, setStoreName] = useState('');
  const [storeHandle, setStoreHandle] = useState('');
  const [storeCnpj, setStoreCnpj] = useState('');
  const [storeCategory, setStoreCategory] = useState('Beleza & Skincare');
  const [storeContactName, setStoreContactName] = useState('');
  const [storeContactEmail, setStoreContactEmail] = useState('');
  const [storeContactWhatsapp, setStoreContactWhatsapp] = useState('');
  const [storeDescription, setStoreDescription] = useState('');
  const [storeCommissionPct, setStoreCommissionPct] = useState('15');
  const [storeAgencyFeePct, setStoreAgencyFeePct] = useState('3');
  const [storeSampleStock, setStoreSampleStock] = useState('20');
  const [storeMinScore, setStoreMinScore] = useState('0');
  const [storeAcceptsAi, setStoreAcceptsAi] = useState(true);
  const [storeAcceptsLives, setStoreAcceptsLives] = useState(true);
  const [storeBannerUrl, setStoreBannerUrl] = useState('');
  const [storeInspecting, setStoreInspecting] = useState(false);
  const [storeInspectMsg, setStoreInspectMsg] = useState<{
    tone: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const [savingStore, setSavingStore] = useState(false);
  const [storeFormError, setStoreFormError] = useState('');

  // ==================== SECTION 2: DIRECT PRODUCT LINK IMPORTER ====================
  const [targetStoreId, setTargetStoreId] = useState<string>(
    activeSellerStore.isRealRegistered ? activeSellerStore.id : realStores[0]?.id || ''
  );
  const [productUrl, setProductUrl] = useState('');
  const [inspectingProduct, setInspectingProduct] = useState(false);
  const [inspectError, setInspectError] = useState('');
  const [inspection, setInspection] = useState<LinkInspectResponse | null>(null);

  // Smart paste helper when TikTok shows Security Check
  const [showSmartPaste, setShowSmartPaste] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [parsingText, setParsingText] = useState(false);

  // Product review form fields
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCategory, setProdCategory] = useState('Beleza & Skincare');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodBaseComm, setProdBaseComm] = useState('12');
  const [prodElevatedComm, setProdElevatedComm] = useState('15');
  const [prodDailyLimit, setProdDailyLimit] = useState('3');
  const [prodTargetVideos, setProdTargetVideos] = useState('15');
  const [prodMinScore, setProdMinScore] = useState('0');
  const [prodSamples, setProdSamples] = useState('10');
  const [prodAcceptsAi, setProdAcceptsAi] = useState(true);
  const [prodAcceptsLives, setProdAcceptsLives] = useState(true);
  const [prodGenAiAngle, setProdGenAiAngle] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productFormError, setProductFormError] = useState('');

  // ==================== SECTION 3: BATCH FILE IMPORT (CSV / JSON) ====================
  const [batchDrafts, setBatchDrafts] = useState<ImportedProductDraft[]>([]);
  const [batchFileName, setBatchFileName] = useState('');
  const [batchErrors, setBatchErrors] = useState<string[]>([]);
  const [importingBatch, setImportingBatch] = useState(false);

  async function handleBatchFileChange(file: File | undefined) {
    setBatchErrors([]);
    setBatchDrafts([]);
    if (!file) return;
    setBatchFileName(file.name);
    const text = await file.text();
    const res = parseProductImportFile(text, file.name, Number(storeCommissionPct || 12));
    if (res.errors.length > 0) setBatchErrors(res.errors);
    setBatchDrafts(res.items);
  }

  function handleDownloadCsvTemplate() {
    const csv = generateSampleProductsCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-produtos-mansory.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleConfirmBatchImport() {
    if (!targetStoreId) {
      setBatchErrors(['Cadastre ou selecione uma loja antes de importar o arquivo.']);
      return;
    }
    if (batchDrafts.length === 0) return;
    setImportingBatch(true);
    try {
      const res = await importProductsBatchFromFile(targetStoreId, batchDrafts);
      if (res.ok) {
        setBatchDrafts([]);
        setBatchFileName('');
      } else {
        setBatchErrors([res.message]);
      }
    } finally {
      setImportingBatch(false);
    }
  }

  // Pre-fill store registration fields from Brand Step 1 official onboarding
  useEffect(() => {
    if (!brandOnboardingDraft || editingStoreId) return;
    if (!storeName.trim() && brandOnboardingDraft.brandName) {
      setStoreName(brandOnboardingDraft.brandName);
    }
    if (!storeContactName.trim() && brandOnboardingDraft.contactName) {
      setStoreContactName(brandOnboardingDraft.contactName);
    }
    if (!storeContactEmail.trim() && brandOnboardingDraft.email) {
      setStoreContactEmail(brandOnboardingDraft.email);
    }
    if (!storeContactWhatsapp.trim() && brandOnboardingDraft.whatsapp) {
      setStoreContactWhatsapp(brandOnboardingDraft.whatsapp);
    }
    if (!storeDescription.trim() && brandOnboardingDraft.objectives) {
      setStoreDescription(brandOnboardingDraft.objectives);
    }
  }, [brandOnboardingDraft, editingStoreId]);

  // Keep targetStoreId synced when a new real store is registered or selected
  useEffect(() => {
    if (activeSellerStore.isRealRegistered) {
      setTargetStoreId(activeSellerStore.id);
    } else if (realStores.length > 0 && !realStores.some((s) => s.id === targetStoreId)) {
      setTargetStoreId(realStores[0].id);
    }
  }, [activeSellerStore.id, activeSellerStore.isRealRegistered, realStores.length]);

  const creatorNetPreview = Math.max(
    1,
    Number((Number(storeCommissionPct || 15) - Number(storeAgencyFeePct || 3)).toFixed(1))
  );

  async function handleInspectStoreLink() {
    const trimmed = storeUrl.trim();
    if (!trimmed) {
      setStoreInspectMsg({
        tone: 'error',
        text: 'Cole o link da loja no TikTok Shop (ex.: https://www.tiktok.com/@sualoja ou link da Central do Vendedor).',
      });
      return;
    }
    setStoreInspecting(true);
    setStoreInspectMsg(null);
    setStoreFormError('');
    try {
      const resp = await authedFetch('/api/tiktok-shop/inspect-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await resp.json().catch(() => ({}))) as LinkInspectResponse & { error?: string };
      if (!resp.ok) {
        setStoreInspectMsg({
          tone: 'error',
          text: data.error || 'Link não reconhecido como domínio oficial do TikTok.',
        });
        return;
      }
      if (data.shopHandle && !storeHandle) setStoreHandle(data.shopHandle);
      if (data.extracted.sellerName && !storeName) setStoreName(data.extracted.sellerName);
      if (data.extracted.category) setStoreCategory(data.extracted.category);
      if (data.extracted.description && !storeDescription) {
        setStoreDescription(data.extracted.description);
      }
      if (data.linkType === 'product' && data.productId && !productUrl) {
        setProductUrl(trimmed);
      }
      setStoreInspectMsg({
        tone: data.status === 'extracted' ? 'ok' : 'warn',
        text: data.shopHandle
          ? `Link oficial validado (${data.shopHandle}). Confirme os dados abaixo e salve o cadastro real da loja.`
          : data.productId
          ? `Link do TikTok Shop validado (Produto ID ${data.productId}). Preencha o nome da sua loja abaixo e salve — também já preenchemos este link no importador de produto.`
          : data.diagnostics.message,
      });
    } catch {
      setStoreInspectMsg({ tone: 'error', text: 'Erro de conexão ao verificar o link.' });
    } finally {
      setStoreInspecting(false);
    }
  }

  function startEditStore(store: StoreProfile) {
    setEditingStoreId(store.id);
    setStoreName(store.name);
    setStoreUrl(store.tiktokShopUrl || '');
    setStoreHandle(store.tiktokHandle || '');
    setStoreCnpj(store.cnpj || '');
    setStoreCategory(store.category || 'Beleza & Skincare');
    setStoreContactName(store.contactName || '');
    setStoreContactEmail(store.contactEmail || '');
    setStoreContactWhatsapp(store.contactWhatsapp || '');
    setStoreDescription(store.description || '');
    setStoreCommissionPct(String(store.avgCommissionPct || 15));
    setStoreAgencyFeePct(String(store.agencyFeePct ?? 3));
    setStoreSampleStock(String(store.sampleStockTotal || 0));
    setStoreMinScore(String(store.minScoreRequired || 0));
    setStoreAcceptsAi(store.acceptsAiVideos);
    setStoreAcceptsLives(store.acceptsLives);
    setStoreBannerUrl(store.bannerImageUrl || '');
    setStoreFormError('');
    setStoreInspectMsg(null);
  }

  function resetStoreForm() {
    setEditingStoreId(null);
    setStoreUrl('');
    setStoreName('');
    setStoreHandle('');
    setStoreCnpj('');
    setStoreCategory('Beleza & Skincare');
    setStoreContactName('');
    setStoreContactEmail('');
    setStoreContactWhatsapp('');
    setStoreDescription('');
    setStoreCommissionPct('15');
    setStoreAgencyFeePct('3');
    setStoreSampleStock('20');
    setStoreMinScore('0');
    setStoreAcceptsAi(true);
    setStoreAcceptsLives(true);
    setStoreBannerUrl('');
    setStoreFormError('');
    setStoreInspectMsg(null);
  }

  async function handleSaveStore(e: React.FormEvent) {
    e.preventDefault();
    setStoreFormError('');
    if (storeName.trim().length < 2) {
      setStoreFormError('Informe o nome oficial da sua loja no TikTok Shop.');
      return;
    }
    if (!storeUrl.trim().startsWith('http')) {
      setStoreFormError('Cole o link oficial da loja ou produto do TikTok Shop (começando com https://).');
      return;
    }

    setSavingStore(true);
    const payload = {
      name: storeName.trim(),
      tiktokShopUrl: storeUrl.trim(),
      tiktokHandle: storeHandle.trim() || undefined,
      cnpj: storeCnpj.trim() || undefined,
      category: storeCategory,
      contactName: storeContactName.trim() || undefined,
      contactEmail: storeContactEmail.trim() || undefined,
      contactWhatsapp: storeContactWhatsapp.trim() || undefined,
      description: storeDescription.trim() || undefined,
      avgCommissionPct: Number(storeCommissionPct || 15),
      agencyFeePct: Number(storeAgencyFeePct || 3),
      sampleStockTotal: Number(storeSampleStock || 0),
      minScoreRequired: Number(storeMinScore || 0),
      acceptsAiVideos: storeAcceptsAi,
      acceptsLives: storeAcceptsLives,
      bannerImageUrl:
        storeBannerUrl.trim() ||
        DEFAULT_STORE_BANNERS[storeCategory] ||
        DASHBOARD_MEDIA.storeBeauty,
    };

    try {
      const res = editingStoreId
        ? await updateRealTikTokStore(editingStoreId, payload)
        : await registerRealTikTokStore(payload);

      if (!res.ok) {
        setStoreFormError(res.message);
        return;
      }

      const saved = res.data as StoreProfile | undefined;
      if (saved?.id) {
        setTargetStoreId(saved.id);
        setProdCategory(saved.category);
        setProdBaseComm(String(saved.creatorNetCommissionPct));
        setProdElevatedComm(String(Math.min(40, saved.creatorNetCommissionPct + 5)));
      }
      resetStoreForm();
      clearBrandOnboardingDraft();
    } finally {
      setSavingStore(false);
    }
  }

  async function handleInspectProductLink(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = productUrl.trim();
    if (!trimmed) {
      setInspectError('Cole o link do produto no TikTok Shop para importar.');
      return;
    }

    setInspectingProduct(true);
    setInspectError('');
    setProductFormError('');
    try {
      const resp = await authedFetch('/api/tiktok-shop/inspect-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await resp.json().catch(() => ({}))) as LinkInspectResponse & { error?: string };
      if (!resp.ok) {
        setInspectError(data.error || 'Link inválido. Use um link oficial do TikTok Shop.');
        setInspection(null);
        return;
      }

      setInspection(data);
      if (data.extracted.name) setProdName(data.extracted.name);
      if (data.extracted.priceBrl) setProdPrice(String(data.extracted.priceBrl));
      if (data.extracted.category) setProdCategory(data.extracted.category);
      if (data.extracted.imageUrl) setProdImageUrl(data.extracted.imageUrl);
      if (data.extracted.description) setProdDescription(data.extracted.description);
      if (data.extracted.commissionPct) setProdBaseComm(String(data.extracted.commissionPct));

      // If TikTok blocked automated reading via Security Check, open Smart Paste helper automatically
      if (data.status === 'captcha_protected') {
        setShowSmartPaste(true);
      }
    } catch {
      setInspectError('Falha ao conectar com o servidor de importação.');
    } finally {
      setInspectingProduct(false);
    }
  }

  async function handleParsePastedText() {
    if (!pastedText.trim()) return;
    setParsingText(true);
    try {
      const resp = await authedFetch('/api/tiktok-shop/parse-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: pastedText }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        extracted?: LinkInspectResponse['extracted'];
      };
      if (resp.ok && data.extracted) {
        if (data.extracted.name) setProdName(data.extracted.name);
        if (data.extracted.priceBrl) setProdPrice(String(data.extracted.priceBrl));
        if (data.extracted.category) setProdCategory(data.extracted.category);
        if (data.extracted.description) setProdDescription(data.extracted.description);
        if (data.extracted.imageUrl) setProdImageUrl(data.extracted.imageUrl);
        if (data.extracted.commissionPct) setProdBaseComm(String(data.extracted.commissionPct));
        if (data.extracted.sellerName && !storeName && realStores.length === 0) {
          setStoreName(data.extracted.sellerName);
        }
      }
    } finally {
      setParsingText(false);
    }
  }

  async function handleImageFileSelect(
    file: File | undefined,
    setter: (val: string) => void,
    errorSetter: (msg: string) => void
  ) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      errorSetter('Selecione um arquivo de imagem PNG, JPG ou WEBP.');
      return;
    }
    try {
      const dataUrl = await readAndCompressImage(file, 900);
      setter(dataUrl);
      errorSetter('');
    } catch (err) {
      errorSetter(err instanceof Error ? err.message : 'Não foi possível processar a imagem.');
    }
  }

  async function handleSaveImportedProduct(e: React.FormEvent) {
    e.preventDefault();
    setProductFormError('');

    if (!targetStoreId) {
      setProductFormError(
        'Cadastre sua loja real no Passo 1 acima primeiro para vincular este produto à sua loja.'
      );
      return;
    }
    if (!productUrl.trim().startsWith('http')) {
      setProductFormError('Cole o link oficial do produto no TikTok Shop.');
      return;
    }
    if (prodName.trim().length < 3) {
      setProductFormError('Informe o nome do produto antes de publicar.');
      return;
    }

    setSavingProduct(true);
    try {
      const res = await importRealTikTokProduct({
        storeId: targetStoreId,
        tiktokUrl: productUrl.trim(),
        canonicalUrl: inspection?.canonicalUrl || productUrl.trim(),
        tiktokProductId: inspection?.productId || undefined,
        name: prodName.trim(),
        category: prodCategory,
        priceBrl: Number(prodPrice || 0),
        imageUrl:
          prodImageUrl.trim() ||
          DEFAULT_PRODUCT_IMAGES[prodCategory] ||
          DASHBOARD_MEDIA.productSerum,
        description: prodDescription.trim() || undefined,
        baseCommissionPct: Number(prodBaseComm || 10),
        elevatedCommissionPct: Number(prodElevatedComm || 15),
        dailyLimit: Number(prodDailyLimit || 3),
        targetValidVideos: Number(prodTargetVideos || 15),
        minScoreRequired: Number(prodMinScore || 0),
        samplesAvailable: Number(prodSamples || 0),
        acceptsAiVideos: prodAcceptsAi,
        acceptsLives: prodAcceptsLives,
        extractionStatus: inspection?.status || 'manual',
        generateAiAngle: prodGenAiAngle,
      });

      if (!res.ok) {
        setProductFormError(res.message);
        return;
      }

      // Reset product import form for next product
      setProductUrl('');
      setInspection(null);
      setProdName('');
      setProdPrice('');
      setProdImageUrl('');
      setProdDescription('');
      setPastedText('');
      setShowSmartPaste(false);
    } finally {
      setSavingProduct(false);
    }
  }

  const previewProdImage =
    prodImageUrl.trim() ||
    DEFAULT_PRODUCT_IMAGES[prodCategory] ||
    DASHBOARD_MEDIA.productSerum;

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="rounded-xl border border-line bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-1.5">
            <p className="text-xs font-semibold text-brand-strong">
              Integração Direta TikTok Shop · Banco de Dados Persistente
            </p>
            <h2 className="text-xl font-bold text-ink text-balance">
              Cadastro Real da Loja & Importação de Produtos pelo Link do TikTok Shop
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              Cadastre sua loja oficial do TikTok Shop com o link da loja e importe produtos
              diretamente pelos links da Central do Vendedor ou da vitrine TikTok Shop. Tudo fica
              salvo exclusivamente no catálogo desta loja e fica oculto até que você crie uma campanha vinculada para liberá-lo aos criadores.
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs text-muted font-mono tabular-nums">
            <div>
              <span className="font-sans text-faint block">Lojas reais salvas</span>
              <span className="text-lg font-bold text-ink">{realStores.length}</span>
            </div>
            <div className="h-8 w-px bg-line" aria-hidden="true" />
            <div>
              <span className="font-sans text-faint block">Produtos importados</span>
              <span className="text-lg font-bold text-success">{realProducts.length}</span>
            </div>
          </div>
        </div>
      </div>

      <SellerAutomationConsent stores={realStores.map((s) => ({ id: s.id, name: s.name }))} />

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* LEFT COLUMN (6 cols): STEP 1 — REAL STORE REGISTRATION */}
        <section className="lg:col-span-6 rounded-xl border border-line bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-subtle pb-4">
            <div>
              <p className="text-xs font-semibold text-faint">Passo 1 · Cadastro Real</p>
              <h3 className="text-base font-bold text-ink">
                {editingStoreId
                  ? 'Editar Loja TikTok Shop Cadastrada'
                  : 'Cadastrar Loja Oficial do TikTok Shop'}
              </h3>
            </div>
            {editingStoreId && (
              <button
                type="button"
                onClick={resetStoreForm}
                className="text-xs font-semibold text-muted hover:text-ink whitespace-nowrap shrink-0"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <form onSubmit={handleSaveStore} className="space-y-4">
            {/* Store Link + Verify Button */}
            <div>
              <label
                htmlFor="real-store-url"
                className="block text-xs font-semibold text-muted"
              >
                Link da Loja no TikTok Shop *
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="real-store-url"
                  type="url"
                  required
                  value={storeUrl}
                  onChange={(e) => setStoreUrl(e.target.value)}
                  placeholder="https://www.tiktok.com/@sualoja ou link de produto/loja"
                  className="flex-1 min-w-0 rounded-lg border border-line-strong bg-white px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <button
                  type="button"
                  disabled={storeInspecting}
                  onClick={handleInspectStoreLink}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-subtle px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {storeInspecting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  Verificar link
                </button>
              </div>
              {storeInspectMsg && (
                <div
                  className={`mt-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    storeInspectMsg.tone === 'ok'
                      ? 'border-success/25 bg-success-soft text-success'
                      : storeInspectMsg.tone === 'warn'
                      ? 'border-warning/25 bg-warning-soft text-warning'
                      : 'border-danger/25 bg-danger-soft text-danger'
                  }`}
                >
                  {storeInspectMsg.tone === 'ok' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <span>{storeInspectMsg.text}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="real-store-name"
                  className="block text-xs font-semibold text-muted"
                >
                  Nome Oficial da Loja *
                </label>
                <input
                  id="real-store-name"
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Ex.: Minha Loja Oficial BR"
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>

              <div>
                <label
                  htmlFor="real-store-handle"
                  className="block text-xs font-semibold text-muted"
                >
                  @ da Loja no TikTok (opcional)
                </label>
                <input
                  id="real-store-handle"
                  type="text"
                  value={storeHandle}
                  onChange={(e) => setStoreHandle(e.target.value)}
                  placeholder="@sualojaoficial"
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="real-store-category"
                  className="block text-xs font-semibold text-muted"
                >
                  Categoria Principal *
                </label>
                <select
                  id="real-store-category"
                  value={storeCategory}
                  onChange={(e) => setStoreCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="real-store-cnpj"
                  className="block text-xs font-semibold text-muted"
                >
                  CNPJ ou CPF Empresarial
                </label>
                <input
                  id="real-store-cnpj"
                  type="text"
                  value={storeCnpj}
                  onChange={(e) => setStoreCnpj(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-muted">Responsável</label>
                <input aria-label="Responsável"
                  type="text"
                  value={storeContactName}
                  onChange={(e) => setStoreContactName(e.target.value)}
                  placeholder="Nome completo"
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted">E-mail</label>
                <input aria-label="E-mail"
                  type="email"
                  value={storeContactEmail}
                  onChange={(e) => setStoreContactEmail(e.target.value)}
                  placeholder="contato@loja.com"
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted">WhatsApp</label>
                <input aria-label="WhatsApp"
                  type="tel"
                  value={storeContactWhatsapp}
                  onChange={(e) => setStoreContactWhatsapp(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            {/* Commission & Operational Parameters */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-muted">
                  Comissão Total (%)
                </label>
                <input aria-label="Comissão Total (%)"
                  type="number"
                  min={1}
                  max={60}
                  step="0.5"
                  value={storeCommissionPct}
                  onChange={(e) => setStoreCommissionPct(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted">
                  Taxa Agência (%)
                </label>
                <input aria-label="Taxa Agência (%)"
                  type="number"
                  min={0}
                  max={20}
                  step="0.5"
                  value={storeAgencyFeePct}
                  onChange={(e) => setStoreAgencyFeePct(e.target.value)}
                  disabled={!canEditAgencyFee}
                  aria-describedby="agency-fee-hint"
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-xs tabular-nums disabled:bg-subtle disabled:text-faint"
                />
                {!canEditAgencyFee && (
                  <p id="agency-fee-hint" className="mt-1 text-[11px] text-faint">
                    Definida pela administração Mansory.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted">Amostras (un.)</label>
                <input aria-label="Amostras (un.)"
                  type="number"
                  min={0}
                  value={storeSampleStock}
                  onChange={(e) => setStoreSampleStock(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted">Pontuação Mínima</label>
                <select aria-label="Pontuação Mínima"
                  value={storeMinScore}
                  onChange={(e) => setStoreMinScore(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong bg-white px-2.5 py-2 font-mono text-xs"
                >
                  <option value="0">0 (Todos)</option>
                  <option value="400">400 (Prata+)</option>
                  <option value="600">600 (Ouro+)</option>
                  <option value="800">800 (Diamante)</option>
                </select>
              </div>
            </div>

            <p className="text-xs text-muted font-mono tabular-nums">
              Divisão líquida configurada:{' '}
              <strong className="text-success">{creatorNetPreview}% Criador</strong> ·{' '}
              <strong className="text-ink">{storeAgencyFeePct}% Mansory</strong>
            </p>

            <div>
              <label className="block text-xs font-semibold text-muted">
                Descrição da loja para os criadores
              </label>
              <textarea aria-label="Descrição da loja para os criadores"
                rows={2}
                value={storeDescription}
                onChange={(e) => setStoreDescription(e.target.value)}
                placeholder="Diferenciais da loja, prazo de envio de amostras, foco de conversão no TikTok Shop..."
                className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            {/* Banner upload or URL */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-subtle px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-brand-strong hover:text-brand-strong whitespace-nowrap shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  Subir capa da loja (opcional)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      handleImageFileSelect(
                        e.target.files?.[0],
                        setStoreBannerUrl,
                        setStoreFormError
                      )
                    }
                  />
                </label>
                {storeBannerUrl && (
                  <span className="truncate text-success font-medium">
                    Imagem selecionada
                  </span>
                )}
              </div>
              <div className="flex items-center gap-4 text-muted">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={storeAcceptsAi}
                    onChange={(e) => setStoreAcceptsAi(e.target.checked)}
                    className="h-4 w-4 rounded border-line-strong text-brand"
                  />
                  Vídeos IA
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={storeAcceptsLives}
                    onChange={(e) => setStoreAcceptsLives(e.target.checked)}
                    className="h-4 w-4 rounded border-line-strong text-brand"
                  />
                  Transmissões ao Vivo
                </label>
              </div>
            </div>

            {storeFormError && (
              <div className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{storeFormError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingStore}
              className="inline-flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg bg-ink px-5 py-2.5 text-xs font-semibold text-white hover:bg-ink disabled:opacity-60 transition-colors"
            >
              {savingStore ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Store className="h-4 w-4" />
              )}
              {editingStoreId ? 'Salvar Alterações da Loja' : 'Cadastrar Loja Real do TikTok Shop'}
            </button>
          </form>
        </section>

        {/* RIGHT COLUMN (6 cols): STEP 2 — DIRECT PRODUCT IMPORT BY TIKTOK SHOP LINK */}
        <section className="lg:col-span-6 rounded-xl border border-line bg-white p-6 space-y-5">
          <div className="border-b border-subtle pb-4">
            <p className="text-xs font-semibold text-success">
              Passo 2 · Importação Direta por Link
            </p>
            <h3 className="text-base font-bold text-ink">
              Importar Produto pelo Link do TikTok Shop
            </h3>
          </div>

          {/* Target Store Selector */}
          <div>
            <label
              htmlFor="import-target-store"
              className="block text-xs font-semibold text-muted"
            >
              Loja Real de Destino *
            </label>
            {realStores.length === 0 ? (
              <div className="mt-1.5 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <span>
                  Cadastre sua loja real no <strong>Passo 1</strong> ao lado antes de salvar o
                  produto. Você já pode testar a leitura do link do produto abaixo agora mesmo.
                </span>
              </div>
            ) : (
              <select
                id="import-target-store"
                value={targetStoreId}
                onChange={(e) => {
                  setTargetStoreId(e.target.value);
                  setActiveSellerStoreId(e.target.value);
                }}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-xs font-semibold text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                {realStores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} · {st.category} ({st.creatorNetCommissionPct}% criador)
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Link Input + Server-Side Inspector */}
          <form onSubmit={handleInspectProductLink} className="space-y-2.5">
            <label
              htmlFor="tiktok-product-link"
              className="block text-xs font-semibold text-muted"
            >
              Link do Produto no TikTok Shop (Central do Vendedor, vitrine ou link curto vt.tiktok.com) *
            </label>
            <div className="flex gap-2">
              <input
                id="tiktok-product-link"
                type="url"
                required
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                placeholder="https://www.tiktok.com/view/product/1737775416995710283?..."
                className="flex-1 min-w-0 rounded-xl border border-line bg-white px-3 py-2 font-mono text-xs text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <button
                type="submit"
                disabled={inspectingProduct}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-br from-ink to-ink px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink disabled:opacity-60 whitespace-nowrap shrink-0 transition-all"
              >
                {inspectingProduct ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Lendo link...
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" />
                    Ler Link
                  </>
                )}
              </button>
            </div>
            {inspectError && (
              <div className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{inspectError}</span>
              </div>
            )}
          </form>

          {/* Real Server Extraction Diagnostics */}
          {inspection && (
            <div
              className={`rounded-lg border p-3.5 text-xs space-y-2 ${
                inspection.status === 'extracted'
                  ? 'border-success/25 bg-success-soft/70 text-success'
                  : 'border-warning/25 bg-warning-soft/70 text-warning'
              }`}
            >
              <div className="flex items-start gap-2">
                {inspection.status === 'extracted' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                )}
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="font-semibold">
                    {inspection.status === 'extracted'
                      ? 'Produto identificado e metadados extraídos'
                      : inspection.status === 'partial'
                      ? 'Link oficial validado com extração parcial'
                      : 'Link oficial validado · TikTok ativou Verificação de Segurança'}
                  </p>
                  <p className="leading-relaxed opacity-90">{inspection.diagnostics.message}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-black/10 pt-2 font-mono text-[11px] tabular-nums">
                {inspection.productId && (
                  <span>
                    ID: <strong>{inspection.productId}</strong>
                  </span>
                )}
                {inspection.source && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Origem:{' '}
                      {inspection.source === 'seller_center'
                        ? 'Central do Vendedor'
                        : inspection.source}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <a
                  href={safeHttpHref(inspection.canonicalUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline underline-offset-2"
                >
                  Abrir no TikTok Shop <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}

          {/* Smart Paste from Seller Center */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowSmartPaste((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-strong hover:text-brand-strong"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              {showSmartPaste
                ? 'Ocultar colagem inteligente da Central do Vendedor'
                : 'TikTok pediu Verificação de Segurança? Colar texto da Central do Vendedor para preencher automaticamente'}
            </button>

            {showSmartPaste && (
              <div className="rounded-lg border border-line bg-subtle p-3.5 space-y-2.5">
                <p className="text-[11px] text-muted leading-relaxed">
                  Abra o produto na sua Central do Vendedor ou aplicativo TikTok Shop, selecione e
                  copie o título, preço (R$) e descrição, e cole abaixo. O sistema extrai
                  automaticamente os campos.
                </p>
                <textarea
                  rows={3}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Ex.: Kit Sérum Facial Vitamina C 30ml&#10;R$ 89,90&#10;Comissão: 15%&#10;Hidratação profunda com entrega rápida..."
                  className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <button
                  type="button"
                  disabled={parsingText || !pastedText.trim()}
                  onClick={handleParsePastedText}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"
                >
                  {parsingText ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Extrair título, preço e comissão
                </button>
              </div>
            )}
          </div>

          {/* Product Details Form */}
          <form onSubmit={handleSaveImportedProduct} className="space-y-4 border-t border-subtle pt-4">
            <div className="flex items-start gap-3">
              <ProductThumb src={previewProdImage} alt={prodName || 'Prévia do produto'} />
              <div className="flex-1 min-w-0 space-y-2">
                <label className="block text-xs font-semibold text-muted">
                  Foto do Produto (Endereço da imagem ou envio de arquivo)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input aria-label="Foto do Produto (Endereço da imagem ou envio de arquivo)"
                    type="text"
                    value={prodImageUrl.startsWith('data:image/') ? '' : prodImageUrl}
                    onChange={(e) => setProdImageUrl(e.target.value)}
                    placeholder="https://... ou envie uma foto ao lado"
                    className="flex-1 min-w-[160px] rounded-lg border border-line-strong px-3 py-1.5 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle whitespace-nowrap shrink-0">
                    <ImagePlus className="h-3.5 w-3.5" />
                    Enviar foto
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        handleImageFileSelect(
                          e.target.files?.[0],
                          setProdImageUrl,
                          setProductFormError
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="imp-prod-name" className="block text-xs font-semibold text-muted">
                Nome do Produto no TikTok Shop *
              </label>
              <input
                id="imp-prod-name"
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Nome exato do produto exibido no carrinho TikTok Shop"
                className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="imp-prod-price"
                  className="block text-xs font-semibold text-muted"
                >
                  Preço (R$) *
                </label>
                <input
                  id="imp-prod-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="89.90"
                  className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-xs tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="imp-prod-cat"
                  className="block text-xs font-semibold text-muted"
                >
                  Categoria
                </label>
                <select
                  id="imp-prod-cat"
                  value={prodCategory}
                  onChange={(e) => setProdCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-xs text-ink"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted">
                Principais benefícios e diretrizes para criadores
              </label>
              <textarea aria-label="Principais benefícios e diretrizes para criadores"
                rows={2}
                value={prodDescription}
                onChange={(e) => setProdDescription(e.target.value)}
                placeholder="Diferenciais, público-alvo, prova visual recomendada no vídeo 9:16..."
                className="mt-1 w-full rounded-lg border border-line-strong px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-muted">
                  Comissão Base (%)
                </label>
                <input aria-label="Comissão Base (%)"
                  type="number"
                  min={1}
                  max={60}
                  value={prodBaseComm}
                  onChange={(e) => setProdBaseComm(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted">
                  Comissão Meta (%)
                </label>
                <input aria-label="Comissão Meta (%)"
                  type="number"
                  min={1}
                  max={60}
                  value={prodElevatedComm}
                  onChange={(e) => setProdElevatedComm(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted">
                  Meta Vídeos
                </label>
                <input aria-label="Meta Vídeos"
                  type="number"
                  min={1}
                  max={200}
                  value={prodTargetVideos}
                  onChange={(e) => setProdTargetVideos(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted">
                  Amostras (un.)
                </label>
                <input aria-label="Amostras (un.)"
                  type="number"
                  min={0}
                  value={prodSamples}
                  onChange={(e) => setProdSamples(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs text-muted">
              <div>
                <label className="block text-[11px] font-semibold text-muted">
                  Limite diário por criador
                </label>
                <input aria-label="Limite diário por criador"
                  type="number"
                  min={1}
                  max={20}
                  value={prodDailyLimit}
                  onChange={(e) => setProdDailyLimit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted">
                  Pontuação mínima
                </label>
                <select aria-label="Pontuação mínima"
                  value={prodMinScore}
                  onChange={(e) => setProdMinScore(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line-strong bg-white px-2.5 py-1.5 font-mono text-xs"
                >
                  <option value="0">0 pts (Todos)</option>
                  <option value="400">400 pts (Prata+)</option>
                  <option value="600">600 pts (Ouro+)</option>
                  <option value="800">800 pts (Diamante)</option>
                </select>
              </div>
              <div className="flex flex-col justify-end gap-1.5 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodAcceptsAi}
                    onChange={(e) => setProdAcceptsAi(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-line-strong text-brand"
                  />
                  Aceita Vídeos IA
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodAcceptsLives}
                    onChange={(e) => setProdAcceptsLives(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-line-strong text-brand"
                  />
                  Aceita Transmissões ao Vivo
                </label>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={prodGenAiAngle}
                onChange={(e) => setProdGenAiAngle(e.target.checked)}
                className="h-4 w-4 rounded border-line-strong text-brand"
              />
              Gerar ângulo criativo 9:16 e comando de vídeo IA automaticamente ao importar
            </label>

            {productFormError && (
              <div className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{productFormError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingProduct}
              className="inline-flex w-full min-h-[42px] items-center justify-center gap-2 rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink disabled:opacity-60 transition-all"
            >
              {savingProduct ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Package className="h-4 w-4" />
              )}
              Importar Produto e Publicar no Catálogo Mansory
            </button>
          </form>
        </section>
      </div>

      {/* BATCH FILE IMPORT SECTION (CSV / JSON) */}
      <section className="rounded-xl border border-line bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-subtle pb-4">
          <div>
            <p className="text-xs font-semibold text-brand-strong">
              Importação em Lote via Arquivo · Estoque Isolado por Loja
            </p>
            <h3 className="text-base font-bold text-ink">
              Importar Produtos da Loja por Arquivo (CSV ou JSON)
            </h3>
            <p className="mt-1 text-xs text-muted max-w-3xl">
              Suba sua planilha CSV ou arquivo JSON com os produtos da loja{' '}
              <strong>{activeSellerStore.name}</strong>. Os produtos entram no estoque da loja e{' '}
              <strong>só ficam visíveis para os criadores após você criar uma campanha</strong> para
              eles.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadCsvTemplate}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line-strong bg-subtle px-3.5 py-2 text-xs font-semibold text-ink hover:bg-line/60 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Baixar planilha modelo (.CSV)
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-end">
          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-semibold text-muted">
              Loja de Destino *
            </label>
            <select
              value={targetStoreId || activeSellerStore.id}
              onChange={(e) => {
                setTargetStoreId(e.target.value);
                setActiveSellerStoreId(e.target.value);
              }}
              className="min-h-[42px] w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-xs font-semibold text-ink"
            >
              {state.stores.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.category})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-5">
            <label className="mb-1 block text-xs font-semibold text-muted">
              Arquivo de Produtos (.csv, .tsv ou .json)
            </label>
            <input
              type="file"
              accept=".csv,.tsv,.txt,.json,text/csv,application/json"
              onChange={(e) => void handleBatchFileChange(e.target.files?.[0])}
              className="block w-full rounded-lg border border-line-strong bg-subtle px-3 py-2 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              disabled={importingBatch || batchDrafts.length === 0}
              onClick={() => void handleConfirmBatchImport()}
              className="min-h-[42px] w-full rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-strong disabled:opacity-50"
            >
              {importingBatch
                ? 'Importando...'
                : batchDrafts.length > 0
                ? `Importar ${batchDrafts.length} produto(s)`
                : 'Importar para a Loja'}
            </button>
          </div>
        </div>

        {batchErrors.length > 0 && (
          <div className="rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
            {batchErrors.join(' · ')}
          </div>
        )}

        {batchDrafts.length > 0 && (
          <div className="rounded-xl border border-line bg-subtle/60 p-4 space-y-2.5">
            <p className="text-xs font-bold text-ink">
              Pré-visualização do arquivo "{batchFileName}" ({batchDrafts.length} produtos prontos):
            </p>
            <div className="max-h-48 overflow-y-auto divide-y divide-line text-xs bg-white rounded-lg border border-line px-3">
              {batchDrafts.map((item, idx) => (
                <div key={idx} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-semibold text-ink">{item.name}</p>
                    <p className="text-[11px] text-faint">
                      {item.category} · Comissão {item.baseCommissionPct}% → {item.elevatedCommissionPct}% · {item.samplesAvailable} amostras
                    </p>
                  </div>
                  <span className="font-mono font-bold text-ink">{formatBRL(item.priceBrl)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SAVED REAL STORES TABLE */}
      <section className="rounded-xl border border-line bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Lojas Reais Cadastradas ({realStores.length})
            </h3>
            <p className="text-xs text-faint">
              Salvas no banco de dados da plataforma e visíveis automaticamente na Classificação de
              Lojas Mansory.
            </p>
          </div>
          {realStores.length > 0 && (
            <button
              type="button"
              onClick={() => setMode('creator')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle whitespace-nowrap shrink-0"
            >
              Ver vitrine como Criador
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {realStores.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line bg-subtle px-5 py-6 text-center text-xs text-muted">
            Nenhuma loja real cadastrada ainda. Preencha o <strong>Passo 1</strong> acima com o
            link da sua loja do TikTok Shop para ativar seu cadastro real.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-faint">
                  <th className="py-2 pr-4 font-semibold">Loja & Link TikTok Shop</th>
                  <th className="py-2 px-3 font-semibold">Categoria / CNPJ</th>
                  <th className="py-2 px-3 font-semibold text-right">Comissão Líq.</th>
                  <th className="py-2 px-3 font-semibold text-right">Produtos</th>
                  <th className="py-2 pl-3 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {realStores.map((st) => {
                  const isActive = activeSellerStore.id === st.id;
                  const count = realProducts.filter((p) => p.storeId === st.id).length;
                  return (
                    <tr key={st.id} className="hover:bg-subtle/70">
                      <td className="py-3 pr-4">
                        <p className="font-bold text-ink">
                          {st.name}{' '}
                          {isActive && (
                            <span className="font-normal text-success">· Ativa no painel</span>
                          )}
                        </p>
                        {st.tiktokShopUrl && (
                          <a
                            href={safeHttpHref(st.tiktokShopUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-brand hover:underline max-w-[340px] truncate"
                          >
                            {st.tiktokShopUrl}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-3 text-muted">
                        <span>{st.category}</span>
                        {st.cnpj && (
                          <span className="block font-mono text-[11px] text-faint">
                            {st.cnpj}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-success tabular-nums">
                        {st.creatorNetCommissionPct}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-ink tabular-nums">
                        {count}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSellerStoreId(st.id);
                                setTargetStoreId(st.id);
                              }}
                              className="rounded-md border border-line-strong bg-white px-2.5 py-1 font-semibold text-muted hover:bg-subtle whitespace-nowrap"
                            >
                              Usar no painel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditStore(st)}
                            className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 text-muted hover:bg-subtle whitespace-nowrap"
                          >
                            <Pencil className="h-3 w-3" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteRealTikTokStore(st.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-danger/25 px-2.5 py-1 text-danger hover:bg-danger-soft whitespace-nowrap"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remover
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* IMPORTED REAL PRODUCTS TABLE */}
      <section className="rounded-xl border border-line bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Produtos Importados do TikTok Shop ({realProducts.length})
            </h3>
            <p className="text-xs text-faint">
              Todos os produtos abaixo já estão disponíveis na aba Produtos e Ângulos Criativos para
              divulgação pelos criadores.
            </p>
          </div>
        </div>

        {realProducts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line bg-subtle px-5 py-6 text-center text-xs text-muted">
            Nenhum produto importado pelo link do TikTok Shop ainda. Cole o link do seu produto no{' '}
            <strong>Passo 2</strong> acima e clique em <strong>Ler Link</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-faint">
                  <th className="py-2 pr-4 font-semibold">Produto</th>
                  <th className="py-2 px-3 font-semibold">Loja / ID TikTok</th>
                  <th className="py-2 px-3 font-semibold text-right">Preço</th>
                  <th className="py-2 px-3 font-semibold text-right">Comissão</th>
                  <th className="py-2 pl-3 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {realProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-subtle/70">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <ProductThumb src={p.imageUrl} alt={p.name} />
                        <div className="min-w-0">
                          <p className="font-bold text-ink truncate max-w-[300px]">
                            {p.name}
                          </p>
                          <p className="text-[11px] text-faint">
                            {p.category} · {p.angles.length} roteiro(s) · Limite {p.dailyLimit}/dia
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-ink">{p.sellerName}</p>
                      <p className="font-mono text-[11px] text-faint tabular-nums">
                        {p.tiktokProductId ? `ID ${p.tiktokProductId}` : 'Link direto'}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-ink tabular-nums">
                      {formatBRL(p.priceBrl)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-success tabular-nums">
                      {p.baseCommissionPct}% → {p.elevatedCommissionPct}%
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {p.active && !p.awaitingCampaign ? (
                          <span className="rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold text-success whitespace-nowrap">
                            Ativo p/ Criadores
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void activateProductWithCampaign(p.id)}
                            className="rounded-full bg-warning-soft border border-warning/30 px-2.5 py-1 text-[11px] font-semibold text-warning hover:bg-warning hover:text-white whitespace-nowrap transition-colors"
                            title="Produto oculto até ter campanha. Clique para liberar rapidamente ou crie uma campanha completa na aba Campanhas."
                          >
                            Aguardando Campanha · Liberar
                          </button>
                        )}
                        <a
                          href={safeHttpHref(p.tiktokShopUrl || p.affiliateLink)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 text-muted hover:bg-subtle whitespace-nowrap"
                        >
                          Link TikTok
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void deleteRealTikTokProduct(p.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-danger/25 px-2.5 py-1 text-danger hover:bg-danger-soft whitespace-nowrap"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remover
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
