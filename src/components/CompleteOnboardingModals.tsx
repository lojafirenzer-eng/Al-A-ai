import { useState } from 'react';
import { CheckCircle2, FileCheck2, ShieldCheck, Store, X } from 'lucide-react';
import { CreatorRecord, StoreProfile } from '../state/types.ts';
import { useCreatorRewardsStore } from '../state/useCreatorRewardsStore.tsx';

const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

const AI_TOOL_OPTIONS = [
  'Kling / Seedance',
  'Veo / Sora',
  'HeyGen',
  'CapCut IA',
  'ElevenLabs',
  'Midjourney / Flux',
];

const NICHE_OPTIONS = [
  'Beleza & Skincare',
  'Tech & Áudio',
  'Casa & Cozinha',
  'Fitness & Hidratação',
  'Moda & Acessórios',
  'Pet & Utilidades',
];

const BRAND_CATEGORIES = [
  'Beleza & Skincare',
  'Saúde & Bem-estar',
  'Casa & Cozinha',
  'Fitness & Hidratação',
  'Tech & Acessórios',
  'Moda & Lifestyle',
  'Pet & Utilidades',
];

interface CompleteCreatorOnboardingModalProps {
  open: boolean;
  creator: CreatorRecord;
  onClose: () => void;
}

export function CompleteCreatorOnboardingModal({
  open,
  creator,
  onClose,
}: CompleteCreatorOnboardingModalProps) {
  const { completeCreatorOnboarding } = useCreatorRewardsStore();

  const [cpf, setCpf] = useState(creator.cpf || '');
  const [uf, setUf] = useState(creator.uf || 'SP');
  const [tiktokHandle, setTiktokHandle] = useState(creator.tiktokHandle || '');
  const [tiktokUrl, setTiktokUrl] = useState(
    creator.tiktokUrl || `https://www.tiktok.com/${creator.tiktokHandle || '@seuperfil'}`
  );
  const [followers, setFollowers] = useState(String(creator.followers || 10000));
  const [videoLink1, setVideoLink1] = useState(creator.sampleVideoLinks[0] || '');
  const [videoLink2, setVideoLink2] = useState(creator.sampleVideoLinks[1] || '');
  const [videoLink3, setVideoLink3] = useState(creator.sampleVideoLinks[2] || '');
  const [inTiktokShop, setInTiktokShop] = useState(creator.inTiktokShop);
  const [hasAffiliateAccess, setHasAffiliateAccess] = useState(creator.hasAffiliateAccess);
  const [proofFileName, setProofFileName] = useState(
    creator.proofFileName || 'print_tiktok_shop.png'
  );
  const [aiTools, setAiTools] = useState<string[]>(
    creator.aiTools.length > 0 ? creator.aiTools : ['Kling / Seedance', 'CapCut IA']
  );
  const [niches, setNiches] = useState<string[]>(
    creator.niches.length > 0 ? creator.niches : ['Beleza & Skincare']
  );
  const [portfolioUrl, setPortfolioUrl] = useState(creator.portfolioUrl || '');
  const [referredByCode, setReferredByCode] = useState(creator.referredByCode || '');
  const [whatsappOptIn, setWhatsappOptIn] = useState(creator.whatsappOptIn);
  const [acceptedLgpd, setAcceptedLgpd] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  function toggleSelection(list: string[], value: string, setter: (v: string[]) => void) {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cpf.trim()) {
      setError('Informe seu CPF para validação cadastral.');
      return;
    }
    if (!tiktokHandle.trim() || !tiktokUrl.trim()) {
      setError('Confirme seu @ e o link do perfil no TikTok.');
      return;
    }
    if (!videoLink1.trim()) {
      setError('Informe ao menos 1 link de vídeo publicado para avaliação.');
      return;
    }
    if (aiTools.length === 0 || niches.length === 0) {
      setError('Selecione ao menos uma ferramenta de IA e um nicho de atuação.');
      return;
    }
    if (!acceptedLgpd) {
      setError('Aceite a LGPD e o Regulamento de Qualidade para concluir o cadastro.');
      return;
    }

    const res = completeCreatorOnboarding(creator.id, {
      cpf,
      uf,
      tiktokHandle,
      tiktokUrl,
      followers: Number(followers || 0),
      sampleVideoLinks: [videoLink1, videoLink2, videoLink3],
      inTiktokShop,
      hasAffiliateAccess,
      proofFileName,
      aiTools,
      niches,
      portfolioUrl,
      referredByCode: referredByCode.trim() || undefined,
      whatsappOptIn,
    });

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setError('');
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-creator-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-xs font-semibold text-teal-700">Etapa 2 de 2 · Pendência cadastral</p>
            <h2 id="complete-creator-title" className="text-lg font-bold text-slate-900">
              Concluir restante do cadastro de Criador
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Etapa 1 summary */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-slate-700">
            <div className="flex items-center gap-2 font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Etapa 1 já concluída (Acesso liberado)
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <p>
                <span className="text-slate-500">Nome:</span> <strong>{creator.name}</strong>
              </p>
              <p>
                <span className="text-slate-500">TikTok:</span>{' '}
                <strong className="font-mono">{creator.tiktokHandle}</strong>
              </p>
              <p>
                <span className="text-slate-500">E-mail:</span> <strong>{creator.email}</strong>
              </p>
              <p>
                <span className="text-slate-500">WhatsApp:</span> <strong>{creator.whatsapp}</strong>
              </p>
              {creator.onboardingFocus && (
                <p className="sm:col-span-2">
                  <span className="text-slate-500">Frente de atuação:</span>{' '}
                  <strong>{creator.onboardingFocus}</strong>
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Dados complementares */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">CPF *</label>
              <input
                type="text"
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Estado (UF) *</label>
              <select
                value={uf}
                onChange={(e) => setUf(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                {BRAZIL_UFS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Perfil TikTok Shop */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Perfil TikTok (@) *</label>
              <input
                type="text"
                value={tiktokHandle}
                onChange={(e) => setTiktokHandle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Link do Perfil *</label>
              <input
                type="url"
                value={tiktokUrl}
                onChange={(e) => setTiktokUrl(e.target.value)}
                placeholder="https://www.tiktok.com/@seuperfil"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Seguidores</label>
              <input
                type="number"
                min={0}
                value={followers}
                onChange={(e) => setFollowers(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">
              Links de vídeos publicados (mínimo 1 para validação inicial) *
            </label>
            <input
              type="url"
              value={videoLink1}
              onChange={(e) => setVideoLink1(e.target.value)}
              placeholder="Vídeo 1 (obrigatório): https://www.tiktok.com/@.../video/..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="url"
                value={videoLink2}
                onChange={(e) => setVideoLink2(e.target.value)}
                placeholder="Vídeo 2 (opcional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
              <input
                type="url"
                value={videoLink3}
                onChange={(e) => setVideoLink3(e.target.value)}
                placeholder="Vídeo 3 (opcional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={inTiktokShop}
                onChange={(e) => setInTiktokShop(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600"
              />
              Já tenho conta ativa no TikTok Shop
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={hasAffiliateAccess}
                onChange={(e) => setHasAffiliateAccess(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600"
              />
              Acesso à vitrine de afiliados liberado
            </label>
            <div className="sm:col-span-2 flex items-center gap-2 pt-1">
              <FileCheck2 className="h-4 w-4 text-teal-600 shrink-0" />
              <input
                type="text"
                value={proofFileName}
                onChange={(e) => setProofFileName(e.target.value)}
                placeholder="Nome do comprovante/print da vitrine TikTok Shop"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Ferramentas IA & Nichos */}
          <div>
            <p className="text-xs font-semibold text-slate-700">Ferramentas de IA que utiliza *</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {AI_TOOL_OPTIONS.map((tool) => {
                const active = aiTools.includes(tool);
                return (
                  <button
                    key={tool}
                    type="button"
                    onClick={() => toggleSelection(aiTools, tool, setAiTools)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {tool}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700">Nichos de conteúdo *</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {NICHE_OPTIONS.map((niche) => {
                const active = niches.includes(niche);
                return (
                  <button
                    key={niche}
                    type="button"
                    onClick={() => toggleSelection(niches, niche, setNiches)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {niche}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Portfólio / Drive (opcional)
              </label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Código de indicação (opcional)
              </label>
              <input
                type="text"
                value={referredByCode}
                onChange={(e) => setReferredByCode(e.target.value)}
                placeholder="Ex.: JACK2026"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-teal-600 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Após triagem + missões + 30 vídeos válidos, ambos recebem +30 CC.
              </p>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-700">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={whatsappOptIn}
                onChange={(e) => setWhatsappOptIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600"
              />
              Autorizo receber avisos de campanhas e amostras pelo WhatsApp.
            </label>
            <label className="flex items-start gap-2 font-medium text-slate-900">
              <input
                type="checkbox"
                checked={acceptedLgpd}
                onChange={(e) => setAcceptedLgpd(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600"
              />
              Declaro veracidade das informações e aceito a Política de Privacidade (LGPD) e o
              Regulamento de Qualidade Mansory. *
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Continuar depois
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <ShieldCheck className="h-4 w-4" />
              Concluir cadastro e enviar para triagem
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CompleteBrandOnboardingModalProps {
  open: boolean;
  store: StoreProfile;
  onClose: () => void;
}

export function CompleteBrandOnboardingModal({
  open,
  store,
  onClose,
}: CompleteBrandOnboardingModalProps) {
  const { completeBrandOnboarding } = useCreatorRewardsStore();

  const [cnpj, setCnpj] = useState(store.cnpj || '');
  const [category, setCategory] = useState(
    store.category && store.category !== 'Em definição' ? store.category : 'Beleza & Skincare'
  );
  const [tiktokShopUrl, setTiktokShopUrl] = useState(store.tiktokShopUrl || '');
  const [description, setDescription] = useState(store.description || '');
  const [avgCommissionPct, setAvgCommissionPct] = useState(String(store.avgCommissionPct || 15));
  const [sampleStockTotal, setSampleStockTotal] = useState(String(store.sampleStockTotal || 30));
  const [acceptsAiVideos, setAcceptsAiVideos] = useState(store.acceptsAiVideos);
  const [acceptsLives, setAcceptsLives] = useState(store.acceptsLives);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cnpj.trim() || cnpj.replace(/\D/g, '').length < 11) {
      setError('Informe um CNPJ ou CPF empresarial válido.');
      return;
    }
    if (!category.trim()) {
      setError('Selecione a categoria principal da marca.');
      return;
    }
    if (!acceptedTerms) {
      setError('Aceite os termos operacionais da Mansory para concluir o cadastro da marca.');
      return;
    }

    const res = completeBrandOnboarding(store.id, {
      cnpj,
      category,
      tiktokShopUrl,
      description,
      avgCommissionPct: Number(avgCommissionPct || 15),
      acceptsAiVideos,
      acceptsLives,
      sampleStockTotal: Number(sampleStockTotal || 0),
    });

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setError('');
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-brand-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-xs font-semibold text-teal-700">Etapa 2 de 2 · Pendência cadastral</p>
            <h2 id="complete-brand-title" className="text-lg font-bold text-slate-900">
              Concluir cadastro operacional da marca
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Etapa 1 summary */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-slate-700">
            <div className="flex items-center gap-2 font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Etapa 1 já concluída (Acesso liberado ao Portal do Lojista)
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <p>
                <span className="text-slate-500">Marca / Loja:</span> <strong>{store.name}</strong>
              </p>
              {store.contactName && (
                <p>
                  <span className="text-slate-500">Responsável:</span>{' '}
                  <strong>{store.contactName}</strong>
                </p>
              )}
              {store.contactEmail && (
                <p>
                  <span className="text-slate-500">E-mail:</span>{' '}
                  <strong>{store.contactEmail}</strong>
                </p>
              )}
              {store.contactWhatsapp && (
                <p>
                  <span className="text-slate-500">WhatsApp:</span>{' '}
                  <strong>{store.contactWhatsapp}</strong>
                </p>
              )}
              {store.operationFocus && (
                <p className="sm:col-span-2">
                  <span className="text-slate-500">Foco da operação:</span>{' '}
                  <strong>{store.operationFocus}</strong>
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">CNPJ *</label>
              <input
                type="text"
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Categoria principal *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                {BRAND_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Link da loja no TikTok Shop (opcional)
            </label>
            <input
              type="url"
              value={tiktokShopUrl}
              onChange={(e) => setTiktokShopUrl(e.target.value)}
              placeholder="https://shop.tiktok.com/..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Comissão média de afiliados (%)
              </label>
              <input
                type="number"
                min={5}
                max={40}
                value={avgCommissionPct}
                onChange={(e) => setAvgCommissionPct(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Estoque inicial de amostras (unid.)
              </label>
              <input
                type="number"
                min={0}
                value={sampleStockTotal}
                onChange={(e) => setSampleStockTotal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Apresentação da marca para os criadores
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva os diferenciais dos produtos e o perfil de criadores buscado."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={acceptsAiVideos}
                onChange={(e) => setAcceptsAiVideos(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600"
              />
              Aceitar campanhas de vídeos de criadores / IA
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={acceptsLives}
                onChange={(e) => setAcceptsLives(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600"
              />
              Aceitar operações de vendas ao vivo
            </label>
          </div>

          <label className="flex items-start gap-2 border-t border-slate-200 pt-4 text-xs font-medium text-slate-900">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600"
            />
            Confirmo os dados cadastrais da loja e aceito os Termos Operacionais e a Política de
            Privacidade (LGPD) da Mansory. *
          </label>

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Continuar depois
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Store className="h-4 w-4" />
              Concluir cadastro da marca
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
