import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  FlaskConical,
  LogIn,
  LogOut,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { AppMode } from './state/types.ts';
import { shouldLandOnAdmin } from './lib/adminEntry.ts';
import { AuthProvider, takePostLogin, useAuth } from './state/AuthContext.tsx';
import { CreatorRewardsProvider, useCreatorRewardsStore } from './state/useCreatorRewardsStore.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { touchUserActivity, trackEvent, type AnalyticsSurface } from './lib/analytics.ts';
import {
  AppNotificationsProvider,
  AppNotificationWatcher,
} from './hooks/useAppNotifications.tsx';
import { OfflineIndicator } from './components/pwa/PWAAndNotificationsControls.tsx';

const MansoryInstitutionalSite = lazy(() =>
  import('./components/institutional/MansoryInstitutionalSite.tsx').then((m) => ({
    default: m.MansoryInstitutionalSite,
  }))
);
const RegistrationPage = lazy(() =>
  import('./components/RegistrationPage.tsx').then((m) => ({
    default: m.RegistrationPage,
  }))
);
const CreatorModeView = lazy(() =>
  import('./components/CreatorModeView.tsx').then((m) => ({ default: m.CreatorModeView }))
);
const SellerModeView = lazy(() =>
  import('./components/SellerModeView.tsx').then((m) => ({ default: m.SellerModeView }))
);
const AdminModeView = lazy(() =>
  import('./components/AdminModeView.tsx').then((m) => ({ default: m.AdminModeView }))
);

function ViewLoadingFallback() {
  return (
    <div className="mx-auto max-w-[1280px] p-6 space-y-4">
      <div className="h-8 w-56 animate-pulse rounded-xl bg-line" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-24 animate-pulse rounded-2xl bg-white border border-line" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-white border border-line" />
    </div>
  );
}

/** Direct admin entry: https://<site>/admin (login required; see docs/DEPLOYMENT.md). */
const IS_ADMIN_ENTRY = window.location.pathname.replace(/\/+$/, '') === '/admin';

function WorkspaceShell() {
  const {
    user,
    authReady,
    authBusy,
    isAdmin,
    demoMode,
    setDemoMode,
    signInWithGoogle,
    logout,
    production,
    accountBlocked,
    accountBlockReason,
  } = useAuth();

  const {
    state,
    hasRealCreatorProfile,
    brandOnboardingDraft,
    setMode,
    toast,
    clearToast,
  } = useCreatorRewardsStore();

  const [surface, setSurface] = useState<'institutional' | 'registration' | 'platform'>(
    IS_ADMIN_ENTRY ? 'platform' : 'institutional'
  );
  const [registrationConfig, setRegistrationConfig] = useState<{
    type: 'creator' | 'marca';
    initialStep: 1 | 2;
  }>({ type: 'creator', initialStep: 1 });

  // Back from the Google login or the e-mail confirmation link: reopen the sign-up.
  const [resumeAfterLogin] = useState(() => {
    if (IS_ADMIN_ENTRY) return null;
    return takePostLogin();
  });
  useEffect(() => {
    if (resumeAfterLogin?.surface === 'registration') {
      setRegistrationConfig({ type: resumeAfterLogin.type || 'creator', initialStep: 1 });
      setSurface('registration');
    }
  }, []);

  const hasSellerRole = production.myStores.length > 0 || Boolean(brandOnboardingDraft);
  const hasCreatorRole = hasRealCreatorProfile;
  const isCreatorOnboardingPending = Boolean(production.myCreatorProfile?.onboardingPending);

  const resolveAuthorizedMode = (requested?: AppMode): AppMode => {
    if (isAdmin) {
      return requested || 'admin';
    }
    if (hasSellerRole && !hasCreatorRole) {
      return 'seller';
    }
    if (hasCreatorRole && !hasSellerRole) {
      return 'creator';
    }
    if (requested === 'seller') {
      return 'seller';
    }
    return 'creator';
  };

  // Product analytics (docs/ANALYTICS.md): signed-in, real (non-demo) usage only.
  const analyticsSurface: AnalyticsSurface =
    surface === 'platform' ? state.mode : surface === 'registration' ? 'registration' : 'institutional';
  useEffect(() => {
    if (!authReady || !user || demoMode) return;
    void touchUserActivity(user.uid, analyticsSurface);
    trackEvent(user.uid, 'session_started', { surface: analyticsSurface });
  }, [authReady, user?.uid, demoMode]);
  useEffect(() => {
    if (!authReady || !user || demoMode || surface !== 'platform') return;
    trackEvent(user.uid, 'dashboard_viewed', { surface: analyticsSurface, page: state.mode });
  }, [authReady, user?.uid, demoMode, surface, state.mode]);

  // Enforce strict role isolation for non-admin accounts (only Admin accesses all 3 environments)
  useEffect(() => {
    if (!authReady || isAdmin) return;
    const allowedMode = resolveAuthorizedMode(state.mode === 'admin' ? undefined : state.mode);
    if (state.mode !== allowedMode) {
      setMode(allowedMode);
    }
  }, [authReady, isAdmin, state.mode, hasSellerRole, hasCreatorRole]);

  // Redirect unregistered or incomplete non-admin users away from Dashboard to the dedicated Registration page
  useEffect(() => {
    if (surface !== 'platform' || !authReady || isAdmin || demoMode || IS_ADMIN_ENTRY) return;
    if (!user) {
      setRegistrationConfig({
        type: state.mode === 'seller' ? 'marca' : 'creator',
        initialStep: 1,
      });
      setSurface('registration');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (state.mode === 'creator' && (!hasCreatorRole || isCreatorOnboardingPending)) {
      setRegistrationConfig({ type: 'creator', initialStep: 2 });
      setSurface('registration');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (state.mode === 'seller' && !hasSellerRole) {
      setRegistrationConfig({ type: 'marca', initialStep: 2 });
      setSurface('registration');
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [
    surface,
    authReady,
    isAdmin,
    demoMode,
    user,
    state.mode,
    hasCreatorRole,
    hasSellerRole,
    isCreatorOnboardingPending,
  ]);

  const adminModes: Array<{ id: AppMode; label: string }> = [
    { id: 'creator', label: 'Criador' },
    { id: 'seller', label: 'Lojista' },
    { id: 'admin', label: 'Admin' },
  ];

  const handleOpenRegistration = (
    type: 'creator' | 'marca' = 'creator',
    initialStep: 1 | 2 = 1
  ) => {
    setRegistrationConfig({ type, initialStep });
    setSurface('registration');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenPlatform = (mode?: AppMode) => {
    const targetMode = resolveAuthorizedMode(mode);

    if (!isAdmin && !demoMode) {
      if (!user) {
        handleOpenRegistration(targetMode === 'seller' ? 'marca' : 'creator', 1);
        return;
      }
      if (targetMode === 'creator' && (!hasCreatorRole || isCreatorOnboardingPending)) {
        handleOpenRegistration('creator', 2);
        return;
      }
      if (targetMode === 'seller' && !hasSellerRole) {
        handleOpenRegistration('marca', 2);
        return;
      }
    }

    setMode(targetMode);
    setSurface('platform');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleCompleteRegistrationToPlatform = (mode: 'creator' | 'seller') => {
    setMode(mode);
    setSurface('platform');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleReturnToSite = () => {
    setSurface('institutional');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleGoToOfficialRegistration = (type: 'marca' | 'creator' = 'creator') => {
    handleOpenRegistration(type, user ? 2 : 1);
  };

  // /admin: admins land on the admin panel once; after that the Criador · Lojista switch works.
  const landedOnAdmin = useRef(false);
  useEffect(() => {
    if (
      shouldLandOnAdmin({
        isAdminEntry: IS_ADMIN_ENTRY,
        authReady,
        isAdmin,
        alreadyLanded: landedOnAdmin.current,
        mode: state.mode,
      })
    ) {
      setMode('admin');
    }
    if (IS_ADMIN_ENTRY && authReady && isAdmin) landedOnAdmin.current = true;
  }, [authReady, isAdmin, state.mode]);

  if (IS_ADMIN_ENTRY && !isAdmin) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <AdminModeView />
      </Suspense>
    );
  }

  if (accountBlocked && surface !== 'institutional') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-4 text-ink">
        <div role="alert" className="w-full max-w-md rounded-2xl border border-line bg-white p-6 text-center shadow-xs">
          <h1 className="font-display text-lg font-bold">Acesso suspenso</h1>
          <p className="mt-2 text-sm text-muted">
            Sua conta foi suspensa pela administração da Mansory e não pode acessar a plataforma no momento.
          </p>
          {accountBlockReason && (
            <p className="mt-3 rounded-xl bg-subtle px-3 py-2 text-xs text-muted">
              Motivo informado: {accountBlockReason}
            </p>
          )}
          <p className="mt-3 text-xs text-faint">Se acredita que houve um engano, fale com o suporte.</p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={handleReturnToSite}
              className="min-h-[44px] rounded-full border border-line px-4 text-xs font-semibold hover:bg-subtle"
            >
              Voltar ao site
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="min-h-[44px] rounded-full bg-ink px-4 text-xs font-semibold text-white hover:bg-black"
            >
              Sair da conta
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      <Suspense fallback={<ViewLoadingFallback />}>
        {surface === 'institutional' ? (
          <MansoryInstitutionalSite
            sellerPlans={state.sellerPlans}
            onOpenPlatform={handleOpenPlatform}
            onOpenRegistration={(type) => handleOpenRegistration(type, 1)}
          />
        ) : surface === 'registration' ? (
          <RegistrationPage
            initialType={registrationConfig.type}
            initialStep={registrationConfig.initialStep}
            onBackToSite={handleReturnToSite}
            onCompleteToPlatform={handleCompleteRegistrationToPlatform}
            resumeAfterLogin={resumeAfterLogin?.surface === 'registration'}
          />
        ) : (
          <div className="min-h-screen bg-white text-ink">
            {/* Top Environment Switcher Header — Exclusive to Admin accounts */}
            {isAdmin && (
              <header className="sticky top-0 z-30 h-14 border-b border-line bg-white/95 backdrop-blur-xl pt-safe">
                <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5">
                  {/* Zone 1: Back + Mansory Wordmark */}
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={handleReturnToSite}
                      className="inline-flex h-10 w-10 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full border border-line bg-white text-xs font-medium text-muted hover:bg-subtle hover:text-ink transition-colors shrink-0"
                      title="Voltar para o site institucional"
                      aria-label="Voltar para o site institucional"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden md:inline">Início</span>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-white shadow-sm shadow-brand/25">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <span className="hidden font-display text-sm font-bold tracking-tight text-ink whitespace-nowrap sm:inline">
                        Mansory
                      </span>
                    </div>
                  </div>

                  {/* Zone 2: Admin 3-Environment Switcher */}
                  <div
                    role="group"
                    aria-label="Ver a plataforma como"
                    className="flex items-center rounded-full border border-line bg-subtle p-0.5"
                  >
                    {adminModes.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={state.mode === m.id}
                        onClick={() => setMode(m.id)}
                        className={`min-h-[34px] rounded-full px-3 sm:px-4 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          state.mode === m.id
                            ? 'bg-brand text-white shadow-xs'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Zone 3: Admin Mode & Auth */}
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDemoMode(!demoMode)}
                      title={
                        demoMode
                          ? 'Voltar para Produção Real (Supabase)'
                          : 'Ativar Modo Teste isolado'
                      }
                      className={`hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                        demoMode
                          ? 'border-brand-bright bg-line text-brand-strong hover:bg-line/80'
                          : 'border-line bg-subtle text-brand-strong hover:bg-line'
                      }`}
                    >
                      {demoMode ? (
                        <>
                          <FlaskConical className="h-3.5 w-3.5" />
                          Modo Teste
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 text-brand" />
                          Produção Real
                        </>
                      )}
                    </button>

                    {!user ? (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void signInWithGoogle()}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-brand px-3.5 sm:px-4 text-xs font-semibold text-white shadow-sm shadow-brand/25 hover:bg-brand-strong transition-all whitespace-nowrap disabled:opacity-60"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>{authBusy ? 'Entrando...' : 'Entrar Google'}</span>
                      </button>
                    ) : (
                      <>
                        {state.mode === 'creator' && !hasRealCreatorProfile && (
                          <button
                            type="button"
                            onClick={() => handleGoToOfficialRegistration('creator')}
                            className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-semibold text-white shadow-sm shadow-brand/25 hover:bg-brand-strong transition-all whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Cadastro Criador
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void logout()}
                          title={`Sair (${user.email || 'conta'})`}
                          className="inline-flex h-10 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-2.5 text-xs font-medium text-muted hover:bg-subtle hover:text-ink transition-colors"
                        >
                          <span className="hidden lg:inline max-w-[120px] truncate text-muted">
                            {user.displayName?.split(' ')[0] || user.email?.split('@')[0]}
                          </span>
                          <LogOut className="h-4 w-4 text-faint" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </header>
            )}

            {/* Explicit Banner when Admin activates isolated Demo/Test Mode */}
            {isAdmin && demoMode && (
              <div className="border-b border-line bg-subtle px-4 py-2 text-xs text-brand-strong">
                <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    <strong>Modo Teste ativo:</strong> você está visualizando dados de simulação.
                    Nenhum cadastro ou vídeo real do banco será alterado.
                  </span>
                  <button
                    type="button"
                    onClick={() => setDemoMode(false)}
                    className="rounded-full bg-brand px-3.5 py-1 font-semibold text-white hover:bg-brand-strong transition-colors"
                  >
                    Voltar para Produção Real
                  </button>
                </div>
              </div>
            )}

            {/* Active Platform Mode View (strictly isolated by role) */}
            {state.mode === 'creator' && (
              <CreatorModeView
                onGoToOfficialRegistration={() => handleGoToOfficialRegistration('creator')}
                onReturnToSite={handleReturnToSite}
              />
            )}
            {state.mode === 'seller' && (
              <SellerModeView
                onGoToOfficialRegistration={() => handleGoToOfficialRegistration('marca')}
                onReturnToSite={handleReturnToSite}
              />
            )}
            {state.mode === 'admin' && isAdmin && <AdminModeView />}
          </div>
        )}
      </Suspense>

      {/* Toast Notification (Positioned above mobile bottom nav) */}
      {toast && (
        <div className="fixed bottom-20 left-3 right-3 z-50 sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-md rounded-2xl border border-white/10 bg-ink px-4 py-3 text-xs font-medium text-white shadow-2xl flex items-center justify-between gap-3">
          <span
            className={
              toast.tone === 'error'
                ? 'text-line'
                : toast.tone === 'success'
                ? 'text-brand-bright'
                : 'text-white/90'
            }
          >
            {toast.text}
          </span>
          <button
            type="button"
            onClick={clearToast}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CreatorRewardsProvider>
          <AppNotificationsProvider>
            <AppNotificationWatcher />
            <WorkspaceShell />
            <OfflineIndicator />
          </AppNotificationsProvider>
        </CreatorRewardsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
