import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { MansoryWordmark } from './institutional/MansoryMark.tsx';
import { rememberPostLogin, useAuth } from '../state/AuthContext.tsx';
import { isValidEmail, validatePassword } from '../lib/supabaseAuthErrors.ts';
import { useCreatorRewardsStore } from '../state/useCreatorRewardsStore.tsx';
import { CommunityGroupsGrid } from './creator/CreatorTriageGateView.tsx';
import {
  getExistingCreatorSummary,
  getExistingOwnedStoreSummary,
} from '../lib/platformService.ts';

const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

function GoogleColorIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45c-.28 1.48-1.12 2.74-2.38 3.59v2.98h3.85c2.25-2.07 3.57-5.13 3.57-8.81z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.85-2.98c-1.07.72-2.44 1.15-4.09 1.15-3.14 0-5.8-2.12-6.75-4.97H1.28v3.08C3.26 21.31 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.29A7.18 7.18 0 0 1 4.87 12c0-.8.14-1.57.38-2.29V6.63H1.28A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.28 5.37l3.97-3.08z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.28 6.63l3.97 3.08C6.2 6.87 8.86 4.75 12 4.75z"
      />
    </svg>
  );
}

export interface RegistrationPageProps {
  initialType?: 'creator' | 'marca';
  initialStep?: 1 | 2;
  onBackToSite: () => void;
  onCompleteToPlatform: (mode: 'creator' | 'seller') => void;
  /** True when the page reopens after a Google login / e-mail confirmation. */
  resumeAfterLogin?: boolean;
}

interface RegistrationErrors {
  email?: string;
  password?: string;
  name?: string;
  tiktokHandle?: string;
  tiktokUrl?: string;
  whatsapp?: string;
  nicheText?: string;
  videoLink1?: string;
  brandName?: string;
  brandContactName?: string;
  brandHandle?: string;
  brandNiche?: string;
  acceptedTerms?: string;
  general?: string;
}

function normalizeNichesFromFreeText(raw: string): string[] {
  const parts = raw
    .split(/[,;/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (parts.length > 0) return parts.slice(0, 10);
  const trimmed = raw.trim();
  return trimmed ? [trimmed] : [];
}

function normalizeWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function RegistrationPage({
  initialType = 'creator',
  initialStep = 1,
  onBackToSite,
  onCompleteToPlatform,
  resumeAfterLogin = false,
}: RegistrationPageProps) {
  const { user, demoMode, signInWithGoogle, signInWithPassword, createPasswordAccount, sendPasswordReset, logout, production } =
    useAuth();
  const {
    activeCreator,
    hasRealCreatorProfile,
    submitOfficialCreatorRegistration,
    completeCreatorOnboarding,
    submitOfficialBrandRegistration,
    communityConfig,
  } = useCreatorRewardsStore();

  const [profileType, setProfileType] = useState<'creator' | 'marca'>(initialType);
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);

  // Step 1 — Email entry
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [authBusyLocal, setAuthBusyLocal] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);

  // Step 2 — Creator profile fields (NO CPF, NO AI tools, NO Pix key; free-text niche)
  const [creatorName, setCreatorName] = useState(
    (hasRealCreatorProfile ? activeCreator.name : user?.displayName) || ''
  );
  const [tiktokHandle, setTiktokHandle] = useState(
    hasRealCreatorProfile && activeCreator.tiktokHandle && activeCreator.tiktokHandle !== '@criador'
      ? activeCreator.tiktokHandle
      : ''
  );
  const [tiktokUrl, setTiktokUrl] = useState(
    hasRealCreatorProfile && activeCreator.tiktokUrl ? activeCreator.tiktokUrl : ''
  );
  const [creatorWhatsapp, setCreatorWhatsapp] = useState(
    hasRealCreatorProfile && activeCreator.whatsapp ? activeCreator.whatsapp : ''
  );
  const [uf, setUf] = useState(hasRealCreatorProfile && activeCreator.uf ? activeCreator.uf : 'SP');
  const [nicheText, setNicheText] = useState(
    hasRealCreatorProfile && activeCreator.niches?.length
      ? activeCreator.niches.join(', ')
      : ''
  );
  const [followers, setFollowers] = useState('');
  const [videoLink1, setVideoLink1] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [inTiktokShop, setInTiktokShop] = useState(true);
  const [hasAffiliateAccess, setHasAffiliateAccess] = useState(false);

  // Step 2 — Brand / Store profile fields
  const [brandName, setBrandName] = useState('');
  const [brandContactName, setBrandContactName] = useState(user?.displayName || '');
  const [brandWebsite, setBrandWebsite] = useState('');
  const [brandHandle, setBrandHandle] = useState('');
  const [brandWhatsapp, setBrandWhatsapp] = useState('');
  const [brandNiche, setBrandNiche] = useState('');
  const [brandObjectives, setBrandObjectives] = useState('');

  // Step 3 — Finish & consent
  const [referredByCode, setReferredByCode] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Feedback / completion state
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [existingAccountNotice, setExistingAccountNotice] = useState<{
    mode: 'creator' | 'seller';
    title: string;
    detail: string;
  } | null>(null);
  const [completedInfo, setCompletedInfo] = useState<{
    mode: 'creator' | 'seller';
    displayName: string;
    detail: string;
  } | null>(null);

  useEffect(() => {
    setProfileType(initialType);
  }, [initialType]);

  useEffect(() => {
    if (initialStep === 2 && user) {
      setStep(2);
    }
  }, [initialStep, user]);

  // Signed in on step 1 (Google return, confirmed e-mail or password login): continue.
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    if (resumed || step !== 1 || !user || !user.emailVerified) return;
    setResumed(true);
    void handleContinueWithGoogle(true);
  }, [user?.uid, user?.emailVerified, step]);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
    if (user?.displayName) {
      if (!creatorName) setCreatorName(user.displayName);
      if (!brandContactName) setBrandContactName(user.displayName);
    }
  }, [user?.email, user?.displayName]);

  const handleChangeHandle = (raw: string) => {
    setTiktokHandle(raw);
    const cleaned = raw.trim().replace(/^@+/, '');
    if (cleaned && (!tiktokUrl || tiktokUrl.startsWith('https://www.tiktok.com/@'))) {
      setTiktokUrl(`https://www.tiktok.com/@${cleaned}`);
    }
  };

  const handleExit = async () => {
    if (user) {
      await logout();
    }
    onBackToSite();
  };

  // Step 1 — Create the account (or sign in) with e-mail + password
  const handleStartWithEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const nextErrors: RegistrationErrors = {};
    if (!isValidEmail(cleanEmail)) nextErrors.email = 'Informe um e-mail válido.';
    const pwError = authMode === 'signup' ? validatePassword(password) : password ? null : 'Digite sua senha.';
    if (pwError) nextErrors.password = pwError;
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setAuthNotice('');
    setExistingAccountNotice(null);
    setAuthBusyLocal(true);
    try {
      // Comes back here after the confirmation link (or keeps going if a session already exists).
      rememberPostLogin({ surface: 'registration', type: profileType });
      const r =
        authMode === 'signup'
          ? await createPasswordAccount(cleanEmail, password, profileType === 'creator' ? creatorName : brandContactName)
          : await signInWithPassword(cleanEmail, password);
      if (!r.ok) {
        setErrors({ general: r.message });
        return;
      }
      setPassword('');
      if (authMode === 'signup') setAuthNotice(r.message);
      // With a session, the effect below continues to the next step.
    } finally {
      setAuthBusyLocal(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!isValidEmail(email)) {
      setErrors({ email: 'Digite seu e-mail acima para receber o link.' });
      return;
    }
    const r = await sendPasswordReset(email);
    setErrors({});
    setAuthNotice(r.message);
  };

  // Step 1 — Continue with Google (or "Já tem uma conta? Entrar")
  const handleContinueWithGoogle = async (isExistingLoginAttempt = false) => {
    setErrors({});
    setExistingAccountNotice(null);
    setGoogleBusy(true);
    try {
      let authedUser = user;
      if (!authedUser) {
        rememberPostLogin({ surface: 'registration', type: profileType });
        const signedInUser = await signInWithGoogle();
        if (!signedInUser) {
          setErrors({
            general: 'Não foi possível conectar sua conta Google. Tente novamente.',
          });
          setGoogleBusy(false);
          return;
        }
        authedUser = signedInUser;
      }

      if (authedUser.email) setEmail(authedUser.email);
      if (authedUser.displayName) {
        if (!creatorName) setCreatorName(authedUser.displayName);
        if (!brandContactName) setBrandContactName(authedUser.displayName);
      }

      if (!demoMode) {
        const emptyCreatorSummary: {
          exists: boolean;
          name?: string;
          tiktokHandle?: string;
          onboardingPending?: boolean;
        } = { exists: false };
        const emptyStoreSummary: { exists: boolean; storeName?: string } = { exists: false };

        const [creatorCheck, storeCheck] = await Promise.all([
          getExistingCreatorSummary(authedUser.uid).catch(() => emptyCreatorSummary),
          getExistingOwnedStoreSummary(authedUser.uid).catch(() => emptyStoreSummary),
        ]);

        if (profileType === 'creator' && creatorCheck.exists) {
          if (creatorCheck.onboardingPending) {
            if (creatorCheck.name) setCreatorName(creatorCheck.name);
            if (creatorCheck.tiktokHandle) setTiktokHandle(creatorCheck.tiktokHandle);
            setStep(2);
            setGoogleBusy(false);
            return;
          }
          onCompleteToPlatform('creator');
          return;
        }

        if (profileType === 'marca' && storeCheck.exists) {
          onCompleteToPlatform('seller');
          return;
        }

        if (isExistingLoginAttempt) {
          if (creatorCheck.exists && !creatorCheck.onboardingPending) {
            onCompleteToPlatform('creator');
            return;
          }
          if (storeCheck.exists) {
            onCompleteToPlatform('seller');
            return;
          }
        }
      } else if (isExistingLoginAttempt) {
        onCompleteToPlatform(profileType === 'marca' ? 'seller' : 'creator');
        return;
      }

      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setGoogleBusy(false);
    }
  };

  // Step 2 -> Step 3 validation
  const handleContinueFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: RegistrationErrors = {};

    if (profileType === 'creator') {
      if (creatorName.trim().length < 2) {
        nextErrors.name = 'Informe seu nome completo.';
      }
      if (tiktokHandle.trim().replace(/^@+/, '').length < 2) {
        nextErrors.tiktokHandle = 'Informe seu @ no TikTok.';
      }
      if (!tiktokUrl.trim() || !/^https?:\/\/.+/i.test(tiktokUrl.trim())) {
        nextErrors.tiktokUrl = 'Informe o link completo do seu perfil no TikTok.';
      }
      if (creatorWhatsapp.replace(/\D/g, '').length < 10) {
        nextErrors.whatsapp = 'Informe seu WhatsApp com DDD.';
      }
      if (nicheText.trim().length < 2) {
        nextErrors.nicheText = 'Escreva em qual nicho você atua.';
      }
      if (!videoLink1.trim() || !/^https?:\/\/.+/i.test(videoLink1.trim())) {
        nextErrors.videoLink1 = 'Cole o link de pelo menos 1 vídeo publicado no TikTok.';
      }
    } else {
      if (brandName.trim().length < 2) {
        nextErrors.brandName = 'Informe o nome da sua marca ou loja.';
      }
      if (brandContactName.trim().length < 2) {
        nextErrors.brandContactName = 'Informe o nome do responsável.';
      }
      if (brandHandle.trim().length < 2) {
        nextErrors.brandHandle = 'Informe o Instagram ou @ no TikTok da marca.';
      }
      if (brandWhatsapp.replace(/\D/g, '').length < 10) {
        nextErrors.whatsapp = 'Informe o WhatsApp comercial com DDD.';
      }
      if (brandNiche.trim().length < 2) {
        nextErrors.brandNiche = 'Informe o nicho ou categoria do negócio.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Step 3 — Final submission
  const handleFinishRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedTerms) {
      setErrors({
        acceptedTerms: 'Aceite os Termos de Uso e a Política de Privacidade para concluir.',
      });
      return;
    }

    setErrors({});
    setExistingAccountNotice(null);
    setSubmitting(true);

    try {
      const effectiveUser = user;
      if (!demoMode && (!effectiveUser || !effectiveUser.emailVerified)) {
        setErrors({
          general: !effectiveUser
            ? 'Sua sessão terminou. Volte ao passo 1 e entre na sua conta para salvar o cadastro.'
            : 'Confirme seu e-mail pelo link que enviamos antes de concluir o cadastro.',
        });
        setSubmitting(false);
        return;
      }

      if (profileType === 'creator') {
        const cleanHandle = tiktokHandle.trim().startsWith('@')
          ? tiktokHandle.trim()
          : `@${tiktokHandle.trim()}`;
        const parsedNiches = normalizeNichesFromFreeText(nicheText);
        const formattedWhatsapp = creatorWhatsapp.trim().startsWith('+55')
          ? creatorWhatsapp.trim()
          : `+55 ${creatorWhatsapp.trim()}`;

        const isPendingExisting =
          Boolean(production.myCreatorProfile?.onboardingPending) ||
          (hasRealCreatorProfile && Boolean(activeCreator.onboardingPending));

        if (isPendingExisting && effectiveUser) {
          const res = completeCreatorOnboarding(activeCreator.id, {
            cpf: '',
            uf,
            tiktokHandle: cleanHandle,
            tiktokUrl: tiktokUrl.trim(),
            followers: Number(followers.replace(/\D/g, '') || 0),
            sampleVideoLinks: [videoLink1.trim()].filter(Boolean),
            inTiktokShop,
            hasAffiliateAccess,
            proofFileName: '',
            aiTools: [],
            niches: parsedNiches,
            portfolioUrl: portfolioUrl.trim(),
            referredByCode: referredByCode.trim().toUpperCase() || undefined,
            whatsappOptIn,
          });

          if (!res.ok) {
            setErrors({ general: res.message });
            setSubmitting(false);
            return;
          }

          setCompletedInfo({
            mode: 'creator',
            displayName: creatorName.trim(),
            detail:
              'Seu perfil de criador foi enviado para a triagem da equipe Mansory. Você será avisado no WhatsApp assim que o acesso completo for liberado.',
          });
          setSubmitting(false);
          return;
        }

        const result = await submitOfficialCreatorRegistration({
          step1: {
            name: creatorName.trim(),
            tiktokHandle: cleanHandle,
            email: (email || effectiveUser?.email || '').trim(),
            whatsapp: formattedWhatsapp,
            focus: parsedNiches.join(', '),
            objectives: `Nicho informado: ${nicheText.trim()}`,
          },
          step2: {
            cpf: '',
            uf,
            tiktokHandle: cleanHandle,
            tiktokUrl: tiktokUrl.trim(),
            followers: Number(followers.replace(/\D/g, '') || 0),
            sampleVideoLinks: [videoLink1.trim()].filter(Boolean),
            inTiktokShop,
            hasAffiliateAccess,
            proofFileName: '',
            aiTools: [],
            niches: parsedNiches,
            portfolioUrl: portfolioUrl.trim(),
            referredByCode: referredByCode.trim().toUpperCase() || undefined,
            whatsappOptIn,
          },
          authenticatedUser: effectiveUser,
        });

        if (result.status === 'already_exists') {
          setExistingAccountNotice({
            mode: 'creator',
            title: 'Esta conta já possui cadastro de Criador',
            detail: `Encontramos o perfil ${result.existingSummary?.name || ''} (${result.existingSummary?.tiktokHandle || ''}) vinculado à sua conta.`,
          });
          setSubmitting(false);
          return;
        }

        if (result.status === 'error') {
          setErrors({ general: result.message });
          setSubmitting(false);
          return;
        }

        setCompletedInfo({
          mode: 'creator',
          displayName: creatorName.trim(),
          detail:
            'Cadastro concluído e enviado para análise da equipe Mansory. Acompanhe o status no seu Portal do Criador e entre nos grupos oficiais abaixo.',
        });
        setSubmitting(false);
        return;
      }

      // Brand / Store submission
      const formattedBrandWhatsapp = brandWhatsapp.trim().startsWith('+55')
        ? brandWhatsapp.trim()
        : `+55 ${brandWhatsapp.trim()}`;
      const normalizedSite = normalizeWebsiteUrl(brandWebsite);
      const brandSummary = [
        `Nicho: ${brandNiche.trim()}`,
        brandHandle.trim() ? `Perfil: ${brandHandle.trim()}` : '',
        normalizedSite ? `Site: ${normalizedSite}` : '',
        brandObjectives.trim() ? `Objetivo: ${brandObjectives.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const brandResult = await submitOfficialBrandRegistration({
        step1: {
          brandName: brandName.trim(),
          contactName: brandContactName.trim(),
          email: (email || effectiveUser?.email || '').trim(),
          whatsapp: formattedBrandWhatsapp,
          focus: brandNiche.trim(),
          objectives: brandSummary,
        },
        authenticatedUser: effectiveUser,
      });

      if (brandResult.status === 'already_exists') {
        setExistingAccountNotice({
          mode: 'seller',
          title: 'Esta conta já possui uma loja cadastrada',
          detail: `A loja "${brandResult.existingStoreName || brandName}" já está vinculada à sua conta.`,
        });
        setSubmitting(false);
        return;
      }

      if (brandResult.status === 'error') {
        setErrors({ general: brandResult.message });
        setSubmitting(false);
        return;
      }

      setCompletedInfo({
        mode: 'seller',
        displayName: brandName.trim(),
        detail:
          'Cadastro da marca recebido com sucesso! Acesse o Portal do Lojista para importar seus produtos e iniciar suas campanhas no TikTok Shop.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================================================
  // COMPLETED SCREEN
  // =========================================================================
  if (completedInfo) {
    return (
      <div className="min-h-screen bg-white text-[#111111] flex flex-col">
        <header className="w-full bg-gradient-to-r from-[#70219A] via-[#A82BEF] to-[#C45BFA] text-white">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
            <MansoryWordmark tone="light" showMark size="sm" />
            <span className="inline-flex items-center rounded-full border border-white/30 bg-white/15 px-3.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">
              {completedInfo.mode === 'creator' ? 'Para criadores' : 'Para marcas e lojas'}
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-xl space-y-6">
            <div className="rounded-3xl border border-[#EEDCFA] bg-white p-7 sm:p-9 shadow-sm text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F8F2FC] text-[#A82BEF] border border-[#EEDCFA]">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                Cadastro concluído
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111]">
                Bem-vindo(a), {completedInfo.displayName}!
              </h1>
              <p className="text-sm leading-relaxed text-[#4A4B57]">{completedInfo.detail}</p>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onCompleteToPlatform(completedInfo.mode)}
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#A82BEF] px-6 text-sm font-semibold text-white shadow-sm shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-colors"
                >
                  {completedInfo.mode === 'creator'
                    ? 'Ir para o Portal do Criador'
                    : 'Ir para o Portal do Lojista'}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onBackToSite}
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-5 text-sm font-semibold text-[#111111] hover:bg-[#F8F2FC] transition-colors"
                >
                  Voltar ao site
                </button>
              </div>
            </div>

            {completedInfo.mode === 'creator' && (
              <div className="rounded-3xl border border-[#EEDCFA] bg-[#F8F2FC]/50 p-6">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#70219A] mb-3">
                  Comunidade oficial no WhatsApp
                </p>
                <CommunityGroupsGrid communityConfig={communityConfig} compact />
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // PASSO 1 DE 3 — CLEAN STANDALONE SIGNUP (INSPIRED BY SCREENSHOT 1)
  // =========================================================================
  if (step === 1) {
    return (
      <div className="min-h-screen bg-white text-[#111111] flex flex-col justify-between">
        {/* Minimal top bar */}
        <header className="w-full px-5 sm:px-8 pt-6 pb-2">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex items-center text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A82BEF]"
              aria-label="Voltar para a Mansory"
            >
              <MansoryWordmark tone="dark" showMark size="sm" />
            </button>
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] px-3.5 py-1.5 text-xs font-semibold text-[#4A4B57] hover:border-[#C45BFA] hover:text-[#70219A] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao site
            </button>
          </div>
        </header>

        {/* Centered clean signup card */}
        <main className="flex-1 flex items-center justify-center px-5 py-10">
          <div className="w-full max-w-[420px] space-y-6">
            <div className="text-center space-y-2.5">
              <h1 className="font-display text-3xl sm:text-[2.35rem] font-extrabold tracking-[-0.03em] text-[#111111]">
                Cadastre-se
              </h1>
              <p className="text-sm sm:text-[0.95rem] text-[#6E7080]">
                {profileType === 'creator'
                  ? 'Crie sua conta e conecte seu perfil a marcas no TikTok Shop!'
                  : 'Conteúdo de alta conversão para sua marca no TikTok Shop!'}
              </p>
            </div>

            {/* Segmented Toggle: Para criadores | Para marcas e lojas */}
            <div
              role="tablist"
              aria-label="Tipo de conta"
              className="grid grid-cols-2 rounded-full border border-[#E5E7EB] bg-[#F8F9FA] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={profileType === 'creator'}
                onClick={() => {
                  setProfileType('creator');
                  setErrors({});
                }}
                className={`min-h-[42px] rounded-full px-3 text-xs sm:text-sm font-semibold transition-all ${
                  profileType === 'creator'
                    ? 'bg-white text-[#111111] shadow-sm border border-[#EEDCFA]'
                    : 'text-[#6E7080] hover:text-[#111111]'
                }`}
              >
                Para criadores
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={profileType === 'marca'}
                onClick={() => {
                  setProfileType('marca');
                  setErrors({});
                }}
                className={`min-h-[42px] rounded-full px-3 text-xs sm:text-sm font-semibold transition-all ${
                  profileType === 'marca'
                    ? 'bg-white text-[#111111] shadow-sm border border-[#EEDCFA]'
                    : 'text-[#6E7080] hover:text-[#111111]'
                }`}
              >
                Para marcas e lojas
              </button>
            </div>

            {errors.general && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errors.general}</span>
              </div>
            )}

            {authNotice && (
              <div role="status" className="flex items-start gap-2.5 rounded-xl border border-[#EEDCFA] bg-[#F8F2FC] px-3.5 py-3 text-xs text-[#4A4B57]">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#A82BEF]" />
                <span>{authNotice}</span>
              </div>
            )}
            {user && !user.emailVerified && !authNotice && (
              <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
                Falta confirmar o e-mail {user.email}. Abra o link que enviamos e volte para continuar.
              </div>
            )}
            {resumeAfterLogin && user?.emailVerified && (
              <p role="status" className="flex items-center justify-center gap-2 text-xs text-[#6E7080]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Entrando na sua conta…
              </p>
            )}

            {/* Email + password form (creates the account in Supabase Auth) */}
            <form onSubmit={(e) => void handleStartWithEmail(e)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="reg-email"
                  className="block text-sm font-semibold text-[#111111]"
                >
                  E-mail
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors({});
                  }}
                  placeholder="Digite seu e-mail"
                  className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20 transition-all"
                />
                {errors.email && (
                  <p className="text-xs font-medium text-rose-600">{errors.email}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="block text-sm font-semibold text-[#111111]">
                  {authMode === 'signup' ? 'Crie uma senha' : 'Senha'}
                </label>
                <input
                  id="reg-password"
                  type="password"
                  autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors({});
                  }}
                  placeholder={authMode === 'signup' ? 'Mínimo 8 caracteres, com letras e números' : 'Digite sua senha'}
                  aria-invalid={Boolean(errors.password)}
                  className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20 transition-all"
                />
                {errors.password && <p className="text-xs font-medium text-rose-600">{errors.password}</p>}
                {authMode === 'login' && (
                  <button type="button" onClick={() => void handleForgotPassword()} className="text-xs font-semibold text-[#70219A] hover:underline">
                    Esqueci minha senha
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={authBusyLocal}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#A82BEF] px-5 text-sm font-bold text-white shadow-sm shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-colors disabled:opacity-60"
              >
                {authBusyLocal && <Loader2 className="h-4 w-4 animate-spin" />}
                {authBusyLocal ? 'Aguarde…' : authMode === 'signup' ? 'Criar conta' : 'Entrar'}
              </button>
            </form>

            {/* Divider OU */}
            <div className="relative flex items-center justify-center py-1">
              <div className="h-px w-full bg-[#E5E7EB]" />
              <span className="bg-white px-4 text-xs font-medium uppercase tracking-wider text-[#6E7080]">
                OU
              </span>
              <div className="h-px w-full bg-[#E5E7EB]" />
            </div>

            {/* Continue with Google */}
            <button
              type="button"
              disabled={googleBusy}
              onClick={() => void handleContinueWithGoogle(false)}
              className="inline-flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#D1D5DB] bg-white px-5 text-sm font-semibold text-[#111111] hover:border-[#C45BFA] hover:bg-[#F8F2FC] transition-colors disabled:opacity-60"
            >
              {googleBusy ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#A82BEF]" />
              ) : (
                <GoogleColorIcon className="h-5 w-5" />
              )}
              <span>{googleBusy ? 'Conectando...' : 'Continuar com Google'}</span>
            </button>

            {/* Existing account link */}
            <p className="text-center text-sm text-[#6E7080]">
              {authMode === 'signup' ? 'Já tem uma conta?' : 'Ainda não tem conta?'}{' '}
              <button
                type="button"
                disabled={authBusyLocal}
                onClick={() => {
                  setAuthMode(authMode === 'signup' ? 'login' : 'signup');
                  setErrors({});
                  setAuthNotice('');
                }}
                className="font-bold text-[#111111] hover:text-[#70219A] hover:underline underline-offset-4 transition-colors"
              >
                {authMode === 'signup' ? 'Entrar' : 'Criar conta'}
              </button>
            </p>
          </div>
        </main>

        {/* Minimal footer */}
        <footer className="w-full px-5 sm:px-8 py-6">
          <div className="mx-auto max-w-5xl text-center sm:text-left text-xs text-[#6E7080] space-y-1">
            <p className="font-medium text-[#4A4B57]">© 2026 Mansory</p>
            <p>Todos os direitos reservados · Plataforma oficial TikTok Shop</p>
          </div>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // PASSO 2 DE 3 & PASSO 3 DE 3 — PURPLE HEADER + PROGRESS BAR (SCREENSHOT 2)
  // =========================================================================
  return (
    <div className="min-h-screen bg-white text-[#111111] flex flex-col">
      {/* Vibrant Purple Gradient Top Bar (inspired by Screenshot 2) */}
      <header className="w-full bg-gradient-to-r from-[#70219A] via-[#A82BEF] to-[#C45BFA] text-white shadow-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            aria-label="Mansory"
          >
            <MansoryWordmark tone="light" showMark size="sm" />
          </button>

          <span className="inline-flex items-center rounded-full border border-white/35 bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
            {profileType === 'creator' ? 'Para criadores' : 'Para marcas e lojas'}
          </span>
        </div>
      </header>

      {/* Sub-header controls: Back + Sair */}
      <div className="mx-auto flex w-full max-w-[540px] items-center justify-between px-5 pt-5">
        <button
          type="button"
          onClick={() => {
            setErrors({});
            setExistingAccountNotice(null);
            if (step === 3) {
              setStep(2);
            } else {
              setStep(1);
            }
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E7080] hover:text-[#111111] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar
        </button>

        <button
          type="button"
          onClick={() => void handleExit()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A4B57] hover:text-[#70219A] transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sair
        </button>
      </div>

      {/* Main Guided Form Column */}
      <main className="flex-1 mx-auto w-full max-w-[540px] px-5 pt-6 pb-14">
        {/* Progress Indicator */}
        <div className="flex items-center justify-center gap-3 mb-7">
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#EEDCFA]">
            <div
              className="h-full rounded-full bg-[#A82BEF] transition-all duration-300"
              style={{ width: step === 2 ? '66%' : '100%' }}
            />
          </div>
          <span className="text-xs font-semibold text-[#6E7080]">Passo {step} de 3</span>
        </div>

        {/* ================================================================= */}
        {/* PASSO 2 DE 3                                                      */}
        {/* ================================================================= */}
        {step === 2 && (
          <form onSubmit={handleContinueFromStep2} className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-[2rem] font-extrabold tracking-[-0.03em] text-[#111111]">
                {profileType === 'creator' ? 'Perfil do criador' : 'Perfil da marca'}
              </h1>
              <p className="text-sm text-[#6E7080]">
                {profileType === 'creator'
                  ? 'Ajuda as marcas a conhecerem o seu perfil e seu nicho de atuação.'
                  : 'Ajuda os criadores a entenderem o seu negócio no TikTok Shop.'}
              </p>
            </div>

            {profileType === 'creator' ? (
              <div className="space-y-4">
                {/* Nome completo */}
                <div className="space-y-1.5">
                  <label htmlFor="cr-name" className="block text-sm font-semibold text-[#111111]">
                    Nome completo
                  </label>
                  <input
                    id="cr-name"
                    type="text"
                    value={creatorName}
                    onChange={(e) => setCreatorName(e.target.value)}
                    placeholder="Seu nome completo"
                    className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                  />
                  {errors.name && <p className="text-xs font-medium text-rose-600">{errors.name}</p>}
                </div>

                {/* TikTok @ */}
                <div className="space-y-1.5">
                  <label htmlFor="cr-handle" className="block text-sm font-semibold text-[#111111]">
                    TikTok
                  </label>
                  <input
                    id="cr-handle"
                    type="text"
                    value={tiktokHandle}
                    onChange={(e) => handleChangeHandle(e.target.value)}
                    placeholder="@seuperfil"
                    className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                  />
                  {errors.tiktokHandle && (
                    <p className="text-xs font-medium text-rose-600">{errors.tiktokHandle}</p>
                  )}
                </div>

                {/* Link do perfil no TikTok */}
                <div className="space-y-1.5">
                  <label htmlFor="cr-url" className="block text-sm font-semibold text-[#111111]">
                    Link do perfil no TikTok
                  </label>
                  <input
                    id="cr-url"
                    type="url"
                    value={tiktokUrl}
                    onChange={(e) => setTiktokUrl(e.target.value)}
                    placeholder="https://www.tiktok.com/@seuperfil"
                    className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                  />
                  {errors.tiktokUrl && (
                    <p className="text-xs font-medium text-rose-600">{errors.tiktokUrl}</p>
                  )}
                </div>

                {/* WhatsApp (+55 box like Screenshot 2) + UF */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="cr-whatsapp"
                      className="block text-sm font-semibold text-[#111111]"
                    >
                      WhatsApp
                    </label>
                    <div className="flex h-12 w-full overflow-hidden rounded-xl border border-[#D1D5DB] bg-white focus-within:border-[#A82BEF] focus-within:ring-2 focus-within:ring-[#A82BEF]/20">
                      <span className="inline-flex items-center gap-1.5 border-r border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#4A4B57] shrink-0">
                        BR +55
                      </span>
                      <input
                        id="cr-whatsapp"
                        type="tel"
                        value={creatorWhatsapp}
                        onChange={(e) => setCreatorWhatsapp(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="h-full w-full bg-transparent px-3.5 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                      />
                    </div>
                    {errors.whatsapp && (
                      <p className="text-xs font-medium text-rose-600">{errors.whatsapp}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="cr-uf" className="block text-sm font-semibold text-[#111111]">
                      Estado (UF)
                    </label>
                    <select
                      id="cr-uf"
                      value={uf}
                      onChange={(e) => setUf(e.target.value)}
                      className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm text-[#111111] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                    >
                      {BRAZIL_UFS.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* NICHO — CAMPO DE TEXTO LIVRE (O CRIADOR ESCREVE EM QUAL ATUA) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="cr-niche" className="block text-sm font-semibold text-[#111111]">
                      Em qual nicho você atua?
                    </label>
                    <span className="text-xs text-[#6E7080]">Escreva livremente</span>
                  </div>
                  <input
                    id="cr-niche"
                    type="text"
                    value={nicheText}
                    onChange={(e) => setNicheText(e.target.value)}
                    placeholder="Ex: Beleza e skincare, casa e cozinha, fitness, moda..."
                    className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                  />
                  {errors.nicheText && (
                    <p className="text-xs font-medium text-rose-600">{errors.nicheText}</p>
                  )}
                </div>

                {/* Vídeo de exemplo no TikTok */}
                <div className="space-y-1.5">
                  <label htmlFor="cr-video" className="block text-sm font-semibold text-[#111111]">
                    Link de 1 vídeo publicado no TikTok
                  </label>
                  <input
                    id="cr-video"
                    type="url"
                    value={videoLink1}
                    onChange={(e) => setVideoLink1(e.target.value)}
                    placeholder="https://www.tiktok.com/@seuperfil/video/..."
                    className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                  />
                  {errors.videoLink1 && (
                    <p className="text-xs font-medium text-rose-600">{errors.videoLink1}</p>
                  )}
                </div>

                {/* Seguidores e Portfólio (opcionais) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cr-followers"
                      className="block text-sm font-semibold text-[#111111]"
                    >
                      Seguidores <span className="font-normal text-[#6E7080]">(opcional)</span>
                    </label>
                    <input
                      id="cr-followers"
                      type="text"
                      inputMode="numeric"
                      value={followers}
                      onChange={(e) => setFollowers(e.target.value)}
                      placeholder="Ex: 12000"
                      className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cr-portfolio"
                      className="block text-sm font-semibold text-[#111111]"
                    >
                      Portfólio <span className="font-normal text-[#6E7080]">(opcional)</span>
                    </label>
                    <input
                      id="cr-portfolio"
                      type="url"
                      value={portfolioUrl}
                      onChange={(e) => setPortfolioUrl(e.target.value)}
                      placeholder="https://..."
                      className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                    />
                  </div>
                </div>

                {/* Experiência TikTok Shop */}
                <div className="rounded-2xl border border-[#EEDCFA] bg-[#F8F2FC]/60 p-4 space-y-2.5">
                  <label className="flex items-center gap-2.5 text-sm text-[#111111] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inTiktokShop}
                      onChange={(e) => setInTiktokShop(e.target.checked)}
                      className="h-4 w-4 rounded border-[#C45BFA] accent-[#A82BEF]"
                    />
                    <span>Já produzo conteúdo para o TikTok Shop</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-[#111111] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasAffiliateAccess}
                      onChange={(e) => setHasAffiliateAccess(e.target.checked)}
                      className="h-4 w-4 rounded border-[#C45BFA] accent-[#A82BEF]"
                    />
                    <span>Já tenho vitrine / acesso de afiliado ativo</span>
                  </label>
                </div>
              </div>
            ) : (
              /* BRAND / STORE STEP 2 — MODELED ON SCREENSHOT 2 */
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="br-name"
                      className="block text-sm font-semibold text-[#111111]"
                    >
                      Nome da marca ou loja
                    </label>
                    <input
                      id="br-name"
                      type="text"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="Ex: Aura Skin Brasil"
                      className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                    />
                    {errors.brandName && (
                      <p className="text-xs font-medium text-rose-600">{errors.brandName}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="br-contact"
                      className="block text-sm font-semibold text-[#111111]"
                    >
                      Nome do responsável
                    </label>
                    <input
                      id="br-contact"
                      type="text"
                      value={brandContactName}
                      onChange={(e) => setBrandContactName(e.target.value)}
                      placeholder="Seu nome"
                      className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                    />
                    {errors.brandContactName && (
                      <p className="text-xs font-medium text-rose-600">
                        {errors.brandContactName}
                      </p>
                    )}
                  </div>
                </div>

                {/* Site da marca (with https:// prefix like Screenshot 2) */}
                <div className="space-y-1.5">
                  <label htmlFor="br-site" className="block text-sm font-semibold text-[#111111]">
                    Site da marca ou loja
                  </label>
                  <div className="flex h-12 w-full overflow-hidden rounded-xl border border-[#D1D5DB] bg-white focus-within:border-[#A82BEF] focus-within:ring-2 focus-within:ring-[#A82BEF]/20">
                    <span className="inline-flex items-center pl-4 pr-1 text-sm text-[#6E7080] select-none">
                      https://
                    </span>
                    <input
                      id="br-site"
                      type="text"
                      value={brandWebsite.replace(/^https?:\/\//i, '')}
                      onChange={(e) => setBrandWebsite(e.target.value)}
                      placeholder="www.suamarca.com.br"
                      className="h-full w-full bg-transparent pr-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Instagram / TikTok */}
                <div className="space-y-1.5">
                  <label htmlFor="br-handle" className="block text-sm font-semibold text-[#111111]">
                    Instagram ou TikTok
                  </label>
                  <input
                    id="br-handle"
                    type="text"
                    value={brandHandle}
                    onChange={(e) => setBrandHandle(e.target.value)}
                    placeholder="@suamarca"
                    className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                  />
                  {errors.brandHandle && (
                    <p className="text-xs font-medium text-rose-600">{errors.brandHandle}</p>
                  )}
                </div>

                {/* WhatsApp (+55 box) */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="br-whatsapp"
                    className="block text-sm font-semibold text-[#111111]"
                  >
                    WhatsApp
                  </label>
                  <div className="flex h-12 w-full overflow-hidden rounded-xl border border-[#D1D5DB] bg-white focus-within:border-[#A82BEF] focus-within:ring-2 focus-within:ring-[#A82BEF]/20">
                    <span className="inline-flex items-center gap-1.5 border-r border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#4A4B57] shrink-0">
                      BR +55
                    </span>
                    <input
                      id="br-whatsapp"
                      type="tel"
                      value={brandWhatsapp}
                      onChange={(e) => setBrandWhatsapp(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="h-full w-full bg-transparent px-3.5 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                  </div>
                  {errors.whatsapp && (
                    <p className="text-xs font-medium text-rose-600">{errors.whatsapp}</p>
                  )}
                </div>

                {/* Nichos (free-text) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="br-niche"
                      className="block text-sm font-semibold text-[#111111]"
                    >
                      Nicho da marca
                    </label>
                    <span className="text-xs text-[#6E7080]">Categoria do seu negócio</span>
                  </div>
                  <input
                    id="br-niche"
                    type="text"
                    value={brandNiche}
                    onChange={(e) => setBrandNiche(e.target.value)}
                    placeholder="Ex: Cosméticos e skincare, moda, suplementos, casa..."
                    className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                  />
                  {errors.brandNiche && (
                    <p className="text-xs font-medium text-rose-600">{errors.brandNiche}</p>
                  )}
                </div>

                {/* Objetivo (opcional) */}
                <div className="space-y-1.5">
                  <label htmlFor="br-obj" className="block text-sm font-semibold text-[#111111]">
                    Objetivo no TikTok Shop{' '}
                    <span className="font-normal text-[#6E7080]">(opcional)</span>
                  </label>
                  <textarea
                    id="br-obj"
                    rows={3}
                    value={brandObjectives}
                    onChange={(e) => setBrandObjectives(e.target.value)}
                    placeholder="Conte brevemente sobre seus produtos e meta de vendas"
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-sm text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#A82BEF] px-6 text-sm font-bold text-white shadow-sm shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-colors"
            >
              Continuar
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* ================================================================= */}
        {/* PASSO 3 DE 3 — REVISÃO E FINALIZAÇÃO                              */}
        {/* ================================================================= */}
        {step === 3 && (
          <form onSubmit={handleFinishRegistration} className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-[2rem] font-extrabold tracking-[-0.03em] text-[#111111]">
                Finalizar cadastro
              </h1>
              <p className="text-sm text-[#6E7080]">
                Confira seus dados e conclua o cadastro para liberar seu acesso.
              </p>
            </div>

            {/* Summary card */}
            <div className="rounded-2xl border border-[#EEDCFA] bg-[#F8F2FC]/60 p-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#70219A]">
                  Resumo do perfil
                </span>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-semibold text-[#70219A] hover:underline"
                >
                  Editar dados
                </button>
              </div>

              {profileType === 'creator' ? (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <dt className="text-[#6E7080]">Nome</dt>
                    <dd className="font-semibold text-[#111111]">{creatorName}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7080]">E-mail</dt>
                    <dd className="font-semibold text-[#111111] truncate">
                      {email || user?.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7080]">TikTok</dt>
                    <dd className="font-semibold text-[#111111]">
                      {tiktokHandle.startsWith('@') ? tiktokHandle : `@${tiktokHandle}`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7080]">WhatsApp / UF</dt>
                    <dd className="font-semibold text-[#111111]">
                      +55 {creatorWhatsapp} · {uf}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[#6E7080]">Nicho de atuação</dt>
                    <dd className="font-semibold text-[#111111]">{nicheText}</dd>
                  </div>
                </dl>
              ) : (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <dt className="text-[#6E7080]">Marca / Loja</dt>
                    <dd className="font-semibold text-[#111111]">{brandName}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7080]">Responsável</dt>
                    <dd className="font-semibold text-[#111111]">{brandContactName}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7080]">Perfil</dt>
                    <dd className="font-semibold text-[#111111]">{brandHandle}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E7080]">WhatsApp</dt>
                    <dd className="font-semibold text-[#111111]">+55 {brandWhatsapp}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[#6E7080]">Nicho da marca</dt>
                    <dd className="font-semibold text-[#111111]">{brandNiche}</dd>
                  </div>
                </dl>
              )}
            </div>

            {profileType === 'creator' && (
              <div className="space-y-1.5">
                <label htmlFor="cr-ref" className="block text-sm font-semibold text-[#111111]">
                  Código de indicação{' '}
                  <span className="font-normal text-[#6E7080]">(opcional)</span>
                </label>
                <input
                  id="cr-ref"
                  type="text"
                  value={referredByCode}
                  onChange={(e) => setReferredByCode(e.target.value.toUpperCase())}
                  placeholder="Ex: MANSORY-XXXX"
                  className="h-12 w-full rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm uppercase text-[#111111] placeholder:normal-case placeholder:text-[#9CA3AF] focus:border-[#A82BEF] focus:outline-none focus:ring-2 focus:ring-[#A82BEF]/20"
                />
              </div>
            )}

            {/* Google connection box when not signed in yet */}
            {!user && !demoMode ? (
              <div className="flex items-start gap-3 rounded-2xl border border-[#EEDCFA] bg-white p-4 text-xs text-[#4A4B57]">
                <ShieldCheck className="h-5 w-5 text-[#A82BEF] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Ao clicar em concluir, abriremos a confirmação rápida com sua{' '}
                  <strong className="text-[#111111]">conta Google</strong> para proteger e salvar
                  seu acesso oficial na Mansory.
                </p>
              </div>
            ) : user ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EEDCFA] bg-white px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <GoogleColorIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate text-[#4A4B57]">
                    Conta conectada: <strong className="text-[#111111]">{user.email}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="text-xs font-semibold text-[#70219A] hover:underline shrink-0"
                >
                  Trocar
                </button>
              </div>
            ) : null}

            {/* Consents */}
            <div className="space-y-3 pt-1">
              <label className="flex items-start gap-2.5 text-xs text-[#4A4B57] cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#C45BFA] accent-[#A82BEF]"
                />
                <span>
                  Aceito receber avisos sobre a aprovação do meu cadastro e campanhas pelo WhatsApp.
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#4A4B57] cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => {
                    setAcceptedTerms(e.target.checked);
                    if (errors.acceptedTerms) {
                      setErrors((prev) => ({ ...prev, acceptedTerms: undefined }));
                    }
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-[#C45BFA] accent-[#A82BEF]"
                />
                <span>
                  Li e concordo com os Termos de Uso e a Política de Privacidade (LGPD) da Mansory.
                </span>
              </label>
              {errors.acceptedTerms && (
                <p className="text-xs font-medium text-rose-600">{errors.acceptedTerms}</p>
              )}
            </div>

            {errors.general && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errors.general}</span>
              </div>
            )}

            {existingAccountNotice && (
              <div className="rounded-2xl border border-[#C45BFA] bg-[#F8F2FC] p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#70219A]">{existingAccountNotice.title}</p>
                  <p className="text-xs text-[#4A4B57]">{existingAccountNotice.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onCompleteToPlatform(existingAccountNotice.mode)}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#A82BEF] px-4 text-xs font-bold text-white hover:bg-[#70219A] transition-colors"
                >
                  Acessar meu painel agora
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#A82BEF] px-6 text-sm font-bold text-white shadow-sm shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando cadastro...
                </>
              ) : !user && !demoMode ? (
                <>
                  <GoogleColorIcon className="h-4 w-4" />
                  Conectar Google e concluir cadastro
                </>
              ) : (
                <>
                  Concluir cadastro
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
