import { authedFetch } from '../../lib/api.ts';
import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileVideo,
  Lock,
  Sparkles,
  Store,
  Upload,
} from 'lucide-react';
import { ProductItem, StoreProfile } from '../../state/types.ts';
import {
  getProgressiveVideoTier,
  useCreatorRewardsStore,
} from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateTimeBR, safeHttpHref } from '../../lib/format.ts';
import { getDashboardImageObjectPosition } from '../../lib/dashboardMedia.ts';

export function findStoreForProduct(
  product: ProductItem,
  stores: StoreProfile[]
): StoreProfile | undefined {
  if (product.storeId) {
    const byId = stores.find((s) => s.id === product.storeId);
    if (byId) return byId;
  }
  const sellerLower = product.sellerName.toLowerCase();
  return stores.find((s) => {
    const firstPart = s.name.split('·')[0].trim().toLowerCase();
    const secondPart = s.name.split('·')[1]?.trim().toLowerCase();
    return (
      sellerLower.includes(firstPart) ||
      (secondPart ? sellerLower.includes(secondPart) : false) ||
      s.name.toLowerCase().includes(sellerLower)
    );
  });
}

export function getProductsForStore(
  store: StoreProfile,
  products: ProductItem[]
): ProductItem[] {
  const firstPart = store.name.split('·')[0].trim().toLowerCase();
  const secondPart = store.name.split('·')[1]?.trim().toLowerCase();
  return products.filter((p) => {
    if (p.storeId === store.id) return true;
    if (p.storeId && p.storeId !== store.id) return false;
    const sellerLower = p.sellerName.toLowerCase();
    return (
      sellerLower.includes(firstPart) ||
      (secondPart ? sellerLower.includes(secondPart) : false) ||
      store.name.toLowerCase().includes(sellerLower)
    );
  });
}

interface ProductCardProps {
  product: ProductItem;
  store?: StoreProfile;
  isSelected: boolean;
  activeCreatorScore: number;
  copiedId: string | null;
  onSelectAngles: (productId: string) => void;
  onCopyLink: (productId: string, link: string) => void;
  onSelectForSubmission: (productId: string) => void;
  onOpenStore?: (storeId: string) => void;
}

export function ProductCard({
  product,
  store,
  isSelected,
  activeCreatorScore,
  copiedId,
  onSelectAngles,
  onCopyLink,
  onSelectForSubmission,
  onOpenStore,
}: ProductCardProps) {
  const lockedByScore = activeCreatorScore < product.minScoreRequired;
  const limitReached = product.todayCount >= product.dailyLimit;
  const progressPct = Math.min(
    100,
    Math.round((product.validVideosCount / Math.max(1, product.targetValidVideos)) * 100)
  );
  const currentComm = product.upgraded15Confirmed
    ? product.elevatedCommissionPct
    : product.baseCommissionPct;

  return (
    <div
      className={`rounded-xl border bg-white p-5 flex flex-col justify-between transition ${
        isSelected ? 'border-indigo-500 ring-1 ring-indigo-500/20' : 'border-slate-200'
      }`}
    >
      <div className="flex gap-4">
        <div className="h-24 w-24 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0">
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover ${getDashboardImageObjectPosition(product.imageUrl)}`}
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                {store && onOpenStore ? (
                  <button
                    type="button"
                    onClick={() => onOpenStore(store.id)}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800 hover:underline truncate"
                  >
                    <Store className="h-3 w-3 shrink-0" />
                    <span className="truncate">{store.name}</span>
                  </button>
                ) : (
                  <span className="font-semibold text-indigo-600 truncate">
                    {product.sellerName}
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span className="truncate">{product.category}</span>
                {product.isRealImported && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-emerald-700">TikTok Shop Real</span>
                  </>
                )}
              </div>
              <h3 className="mt-0.5 text-sm font-bold text-slate-900 leading-snug">
                {product.name}
              </h3>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-slate-900 shrink-0">
              {formatBRL(product.priceBrl)}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
            <span>
              Comissão: <strong className="text-emerald-700">{currentComm}%</strong>
              {product.agencyCommissionPct
                ? ` (+${product.agencyCommissionPct}% ag.)`
                : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Hoje:{' '}
              <strong>
                {product.todayCount}/{product.dailyLimit}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Pontuação ≥ <strong>{product.minScoreRequired}</strong>
            </span>
            {(product.samplesAvailable ?? 0) > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.samplesAvailable} amostras</span>
              </>
            )}
          </div>

          <div className="mt-2.5">
            <div className="flex justify-between text-[11px] text-slate-500 mb-1">
              <span>
                Progressão {product.baseCommissionPct}% → {product.elevatedCommissionPct}% (
                {product.validVideosCount}/{product.targetValidVideos} vídeos válidos)
              </span>
              <span className="font-mono tabular-nums">{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-100">
              <div
                className={`h-full transition-all ${
                  product.upgraded15Confirmed ? 'bg-emerald-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {product.extraBonusNote && (
            <p className="mt-2 text-xs text-indigo-700">{product.extraBonusNote}</p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectAngles(product.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition ${
              isSelected
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Roteiros e IA ({product.angles.length})
          </button>
          <button
            type="button"
            onClick={() => onCopyLink(product.id, product.affiliateLink)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copiedId === product.id ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" /> Link copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Link afiliado
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          disabled={lockedByScore || limitReached}
          onClick={() => onSelectForSubmission(product.id)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition ${
            lockedByScore || limitReached
              ? 'bg-slate-300 cursor-not-allowed'
              : 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530]'
          }`}
        >
          {lockedByScore ? (
            <>
              <Lock className="h-3.5 w-3.5" /> Exige {product.minScoreRequired} pts
            </>
          ) : limitReached ? (
            'Limite diário atingido'
          ) : (
            'Enviar vídeo'
          )}
        </button>
      </div>
    </div>
  );
}

interface ProductAnglesPanelProps {
  product: ProductItem;
  activeCreatorScore: number;
  onSelectForSubmission: (productId: string) => void;
}

export function ProductAnglesPanel({
  product,
  activeCreatorScore,
  onSelectForSubmission,
}: ProductAnglesPanelProps) {
  const { addProductAngle } = useCreatorRewardsStore();
  const [generatingAI, setGeneratingAI] = useState(false);

  const lockedByScore = activeCreatorScore < product.minScoreRequired;
  const limitReached = product.todayCount >= product.dailyLimit;

  async function handleGenerateAngleAI() {
    setGeneratingAI(true);
    try {
      const resp = await authedFetch('/api/gemini/angle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: product.name,
          category: product.category,
          priceBrl: product.priceBrl,
          existingAngles: product.angles.map((a) => a.angleTitle),
        }),
      });
      if (!resp.ok) throw new Error('Falha ao gerar ângulo');
      const data = (await resp.json()) as {
        angleTitle: string;
        hook3s: string;
        script916: string;
        aiVideoPrompt: string;
      };
      addProductAngle(product.id, {
        id: `ang-${Date.now().toString(36)}`,
        angleTitle: data.angleTitle,
        hook3s: data.hook3s,
        script916: data.script916,
        aiVideoPrompt: data.aiVideoPrompt,
        isAiGenerated: true,
      });
    } catch {
      addProductAngle(product.id, {
        id: `ang-${Date.now().toString(36)}`,
        angleTitle: `Demonstração Prática — ${product.name.split(' ')[0]}`,
        hook3s: `"Testei ${product.name} na rotina real e olha o resultado em 15 segundos."`,
        script916:
          '[0-3s] Gancho direto com close no produto.\n[3-14s] Prova prática do diferencial no uso real.\n[14-20s] Chamada para o carrinho oficial do TikTok Shop.',
        aiVideoPrompt: `Vídeo vertical 9:16 comercial autêntico demonstrando ${product.name}, iluminação natural nítida, foco real nos detalhes do produto.`,
        isAiGenerated: true,
      });
    } finally {
      setGeneratingAI(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-indigo-600">
            Diretrizes, Roteiros 9:16 e Comandos de Vídeo IA
          </p>
          <h2 className="text-lg font-bold text-slate-900">{product.name}</h2>
          <a
            href={safeHttpHref(product.affiliateLink)}
            target="_blank"
            rel="noreferrer"
            className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-slate-500 hover:text-indigo-600 truncate"
          >
            <span className="truncate">{product.affiliateLink}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={generatingAI}
            onClick={handleGenerateAngleAI}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            {generatingAI ? 'Gerando ângulo inédito...' : 'Gerar Ângulo com IA'}
          </button>
          <button
            type="button"
            disabled={lockedByScore || limitReached}
            onClick={() => onSelectForSubmission(product.id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition ${
              lockedByScore || limitReached
                ? 'bg-slate-300 cursor-not-allowed'
                : 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530]'
            }`}
          >
            {lockedByScore
              ? `Exige ${product.minScoreRequired} pts`
              : limitReached
              ? 'Limite diário atingido'
              : 'Enviar vídeo deste produto'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {product.angles.map((ang) => (
          <div
            key={ang.id}
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900">{ang.angleTitle}</h4>
              {ang.isAiGenerated && (
                <span className="text-[11px] font-semibold text-indigo-700 shrink-0">
                  Gerado via IA
                </span>
              )}
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Gancho (0–3s)</p>
              <p className="text-xs font-medium text-slate-900">{ang.hook3s}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Roteiro 9:16</p>
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 leading-relaxed">
                {ang.script916}
              </pre>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500">Comando de Vídeo IA</p>
              <p className="rounded border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700">
                {ang.aiVideoPrompt}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface VideoSubmissionWorkspaceProps {
  selectedProductId?: string;
  onSelectProductId?: (productId: string) => void;
  scopedStore?: StoreProfile;
  availableProducts?: ProductItem[];
  onSwitchToAllProducts?: () => void;
}

export function VideoSubmissionWorkspace({
  selectedProductId,
  onSelectProductId,
  scopedStore,
  availableProducts,
  onSwitchToAllProducts,
}: VideoSubmissionWorkspaceProps) {
  const { state, activeCreator, submitVideo } = useCreatorRewardsStore();

  const productOptions =
    availableProducts && availableProducts.length > 0 ? availableProducts : state.products;

  const [productId, setProductId] = useState(
    selectedProductId && productOptions.some((p) => p.id === selectedProductId)
      ? selectedProductId
      : productOptions[0]?.id || ''
  );
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [fileName, setFileName] = useState('video_ai_vertical_9_16.mp4');
  const [notes, setNotes] = useState('');
  const [lastSubmittedVideoId, setLastSubmittedVideoId] = useState<string | null>(null);
  const [historyScope, setHistoryScope] = useState<'store' | 'all'>(
    scopedStore ? 'store' : 'all'
  );

  useEffect(() => {
    if (selectedProductId && productOptions.some((p) => p.id === selectedProductId)) {
      setProductId(selectedProductId);
    } else if (!productOptions.some((p) => p.id === productId)) {
      setProductId(productOptions[0]?.id || '');
    }
  }, [selectedProductId, productOptions, productId]);

  useEffect(() => {
    setHistoryScope(scopedStore ? 'store' : 'all');
  }, [scopedStore?.id]);

  const myAllVideos = state.videos.filter((v) => v.creatorId === activeCreator.id);
  const scopedProductIds = new Set(productOptions.map((p) => p.id));
  const myVisibleVideos =
    scopedStore && historyScope === 'store'
      ? myAllVideos.filter((v) => scopedProductIds.has(v.productId))
      : myAllVideos;

  const latestVideo =
    (lastSubmittedVideoId ? myAllVideos.find((v) => v.id === lastSubmittedVideoId) : null) ||
    myVisibleVideos[0] ||
    myAllVideos[0] ||
    null;

  const currentTier = getProgressiveVideoTier(
    activeCreator.validVideosTotal,
    state.economyConfig
  );

  const selectedProductObj = state.products.find((p) => p.id === productId);

  function handleProductChange(nextId: string) {
    setProductId(nextId);
    onSelectProductId?.(nextId);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!productId) return;
    const res = submitVideo({ productId, tiktokUrl, fileName, notes });
    if (res.ok && res.data) {
      const payload = res.data as { videoId: string };
      setLastSubmittedVideoId(payload.videoId);
      setTiktokUrl('');
      setNotes('');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">
            {scopedStore
              ? `Enviar Vídeo para ${scopedStore.name}`
              : 'Enviar Vídeos para Revisão do Admin'}
          </h2>
          <p className="mt-1 text-xs text-gray-600 max-w-2xl leading-relaxed">
            Cole o link oficial do seu vídeo no TikTok. Cada link é verificado contra duplicidade e
            entra automaticamente na fila de <strong>revisão manual do Admin</strong>. Após aprovação,
            suas Moedas de Criador (CC) e pontos no ranking são creditados na sua conta.
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs">
          <p className="font-semibold text-emerald-900">Sua faixa progressiva atual</p>
          <p className="mt-0.5 font-mono font-bold tabular-nums text-emerald-800">
            {currentTier.tierLabel}: +{currentTier.baseCC} CC/vídeo (+
            {state.economyConfig.ccPerExceptionalBonus} CC se Nota ≥ 90)
          </p>
        </div>
      </div>

      {scopedStore && availableProducts && availableProducts.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-6 text-xs text-gray-600 flex flex-wrap items-center justify-between gap-3">
          <span>
            Esta loja ainda não tem produtos ativos para envio de vídeo nesta sessão.
          </span>
          {onSwitchToAllProducts && (
            <button
              type="button"
              onClick={onSwitchToAllProducts}
              className="min-h-[42px] rounded-lg bg-gray-900 px-3.5 py-2 font-semibold text-white hover:bg-gray-800 whitespace-nowrap shrink-0"
            >
              Ver produtos de todas as lojas
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-3 rounded-xl border border-gray-200 bg-white p-5 sm:p-6 space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                Produto da campanha *
              </label>
              <select
                value={productId}
                onChange={(e) => handleProductChange(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F1016] focus:border-[#0B1530] focus:outline-none"
              >
                {productOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.sellerName} ({p.todayCount}/{p.dailyLimit} hoje · Score ≥{' '}
                    {p.minScoreRequired})
                  </option>
                ))}
              </select>
              {selectedProductObj && (
                <p className="mt-1.5 text-xs text-gray-500 font-mono tabular-nums">
                  {formatBRL(selectedProductObj.priceBrl)} · Comissão{' '}
                  <strong className="text-emerald-700">
                    {selectedProductObj.upgraded15Confirmed
                      ? selectedProductObj.elevatedCommissionPct
                      : selectedProductObj.baseCommissionPct}
                    %
                  </strong>{' '}
                  · Meta 15%: {selectedProductObj.validVideosCount}/
                  {selectedProductObj.targetValidVideos} vídeos
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                Link do vídeo publicado no TikTok *
              </label>
              <input
                type="url"
                inputMode="url"
                required
                value={tiktokUrl}
                onChange={(e) => setTiktokUrl(e.target.value)}
                placeholder="https://www.tiktok.com/@seuperfil/video/750123456"
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F1016] focus:border-[#0B1530] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-gray-500">
                Cole o link completo do vídeo público no TikTok. Links já enviados são bloqueados automaticamente contra duplicidade.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                Referência do arquivo 9:16 (opcional)
              </label>
              <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F1F5FA]/70 px-3.5 py-2.5 text-xs text-[#4A4B57] hover:border-[#0B1530]">
                <span className="flex items-center gap-2 truncate">
                  <FileVideo className="h-4 w-4 text-[#0B1530] shrink-0" />
                  <span className="truncate">{fileName}</span>
                </span>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setFileName(f.name);
                  }}
                />
                <span className="inline-flex items-center gap-1 font-semibold text-[#0B1530] shrink-0">
                  <Upload className="h-3.5 w-3.5" /> Selecionar
                </span>
              </label>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                Observações de roteiro / ferramenta usada (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Demonstração prática com legenda nativa"
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F1016] focus:border-[#0B1530] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="min-h-[48px] w-full rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
            >
              Enviar Link para Revisão do Admin
            </button>
          </form>

          {/* Latest Submission Status Card */}
          <div className="lg:col-span-2 rounded-xl border border-gray-200 bg-white p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-gray-900">Status do Último Vídeo Enviado</h3>
            {latestVideo ? (
              <>
                <div className="flex items-baseline justify-between gap-2 border-b border-gray-100 pb-3">
                  <div className="min-w-0 pr-2">
                    <p className="text-xs text-gray-500 truncate">{latestVideo.productName}</p>
                    <p
                      className={`text-xs font-bold mt-0.5 ${
                        latestVideo.status === 'aprovado'
                          ? 'text-emerald-700'
                          : latestVideo.status === 'reprovado'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {latestVideo.status === 'revisao_humana'
                        ? 'Aguardando revisão do Admin'
                        : latestVideo.status === 'aprovado'
                        ? 'Aprovado pelo Admin'
                        : 'Reprovado pelo Admin'}
                    </p>
                  </div>
                  <p className="font-mono text-xl font-bold tabular-nums text-gray-900 shrink-0">
                    {latestVideo.status === 'revisao_humana' ? 'Pendente' : `${latestVideo.qualityScore}/100`}
                  </p>
                </div>

                {latestVideo.status !== 'revisao_humana' && (
                  <div className="space-y-2 text-xs">
                    {[
                      { label: 'Originalidade', val: latestVideo.breakdown.originality, max: 25 },
                      { label: 'Qualidade visual', val: latestVideo.breakdown.visual, max: 20 },
                      {
                        label: 'Apresentação do produto',
                        val: latestVideo.breakdown.productPresentation,
                        max: 20,
                      },
                      { label: 'Roteiro e gancho', val: latestVideo.breakdown.script, max: 15 },
                      {
                        label: 'Áudio e legendas',
                        val: latestVideo.breakdown.audioCaptions,
                        max: 10,
                      },
                      {
                        label: 'Estrutura comercial / chamada',
                        val: latestVideo.breakdown.commercialStructure,
                        max: 10,
                      },
                    ].map((c) => (
                      <div key={c.label}>
                        <div className="flex justify-between mb-0.5">
                          <span className="text-gray-600">{c.label}</span>
                          <span className="font-mono font-semibold tabular-nums text-gray-900">
                            {c.val}/{c.max}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5FA]">
                          <div
                            className="h-full bg-[#0B1530]"
                            style={{ width: `${(c.val / c.max) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700 leading-relaxed">
                  {latestVideo.feedback}
                </div>

                <a
                  href={safeHttpHref(latestVideo.tiktokUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1530] hover:underline break-all"
                >
                  Abrir vídeo salvo no TikTok <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </>
            ) : (
              <p className="text-xs text-gray-500">
                Nenhum vídeo enviado ainda. Cole o link do seu primeiro vídeo ao lado.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Submissions history (cards on mobile, table on md+) */}
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-gray-900">
            Meus Envios de Vídeos ({myVisibleVideos.length})
          </h3>
          {scopedStore && (
            <div className="flex items-center gap-1 rounded-lg bg-gray-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => setHistoryScope('store')}
                className={`min-h-[34px] rounded-md px-2.5 py-1 font-semibold whitespace-nowrap shrink-0 transition ${
                  historyScope === 'store'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Desta loja
              </button>
              <button
                type="button"
                onClick={() => setHistoryScope('all')}
                className={`min-h-[34px] rounded-md px-2.5 py-1 font-semibold whitespace-nowrap shrink-0 transition ${
                  historyScope === 'all'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Todas as lojas ({myAllVideos.length})
              </button>
            </div>
          )}
        </div>

        {myVisibleVideos.length === 0 ? (
          <p className="py-4 text-xs text-gray-500">
            Nenhum vídeo enviado ainda{' '}
            {scopedStore && historyScope === 'store' ? 'para esta loja' : ''}.
          </p>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="space-y-3 md:hidden">
              {myVisibleVideos.map((v) => (
                <div
                  key={v.id}
                  className="rounded-xl border border-gray-200 p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-gray-900">{v.productName}</p>
                    <span
                      className={`shrink-0 font-semibold ${
                        v.status === 'aprovado'
                          ? 'text-emerald-700'
                          : v.status === 'reprovado'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {v.status === 'revisao_humana'
                        ? 'Aguardando Admin'
                        : v.status === 'aprovado'
                        ? 'Aprovado'
                        : 'Reprovado'}
                    </span>
                  </div>
                  <a
                    href={safeHttpHref(v.tiktokUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-emerald-700 hover:underline break-all"
                  >
                    {v.tiktokUrl}
                  </a>
                  <div className="flex items-center justify-between pt-1.5 border-t border-gray-100 text-gray-600">
                    <span className="font-mono">
                      {v.creditsAwarded > 0
                        ? `+${v.creditsAwarded} CC · +${v.dailyPointsAwarded} pts`
                        : '0 CC'}
                    </span>
                    <span className="font-mono text-[11px] text-gray-500">
                      {formatDateTimeBR(v.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500">
                    <th className="py-2 pr-3 font-semibold">Produto / Link</th>
                    <th className="py-2 px-3 font-semibold">Nota</th>
                    <th className="py-2 px-3 font-semibold">Recompensa</th>
                    <th className="py-2 px-3 font-semibold">Situação</th>
                    <th className="py-2 pl-3 font-semibold text-right">Data</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {myVisibleVideos.map((v) => (
                    <tr key={v.id} className="hover:bg-gray-50/70">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-gray-900">{v.productName}</p>
                        <a
                          href={safeHttpHref(v.tiktokUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-700 hover:underline break-all"
                        >
                          {v.tiktokUrl}
                        </a>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold tabular-nums">
                        {v.status === 'revisao_humana' ? 'Pendente' : `${v.qualityScore}/100`}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-emerald-700">
                        {v.creditsAwarded > 0
                          ? `+${v.creditsAwarded} CC · +${v.dailyPointsAwarded} pts`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        <span
                          className={
                            v.status === 'aprovado'
                              ? 'text-emerald-700'
                              : v.status === 'reprovado'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }
                        >
                          {v.status === 'revisao_humana'
                            ? 'Aguardando Admin'
                            : v.status === 'aprovado'
                            ? 'Aprovado'
                            : 'Reprovado'}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-gray-500">
                        {formatDateTimeBR(v.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
