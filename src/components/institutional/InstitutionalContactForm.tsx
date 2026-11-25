import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Loader2,
  LogIn,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { InstitutionalLeadRecord } from './mansoryData.ts';
import { useFirebaseAuth } from '../../state/FirebaseAuthContext.tsx';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { CommunityGroupsGrid } from '../creator/CreatorTriageGateView.tsx';
import { safeHttpHref } from '../../lib/format.ts';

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
  'Beleza e Cuidados com a Pele',
  'Tecnologia e Áudio',
  'Casa e Cozinha',
  'Saúde e Fitness',
  'Moda e Acessórios',
  'Pets e Utilidades',
];

interface InstitutionalContactFormProps {
  initialType?: 'marca' | 'creator';
  onSubmitLead: (lead: InstitutionalLeadRecord) => void;
  onEnterPlatform?: (mode: 'creator' | 'seller') => void;
}

interface FormErrors {
  name?: string;
  email?: string;
  whatsapp?: string;
  organizationOrHandle?: string;
  message?: string;
  cpf?: string;
  tiktokUrl?: string;
  videoLink1?: string;
  aiTools?: string;
  niches?: string;
  acceptedLgpd?: string;
  general?: string;
}

interface ExistingAccountNotice {
  type: 'marca' | 'creator';
  headline: string;
  detail: string;
}

export function InstitutionalContactForm({
  initialType = 'marca',
  onSubmitLead,
  onEnterPlatform,
}: InstitutionalContactFormProps) {
  const { user, demoMode, signInWithGoogle, logout } = useFirebaseAuth();
  const {
    submitOfficialCreatorRegistration,
    submitOfficialBrandRegistration,
    communityConfig,
  } = useCreatorRewardsStore();

  const [leadType, setLeadType] = useState<'marca' | 'creator'>(initialType);

  // Etapa 1 — Campos oficiais unificados
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [organizationOrHandle, setOrganizationOrHandle] = useState('');
  const [focus, setFocus] = useState(
    initialType === 'marca'
      ? 'Estruturação e gestão de TikTok Shop'
      : 'Produção de vídeos autênticos e TikTok Shop',
  );
  const [message, setMessage] = useState('');

  // Etapa 2 — Expansão inline exclusiva para Sou Criador (preserva 100% da Etapa 1)
  const [showStep2, setShowStep2] = useState(false);
  const [cpf, setCpf] = useState('');
  const [uf, setUf] = useState('SP');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [followers, setFollowers] = useState('');
  const [videoLink1, setVideoLink1] = useState('');
  const [videoLink2, setVideoLink2] = useState('');
  const [videoLink3, setVideoLink3] = useState('');
  const [inTiktokShop, setInTiktokShop] = useState(true);
  const [hasAffiliateAccess, setHasAffiliateAccess] = useState(false);
  const [proofFileName, setProofFileName] = useState('');
  const [aiTools, setAiTools] = useState<string[]>(['Kling / Seedance', 'CapCut IA']);
  const [niches, setNiches] = useState<string[]>(['Beleza e Cuidados com a Pele']);
  const [pixType, setPixType] = useState<'CPF' | 'E-mail' | 'Telefone' | 'Aleatória'>('CPF');
  const [pixKey, setPixKey] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [referredByCode, setReferredByCode] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [acceptedLgpd, setAcceptedLgpd] = useState(false);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [existingNotice, setExistingNotice] = useState<ExistingAccountNotice | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<InstitutionalLeadRecord | null>(null);

  useEffect(() => {
    setLeadType(initialType);
    setShowStep2(false);
    setExistingNotice(null);
    setErrors({});
    setFocus(
      initialType === 'marca'
        ? 'Estruturação e gestão de TikTok Shop'
        : 'Produção de vídeos autênticos e TikTok Shop',
    );
  }, [initialType]);

  // Pre-fill Name & Email smoothly when Google account is already authenticated
  useEffect(() => {
    if (!user) return;
    if (!name.trim() && user.displayName) {
      setName(user.displayName);
    }
    if (!email.trim() && user.email) {
      setEmail(user.email);
    }
  }, [user]);

  const handleTypeSwitch = (next: 'marca' | 'creator') => {
    setLeadType(next);
    setErrors({});
    setExistingNotice(null);
    setSubmittedRecord(null);
    if (next === 'marca') {
      setShowStep2(false);
    }
    setFocus(
      next === 'marca'
        ? 'Estruturação e gestão de TikTok Shop'
        : 'Produção de vídeos autênticos e TikTok Shop',
    );
  };

  const toggleSelection = (list: string[], value: string, setter: (v: string[]) => void) => {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  const validateStep1 = (): FormErrors => {
    const nextErrors: FormErrors = {};
    if (name.trim().length < 2) {
      nextErrors.name = 'Informe seu nome completo.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      nextErrors.email = 'Informe um e-mail válido.';
    }
    const digits = whatsapp.replace(/\D/g, '');
    if (digits.length < 10) {
      nextErrors.whatsapp = 'Informe um WhatsApp com DDD válido.';
    }
    if (organizationOrHandle.trim().length < 2) {
      nextErrors.organizationOrHandle =
        leadType === 'marca'
          ? 'Informe o nome da marca ou loja.'
          : 'Informe seu @ no TikTok.';
    }
    if (message.trim().length < 10) {
      nextErrors.message = 'Descreva brevemente seu momento e objetivo (mínimo 10 caracteres).';
    }
    return nextErrors;
  };

  const validateStep2 = (baseErrors: FormErrors): FormErrors => {
    const nextErrors: FormErrors = { ...baseErrors };
    if (cpf.replace(/\D/g, '').length < 11) {
      nextErrors.cpf = 'Informe um CPF válido (11 dígitos) para validação cadastral.';
    }
    if (!tiktokUrl.trim() || !/^https?:\/\//i.test(tiktokUrl.trim())) {
      nextErrors.tiktokUrl = 'Informe o link completo do seu perfil no TikTok (https://...).';
    }
    if (!videoLink1.trim() || !/^https?:\/\//i.test(videoLink1.trim())) {
      nextErrors.videoLink1 = 'Informe ao menos 1 link de vídeo publicado para avaliação inicial.';
    }
    if (aiTools.length === 0) {
      nextErrors.aiTools = 'Selecione ao menos uma ferramenta de IA.';
    }
    if (niches.length === 0) {
      nextErrors.niches = 'Selecione ao menos um nicho de conteúdo.';
    }
    if (!acceptedLgpd) {
      nextErrors.acceptedLgpd =
        'Aceite a Política de Privacidade (LGPD) e o Regulamento de Qualidade para concluir.';
    }
    return nextErrors;
  };

  const handleExpandStep2 = () => {
    setExistingNotice(null);
    const cleanHandle = organizationOrHandle.trim();
    if (!tiktokUrl.trim() && cleanHandle.length >= 2) {
      const formatted = cleanHandle.startsWith('@') ? cleanHandle : `@${cleanHandle}`;
      setTiktokUrl(`https://www.tiktok.com/${formatted}`);
    }
    setErrors({});
    setShowStep2(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExistingNotice(null);

    const step1Errors = validateStep1();

    // Para Criadores, a Etapa 1 inicia o processo e exige conclusão da Etapa 2 para entrar na dashboard
    if (leadType === 'creator' && !showStep2) {
      if (Object.keys(step1Errors).length > 0) {
        setErrors(step1Errors);
        return;
      }
      handleExpandStep2();
      return;
    }

    const validation =
      leadType === 'creator' && showStep2 ? validateStep2(step1Errors) : step1Errors;

    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      // Real Firebase Google Auth gate (unless Admin explicitly enabled isolated Demo Mode)
      let activeUser = user;
      if (!demoMode && !activeUser) {
        activeUser = await signInWithGoogle();
        if (!activeUser) {
          setErrors({
            general:
              'Conexão com Google não concluída. Conecte sua conta Google para criar e salvar seu cadastro oficial.',
          });
          return;
        }
      }

      if (!demoMode && activeUser && !activeUser.emailVerified) {
        setErrors({
          general:
            'Sua conta Google precisa estar com e-mail verificado para concluir o cadastro.',
        });
        return;
      }

      const record: InstitutionalLeadRecord = {
        id: `lead-${Date.now()}`,
        type: leadType,
        name: name.trim(),
        email: email.trim(),
        whatsapp: whatsapp.trim(),
        organizationOrHandle: organizationOrHandle.trim(),
        focus,
        message: message.trim(),
        createdAt: new Date().toISOString(),
      };

      if (leadType === 'creator') {
        const cleanHandle = organizationOrHandle.trim().startsWith('@')
          ? organizationOrHandle.trim()
          : `@${organizationOrHandle.trim()}`;

        const result = await submitOfficialCreatorRegistration({
          step1: {
            name: record.name,
            tiktokHandle: cleanHandle,
            email: record.email,
            whatsapp: record.whatsapp,
            focus: record.focus,
            objectives: record.message,
          },
          step2: showStep2
            ? {
                cpf: cpf.trim(),
                uf,
                tiktokHandle: cleanHandle,
                tiktokUrl: tiktokUrl.trim(),
                followers: Number(followers || 0),
                sampleVideoLinks: [videoLink1, videoLink2, videoLink3],
                inTiktokShop,
                hasAffiliateAccess,
                proofFileName: proofFileName.trim() || 'comprovante_enviado.png',
                aiTools,
                niches,
                portfolioUrl: portfolioUrl.trim(),
                referredByCode: referredByCode.trim() || undefined,
                whatsappOptIn,
                pixType,
                pixKey: pixKey.trim(),
              }
            : undefined,
          authenticatedUser: activeUser
            ? {
                uid: activeUser.uid,
                email: activeUser.email,
                emailVerified: activeUser.emailVerified,
                displayName: activeUser.displayName,
              }
            : null,
        });

        if (result.status === 'already_exists') {
          setExistingNotice({
            type: 'creator',
            headline: 'Conta de Criador já cadastrada na Mansory',
            detail: result.existingSummary
              ? `Encontramos o cadastro existente de ${result.existingSummary.name} (${result.existingSummary.tiktokHandle}). Para evitar duplicidade, acesse diretamente o seu Portal do Criador ou troque de conta Google.`
              : 'Já encontramos um cadastro de Criador vinculado a esta conta. Acesse diretamente o seu Portal do Criador.',
          });
          return;
        }

        if (result.status === 'error') {
          setErrors({ general: result.message });
          return;
        }

        onSubmitLead(record);
        setSubmittedRecord(record);
        return;
      }

      // Fluxo Sou uma Marca (isolado de Criadores)
      const brandResult = await submitOfficialBrandRegistration({
        step1: {
          contactName: record.name,
          brandName: record.organizationOrHandle,
          email: record.email,
          whatsapp: record.whatsapp,
          focus: record.focus,
          objectives: record.message,
        },
        authenticatedUser: activeUser
          ? {
              uid: activeUser.uid,
              email: activeUser.email,
              emailVerified: activeUser.emailVerified,
            }
          : null,
      });

      if (brandResult.status === 'already_exists') {
        setExistingNotice({
          type: 'marca',
          headline: 'Loja já cadastrada nesta conta',
          detail: brandResult.existingStoreName
            ? `A conta conectada já possui a loja "${brandResult.existingStoreName}" registrada na Mansory. Acesse diretamente o Portal do Lojista para gerenciar sua operação ou use outra conta Google.`
            : 'Já existe uma loja vinculada a esta conta. Acesse diretamente o Portal do Lojista.',
        });
        return;
      }

      if (brandResult.status === 'error') {
        setErrors({ general: brandResult.message });
        return;
      }

      onSubmitLead(record);
      if (onEnterPlatform) {
        onEnterPlatform('seller');
        return;
      }
      setSubmittedRecord(record);
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRecord) {
    const isCreatorSubmitted = submittedRecord.type === 'creator';
    const supportHref = safeHttpHref(communityConfig.supportWhatsappUrl);
    const supportLabel = communityConfig.supportLabel || 'Falar com o Suporte no WhatsApp';

    return (
      <div className="rounded-[2rem] border border-[#0B1530]/20 bg-white p-6 shadow-xl shadow-[#0B1530]/[0.06] sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 text-[#16A34A] shrink-0" aria-hidden="true" />
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#D97706]">
              {isCreatorSubmitted
                ? 'Cadastro enviado · Aguardando aprovação do Admin'
                : 'Cadastro registrado com sucesso'}
            </p>
            <h3 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#0F1016]">
              {isCreatorSubmitted
                ? 'Recebemos seu cadastro completo para análise.'
                : 'Cadastro registrado com sucesso.'}
            </h3>
            <p className="text-sm leading-relaxed text-[#4A4B57]">
              {isCreatorSubmitted ? (
                <>
                  O perfil{' '}
                  <strong className="font-semibold text-[#0F1016]">
                    {submittedRecord.organizationOrHandle}
                  </strong>{' '}
                  foi enviado para triagem da equipe Mansory. O acesso completo ao painel será
                  liberado após a aprovação do Admin, e você será notificado diretamente pelo
                  WhatsApp informado:{' '}
                  <strong className="font-mono font-semibold text-[#0F1016] tabular-nums">
                    {submittedRecord.whatsapp}
                  </strong>
                  .
                </>
              ) : (
                <>
                  Recebemos as informações de{' '}
                  <strong className="font-semibold text-[#0F1016]">
                    {submittedRecord.organizationOrHandle}
                  </strong>{' '}
                  (Operação para Marcas).
                </>
              )}
            </p>
          </div>
        </div>

        {isCreatorSubmitted && (
          <div className="border-t border-[#E2E8F0] pt-5 space-y-4">
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-[#0F1016]">
                Entre nos grupos da comunidade enquanto aguarda a análise
              </h4>
              <p className="text-xs leading-relaxed text-[#4A4B57]">
                Participe dos grupos oficiais para receber avisos, novidades e entrar em contato
                com a equipe enquanto seu perfil está em aprovação.
              </p>
            </div>

            <CommunityGroupsGrid communityConfig={communityConfig} compact={true} />

            {supportHref && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-4">
                <p className="text-xs text-[#4A4B57]">
                  Dúvidas sobre a aprovação do seu cadastro? Fale com nosso suporte no WhatsApp.
                </p>
                <a
                  href={supportHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#0B1530] px-4 text-xs font-semibold text-white hover:bg-[#132652] transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{supportLabel}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] pt-4">
          {onEnterPlatform && (
            <button
              type="button"
              onClick={() =>
                onEnterPlatform(submittedRecord.type === 'marca' ? 'seller' : 'creator')
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-[#0B1530]/25 hover:from-[#132652] hover:to-[#0B1530] transition-all whitespace-nowrap shrink-0"
            >
              {submittedRecord.type === 'marca'
                ? 'Acessar Portal do Lojista'
                : 'Acompanhar status no painel'}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubmittedRecord(null)}
            className="min-h-[44px] rounded-full border border-[#E2E8F0] bg-white px-5 py-2.5 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors whitespace-nowrap shrink-0"
          >
            Voltar ao formulário
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[2rem] border border-[#0B1530]/15 bg-white p-6 shadow-xl shadow-[#0B1530]/[0.05] sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Segmented Type Selector */}
        <div
          role="tablist"
          aria-label="Perfil de atendimento"
          className="inline-flex rounded-full bg-[#F1F5FA] p-1 border border-[#E2E8F0]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={leadType === 'marca'}
            onClick={() => handleTypeSwitch('marca')}
            className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              leadType === 'marca'
                ? 'bg-[#0F1016] text-white shadow-sm'
                : 'text-[#4A4B57] hover:text-[#0F1016]'
            }`}
          >
            Sou uma Marca
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={leadType === 'creator'}
            onClick={() => handleTypeSwitch('creator')}
            className={`min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              leadType === 'creator'
                ? 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] text-white shadow-sm shadow-[#0B1530]/25'
                : 'text-[#4A4B57] hover:text-[#0F1016]'
            }`}
          >
            Sou Criador
          </button>
        </div>

        <span className="font-mono text-xs font-semibold text-[#0B1530] tabular-nums">
          {leadType === 'marca'
            ? 'Etapa 1 de 2 · Acesso imediato'
            : showStep2
            ? 'Etapa 2 de 2 · Conclusão obrigatória'
            : 'Etapa 1 de 2 · Início do cadastro'}
        </span>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-[#4A4B57]">
        {leadType === 'marca' ? (
          <>
            Preencha esta primeira etapa para entrar imediatamente no{' '}
            <strong className="font-semibold text-[#0F1016]">Portal do Lojista</strong>. O restante
            do cadastro ficará disponível no seu painel para concluir quando quiser.
          </>
        ) : showStep2 ? (
          <>
            Seus dados da Etapa 1 foram preservados acima. Conclua os campos complementares abaixo
            para liberar sua entrada no{' '}
            <strong className="font-semibold text-[#0F1016]">Portal do Criador</strong> e enviar seu
            perfil completo para triagem.
          </>
        ) : (
          <>
            Preencha seus dados iniciais e avance para a Etapa 2. Para entrar no painel do{' '}
            <strong className="font-semibold text-[#0F1016]">Portal do Criador</strong> e iniciar a
            triagem, é obrigatório concluir o cadastro completo.
          </>
        )}
      </p>

      {/* Existing account duplicate warning with direct login/portal route */}
      {existingNotice && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-amber-950">{existingNotice.headline}</p>
              <p className="text-xs leading-relaxed text-amber-900">{existingNotice.detail}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pl-6">
            {onEnterPlatform && (
              <button
                type="button"
                onClick={() =>
                  onEnterPlatform(existingNotice.type === 'marca' ? 'seller' : 'creator')
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#0F1016] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132652] transition-colors whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                {existingNotice.type === 'marca'
                  ? 'Entrar no meu Portal do Lojista'
                  : 'Entrar no meu Portal do Criador'}
              </button>
            )}
            {user && (
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  setExistingNotice(null);
                }}
                className="min-h-[38px] rounded-full border border-amber-400 bg-white px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 transition-colors whitespace-nowrap"
              >
                Usar outra conta Google
              </button>
            )}
          </div>
        </div>
      )}

      {errors.general && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
        >
          {errors.general}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lead-name" className="block text-xs font-semibold text-[#0F1016]">
              Nome completo
            </label>
            <input
              id="lead-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Seu nome"
              className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] placeholder:text-[#6E7080]/70 focus:border-[#0B1530] focus:bg-white focus:outline-none transition-colors"
            />
            {errors.name && <p className="mt-1 text-xs font-medium text-rose-600">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="lead-org" className="block text-xs font-semibold text-[#0F1016]">
              {leadType === 'marca' ? 'Nome da marca ou loja' : 'Perfil no TikTok (@)'}
            </label>
            <input
              id="lead-org"
              type="text"
              value={organizationOrHandle}
              onChange={(e) => setOrganizationOrHandle(e.target.value)}
              placeholder={leadType === 'marca' ? 'Ex.: Marca / Loja Oficial' : 'Ex.: @seuperfil'}
              className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] placeholder:text-[#6E7080]/70 focus:border-[#0B1530] focus:bg-white focus:outline-none transition-colors"
            />
            {errors.organizationOrHandle && (
              <p className="mt-1 text-xs font-medium text-rose-600">{errors.organizationOrHandle}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lead-email" className="block text-xs font-semibold text-[#0F1016]">
              E-mail
            </label>
            <input
              id="lead-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@empresa.com.br"
              className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] placeholder:text-[#6E7080]/70 focus:border-[#0B1530] focus:bg-white focus:outline-none transition-colors"
            />
            {errors.email && <p className="mt-1 text-xs font-medium text-rose-600">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="lead-whatsapp" className="block text-xs font-semibold text-[#0F1016]">
              WhatsApp com DDD
            </label>
            <input
              id="lead-whatsapp"
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="(11) 99999-9999"
              className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] placeholder:text-[#6E7080]/70 focus:border-[#0B1530] focus:bg-white focus:outline-none transition-colors"
            />
            {errors.whatsapp && (
              <p className="mt-1 text-xs font-medium text-rose-600">{errors.whatsapp}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="lead-focus" className="block text-xs font-semibold text-[#0F1016]">
            {leadType === 'marca' ? 'Foco da operação' : 'Frente de atuação'}
          </label>
          <select
            id="lead-focus"
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none transition-colors"
          >
            {leadType === 'marca' ? (
              <>
                <option value="Estruturação e gestão de TikTok Shop">
                  Estruturação e gestão de TikTok Shop
                </option>
                <option value="Recrutamento de criadores e campanhas de vídeo">
                  Recrutamento de criadores e campanhas de vídeo
                </option>
                <option value="Estratégia de vendas ao vivo">Estratégia de vendas ao vivo</option>
                <option value="Anúncios e aceleração de vendas no TikTok Shop">
                  Anúncios e aceleração de vendas no TikTok Shop
                </option>
                <option value="Operação completa Mansory">Operação completa Mansory</option>
              </>
            ) : (
              <>
                <option value="Produção de vídeos autênticos e TikTok Shop">
                  Produção de vídeos autênticos e TikTok Shop
                </option>
                <option value="Transmissões ao vivo de vendas">
                  Transmissões ao vivo de vendas
                </option>
                <option value="Campanhas com amostras e afiliação">
                  Campanhas com amostras e afiliação
                </option>
                <option value="Programa de indicações e comunidade">
                  Programa de indicações e comunidade
                </option>
              </>
            )}
          </select>
        </div>

        <div>
          <label htmlFor="lead-message" className="block text-xs font-semibold text-[#0F1016]">
            Contexto e objetivos
          </label>
          <textarea
            id="lead-message"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              leadType === 'marca'
                ? 'Conte sobre seu catálogo, momento no TikTok Shop e metas comerciais.'
                : 'Conte sobre seu nicho de conteúdo, rotina de postagens ou experiência em transmissões ao vivo.'
            }
            className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] placeholder:text-[#6E7080]/70 focus:border-[#0B1530] focus:bg-white focus:outline-none transition-colors"
          />
          {errors.message && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.message}</p>
          )}
        </div>

        {/* ETAPA 2 INLINE EXPANDIDA (SOMENTE QUANDO CRIADOR ESCOLHE CADASTRO COMPLETO AGORA) */}
        {leadType === 'creator' && showStep2 && (
          <div className="space-y-4 border-t border-[#E2E8F0] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-semibold text-[#0B1530] tabular-nums">
                  Etapa 2 de 2 · Dados complementares para triagem
                </p>
                <p className="mt-0.5 text-xs text-[#4A4B57]">
                  Preencha seus dados complementares para enviar o cadastro à triagem da equipe.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowStep2(false);
                  setErrors({});
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#FAFAFA] px-3 py-1 text-xs font-semibold text-[#4A4B57] hover:text-[#0F1016] whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Voltar para a Etapa 1
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="step2-cpf" className="block text-xs font-semibold text-[#0F1016]">
                  CPF *
                </label>
                <input
                  id="step2-cpf"
                  type="text"
                  value={cpf}
                  onChange={(e) => setCpf(e.target.value)}
                  placeholder="000.000.000-00"
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm font-mono text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                />
                {errors.cpf && <p className="mt-1 text-xs font-medium text-rose-600">{errors.cpf}</p>}
              </div>

              <div>
                <label htmlFor="step2-uf" className="block text-xs font-semibold text-[#0F1016]">
                  Estado (UF) *
                </label>
                <select
                  id="step2-uf"
                  value={uf}
                  onChange={(e) => setUf(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                >
                  {BRAZIL_UFS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="step2-tiktok-url" className="block text-xs font-semibold text-[#0F1016]">
                  Link do perfil no TikTok *
                </label>
                <input
                  id="step2-tiktok-url"
                  type="url"
                  value={tiktokUrl}
                  onChange={(e) => setTiktokUrl(e.target.value)}
                  placeholder="https://www.tiktok.com/@seuperfil"
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                />
                {errors.tiktokUrl && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errors.tiktokUrl}</p>
                )}
              </div>

              <div>
                <label htmlFor="step2-followers" className="block text-xs font-semibold text-[#0F1016]">
                  Seguidores
                </label>
                <input
                  id="step2-followers"
                  type="number"
                  min={0}
                  value={followers}
                  onChange={(e) => setFollowers(e.target.value)}
                  placeholder="Ex.: 10000"
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <label htmlFor="step2-video-1" className="block text-xs font-semibold text-[#0F1016]">
                Links de vídeos publicados (mínimo 1 para avaliação) *
              </label>
              <input
                id="step2-video-1"
                type="url"
                value={videoLink1}
                onChange={(e) => setVideoLink1(e.target.value)}
                placeholder="Vídeo 1 (obrigatório): https://www.tiktok.com/@.../video/..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
              />
              {errors.videoLink1 && (
                <p className="text-xs font-medium text-rose-600">{errors.videoLink1}</p>
              )}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="url"
                  value={videoLink2}
                  onChange={(e) => setVideoLink2(e.target.value)}
                  placeholder="Vídeo 2 (opcional)"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                />
                <input
                  type="url"
                  value={videoLink3}
                  onChange={(e) => setVideoLink3(e.target.value)}
                  placeholder="Vídeo 3 (opcional)"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F1F5FA]/70 p-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs font-medium text-[#0F1016]">
                <input
                  type="checkbox"
                  checked={inTiktokShop}
                  onChange={(e) => setInTiktokShop(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0B1530]"
                />
                Já tenho conta ativa no TikTok Shop
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-[#0F1016]">
                <input
                  type="checkbox"
                  checked={hasAffiliateAccess}
                  onChange={(e) => setHasAffiliateAccess(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0B1530]"
                />
                Acesso à vitrine de afiliados liberado
              </label>
              <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                <FileCheck2 className="h-4 w-4 text-[#0B1530] shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  value={proofFileName}
                  onChange={(e) => setProofFileName(e.target.value)}
                  placeholder="Nome ou referência do comprovante da vitrine TikTok Shop (opcional)"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F1016] focus:border-[#0B1530] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#0F1016]">Ferramentas de IA que utiliza *</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {AI_TOOL_OPTIONS.map((tool) => {
                  const active = aiTools.includes(tool);
                  return (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => toggleSelection(aiTools, tool, setAiTools)}
                      className={`min-h-[36px] rounded-full border px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                        active
                          ? 'border-[#0F1016] bg-[#0F1016] text-white'
                          : 'border-[#E2E8F0] bg-[#FAFAFA] text-[#4A4B57] hover:border-[#0B1530]/40 hover:text-[#0F1016]'
                      }`}
                    >
                      {tool}
                    </button>
                  );
                })}
              </div>
              {errors.aiTools && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.aiTools}</p>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-[#0F1016]">Nichos de conteúdo *</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {NICHE_OPTIONS.map((niche) => {
                  const active = niches.includes(niche);
                  return (
                    <button
                      key={niche}
                      type="button"
                      onClick={() => toggleSelection(niches, niche, setNiches)}
                      className={`min-h-[36px] rounded-full border px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                        active
                          ? 'border-[#0B1530] bg-[#0B1530] text-white'
                          : 'border-[#E2E8F0] bg-[#FAFAFA] text-[#4A4B57] hover:border-[#0B1530]/40 hover:text-[#0F1016]'
                      }`}
                    >
                      {niche}
                    </button>
                  );
                })}
              </div>
              {errors.niches && (
                <p className="mt-1 text-xs font-medium text-rose-600">{errors.niches}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="step2-pix-type" className="block text-xs font-semibold text-[#0F1016]">
                  Tipo de chave Pix (opcional)
                </label>
                <select
                  id="step2-pix-type"
                  value={pixType}
                  onChange={(e) =>
                    setPixType(e.target.value as 'CPF' | 'E-mail' | 'Telefone' | 'Aleatória')
                  }
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                >
                  <option value="CPF">CPF</option>
                  <option value="E-mail">E-mail</option>
                  <option value="Telefone">Telefone</option>
                  <option value="Aleatória">Aleatória</option>
                </select>
              </div>
              <div>
                <label htmlFor="step2-pix-key" className="block text-xs font-semibold text-[#0F1016]">
                  Chave Pix para recebimentos (privada · só você e o Admin veem)
                </label>
                <input
                  id="step2-pix-key"
                  type="text"
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="Opcional agora"
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="step2-portfolio" className="block text-xs font-semibold text-[#0F1016]">
                  Portfólio / Drive (opcional)
                </label>
                <input
                  id="step2-portfolio"
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="step2-ref" className="block text-xs font-semibold text-[#0F1016]">
                  Código de indicação (opcional)
                </label>
                <input
                  id="step2-ref"
                  type="text"
                  value={referredByCode}
                  onChange={(e) => setReferredByCode(e.target.value)}
                  placeholder="Ex.: JACK2026"
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2.5 text-sm font-mono uppercase text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#E2E8F0] pt-4 text-xs text-[#4A4B57]">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0B1530]"
                />
                <span>Autorizo receber avisos de campanhas e amostras pelo WhatsApp.</span>
              </label>
              <label className="flex items-start gap-2 font-medium text-[#0F1016]">
                <input
                  type="checkbox"
                  checked={acceptedLgpd}
                  onChange={(e) => setAcceptedLgpd(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0B1530]"
                />
                <span>
                  Declaro veracidade das informações e aceito a Política de Privacidade (LGPD) e o
                  Regulamento de Qualidade Mansory. *
                </span>
              </label>
              {errors.acceptedLgpd && (
                <p className="text-xs font-medium text-rose-600">{errors.acceptedLgpd}</p>
              )}
            </div>
          </div>
        )}

        {/* Quiet authentication context line (zero pills) */}
        <p className="text-[11px] text-[#6E7080]">
          {demoMode ? (
            'Modo Teste Admin ativo · O cadastro será registrado em ambiente de simulação.'
          ) : user ? (
            <>
              Conta Google conectada:{' '}
              <strong className="font-semibold text-[#0F1016]">{user.email}</strong>
            </>
          ) : (
            'Ao enviar, conectaremos sua conta Google existente para criar seu acesso oficial sem duplicidade.'
          )}
        </p>

        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-7 py-3 text-sm font-bold text-white shadow-lg shadow-[#0B1530]/25 hover:from-[#132652] hover:to-[#0B1530] transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Conectando e salvando...
              </>
            ) : leadType === 'marca' ? (
              <>
                Entrar na plataforma como Marca
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            ) : showStep2 ? (
              <>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Enviar cadastro completo para análise
              </>
            ) : (
              <>
                Continuar para a Etapa 2
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
