import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { StoreProfile } from '../../state/types.ts';
import { safeHttpHref } from '../../lib/format.ts';
import {
  DASHBOARD_MEDIA,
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
  } = useCreatorRewardsStore();

  const realStores = state.stores.filter((s) => s.isRealRegistered);

  // ==================== REAL STORE REGISTRATION ====================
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
  const [storeCommissionPct, setStoreCommissionPct] = useState('10');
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

  const creatorNetPreview = Math.max(
    1,
    Number((Number(storeCommissionPct || 10) - Number(storeAgencyFeePct || 3)).toFixed(1))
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
      const resp = await fetch('/api/tiktok-shop/inspect-link', {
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
      setStoreInspectMsg({
        tone: data.status === 'extracted' ? 'ok' : 'warn',
        text: data.shopHandle
          ? `Link oficial validado (${data.shopHandle}). Confirme os dados abaixo e salve o cadastro real da loja.`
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
    setStoreCommissionPct(String(store.avgCommissionPct || 10));
    setStoreAgencyFeePct(String(store.agencyFeePct || 3));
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
    setStoreCommissionPct('10');
    setStoreAgencyFeePct('3');
    setStoreSampleStock('20');
    setStoreMinScore('0');
    setStoreAcceptsAi(true);
    setStoreAcceptsLives(true);
    setStoreBannerUrl('');
    setStoreFormError('');
    setStoreInspectMsg(null);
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

  async function handleSaveStore(e: React.FormEvent) {
    e.preventDefault();
    setStoreFormError('');
    if (storeName.trim().length < 2) {
      setStoreFormError('Informe o nome oficial da sua loja no TikTok Shop.');
      return;
    }
    if (!storeUrl.trim().startsWith('http')) {
      setStoreFormError('Cole o link oficial da loja do TikTok Shop (começando com https://).');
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
      avgCommissionPct: Number(storeCommissionPct || 10),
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

      resetStoreForm();
      clearBrandOnboardingDraft();
    } finally {
      setSavingStore(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-1.5">
            <p className="text-xs font-semibold text-indigo-700">
              Integração Oficial TikTok Shop · Banco de Dados Persistente
            </p>
            <h2 className="text-xl font-bold text-slate-900 text-balance">
              Cadastro Real da Loja no TikTok Shop
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Cadastre sua loja oficial do TikTok Shop com o link da loja e os dados comerciais
              padrão. Tudo fica salvo no banco de dados da plataforma para ativação de campanhas de
              cupons e amostras com os criadores.
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs text-slate-600 font-mono tabular-nums">
            <div>
              <span className="font-sans text-slate-500 block">Lojas reais salvas</span>
              <span className="text-lg font-bold text-slate-900">{realStores.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Store Registration Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-semibold text-slate-500">Cadastro Real da Loja</p>
            <h3 className="text-base font-bold text-slate-900">
              {editingStoreId
                ? 'Editar Loja TikTok Shop Cadastrada'
                : 'Cadastrar Loja Oficial do TikTok Shop'}
            </h3>
          </div>
          {editingStoreId && (
            <button
              type="button"
              onClick={resetStoreForm}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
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
              className="block text-xs font-semibold text-slate-700"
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
                placeholder="https://www.tiktok.com/@sualoja"
                className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={storeInspecting}
                onClick={handleInspectStoreLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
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
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : storeInspectMsg.tone === 'warn'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {storeInspectMsg.tone === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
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
                className="block text-xs font-semibold text-slate-700"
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
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="real-store-handle"
                className="block text-xs font-semibold text-slate-700"
              >
                @ da Loja no TikTok (opcional)
              </label>
              <input
                id="real-store-handle"
                type="text"
                value={storeHandle}
                onChange={(e) => setStoreHandle(e.target.value)}
                placeholder="@sualojaoficial"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="real-store-category"
                className="block text-xs font-semibold text-slate-700"
              >
                Categoria Principal *
              </label>
              <select
                id="real-store-category"
                value={storeCategory}
                onChange={(e) => setStoreCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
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
                className="block text-xs font-semibold text-slate-700"
              >
                CNPJ ou CPF Empresarial
              </label>
              <input
                id="real-store-cnpj"
                type="text"
                value={storeCnpj}
                onChange={(e) => setStoreCnpj(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Responsável</label>
              <input
                type="text"
                value={storeContactName}
                onChange={(e) => setStoreContactName(e.target.value)}
                placeholder="Nome completo"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">E-mail</label>
              <input
                type="email"
                value={storeContactEmail}
                onChange={(e) => setStoreContactEmail(e.target.value)}
                placeholder="contato@loja.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">WhatsApp</label>
              <input
                type="tel"
                value={storeContactWhatsapp}
                onChange={(e) => setStoreContactWhatsapp(e.target.value)}
                placeholder="(11) 99999-9999"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Standard Commission & Operational Parameters */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Comissão Padrão (%)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                step="0.5"
                value={storeCommissionPct}
                onChange={(e) => setStoreCommissionPct(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Taxa Agência (%)
              </label>
              <input
                type="number"
                min={0}
                max={20}
                step="0.5"
                value={storeAgencyFeePct}
                onChange={(e) => setStoreAgencyFeePct(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Amostras (un.)</label>
              <input
                type="number"
                min={0}
                value={storeSampleStock}
                onChange={(e) => setStoreSampleStock(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Pontuação Mínima</label>
              <select
                value={storeMinScore}
                onChange={(e) => setStoreMinScore(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs"
              >
                <option value="0">0 (Todos)</option>
                <option value="400">400 (Prata+)</option>
                <option value="600">600 (Ouro+)</option>
                <option value="800">800 (Diamante)</option>
              </select>
            </div>
          </div>

          <p className="text-xs text-slate-600 font-mono tabular-nums">
            Comissão padrão configurada:{' '}
            <strong className="text-emerald-700">{creatorNetPreview}% Criador</strong> ·{' '}
            <strong className="text-slate-900">{storeAgencyFeePct}% Mansory</strong>
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Descrição da loja para os criadores
            </label>
            <textarea
              rows={2}
              value={storeDescription}
              onChange={(e) => setStoreDescription(e.target.value)}
              placeholder="Diferenciais da loja, prazo de envio de amostras, foco de conversão no TikTok Shop..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          {/* Banner upload or URL */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-3 min-w-0">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-indigo-700 hover:text-indigo-800 whitespace-nowrap shrink-0">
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
                <span className="truncate text-emerald-700 font-medium">
                  Imagem selecionada
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 text-slate-700">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={storeAcceptsAi}
                  onChange={(e) => setStoreAcceptsAi(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Vídeos IA
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={storeAcceptsLives}
                  onChange={(e) => setStoreAcceptsLives(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Transmissões ao Vivo
              </label>
            </div>
          </div>

          {storeFormError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{storeFormError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={savingStore}
            className="inline-flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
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

      {/* SAVED REAL STORES TABLE */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Lojas Reais Cadastradas ({realStores.length})
            </h3>
            <p className="text-xs text-slate-500">
              Salvas no banco de dados da plataforma e visíveis automaticamente na Classificação de
              Lojas Mansory.
            </p>
          </div>
          {realStores.length > 0 && (
            <button
              type="button"
              onClick={() => setMode('creator')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Ver vitrine como Criador
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {realStores.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-5 py-6 text-center text-xs text-slate-600">
            Nenhuma loja real cadastrada ainda. Preencha o formulário acima com o link da sua loja
            do TikTok Shop para ativar seu cadastro real.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Loja & Link TikTok Shop</th>
                  <th className="py-2 px-3 font-semibold">Categoria / CNPJ</th>
                  <th className="py-2 px-3 font-semibold text-right">Comissão Padrão</th>
                  <th className="py-2 pl-3 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {realStores.map((st) => {
                  const isActive = activeSellerStore.id === st.id;
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-bold text-slate-900">
                          {st.name}{' '}
                          {isActive && (
                            <span className="font-normal text-emerald-700">· Ativa no painel</span>
                          )}
                        </p>
                        {st.tiktokShopUrl && (
                          <a
                            href={safeHttpHref(st.tiktokShopUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline max-w-[340px] truncate"
                          >
                            {st.tiktokShopUrl}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        <span>{st.category}</span>
                        {st.cnpj && (
                          <span className="block font-mono text-[11px] text-slate-500">
                            {st.cnpj}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                        {st.creatorNetCommissionPct}%
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => setActiveSellerStoreId(st.id)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                            >
                              Usar no painel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditStore(st)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                          >
                            <Pencil className="h-3 w-3" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteRealTikTokStore(st.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50 whitespace-nowrap"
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
    </div>
  );
}
