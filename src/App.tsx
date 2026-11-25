import { lazy, Suspense, useEffect, useState } from 'react';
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
import { FirebaseAuthProvider, useFirebaseAuth } from './state/FirebaseAuthContext.tsx';
import { CreatorRewardsProvider, useCreatorRewardsStore } from './state/useCreatorRewardsStore.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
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
      <div className="h-8 w-56 animate-pulse rounded-xl bg-[#E2E8F0]" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-24 animate-pulse rounded-2xl bg-white border border-[#E2E8F0]" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-white border border-[#E2E8F0]" />
    </div>
  );
}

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
  } = useFirebaseAuth();

  const {
    state,
    hasRealCreatorProfile,
    brandOnboardingDraft,
    setMode,
    toast,
    clearToast,
  } = useCreatorRewardsStore();

  const [surface, setSurface] = useState<'institutional' | 'platform'>('institutional');
  const [externalRegistrationRequest, setExternalRegistrationRequest] = useState<{
    type: 'marca' | 'creator';
    nonce: number;
  } | null>(null);

  const hasSellerRole = production.myStores.length > 0 || Boolean(brandOnboardingDraft);
  const hasCreatorRole = hasRealCreatorProfile;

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

  // Enforce strict role isolation for non-admin accounts (only Admin accesses all 3 environments)
  useEffect(() => {
    if (!authReady || isAdmin) return;
    const allowedMode = resolveAuthorizedMode(state.mode === 'admin' ? undefined : state.mode);
    if (state.mode !== allowedMode) {
      setMode(allowedMode);
    }
  }, [authReady, isAdmin, state.mode, hasSellerRole, hasCreatorRole]);

  const adminModes: Array<{ id: AppMode; label: string }> = [
    { id: 'creator', label: 'Criador' },
    { id: 'seller', label: 'Lojista' },
    { id: 'admin', label: 'Admin' },
  ];

  const handleOpenPlatform = (mode?: AppMode) => {
    const targetMode = resolveAuthorizedMode(mode);
    setMode(targetMode);
    setSurface('platform');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleReturnToSite = () => {
    setSurface('institutional');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleGoToOfficialRegistration = (type: 'marca' | 'creator' = 'creator') => {
    setSurface('institutional');
    setExternalRegistrationRequest((prev) => ({
      type,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  return (
    <>
      <Suspense fallback={<ViewLoadingFallback />}>
        {surface === 'institutional' ? (
          <MansoryInstitutionalSite
            sellerPlans={state.sellerPlans}
            onOpenPlatform={handleOpenPlatform}
            externalRegistrationRequest={externalRegistrationRequest}
          />
        ) : (
          <div className="min-h-screen bg-[#FAFAFA] text-[#0F1016]">
            {/* Top Environment Switcher Header — Exclusive to Admin accounts */}
            {isAdmin && (
              <header className="sticky top-0 z-30 h-14 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-xl pt-safe">
                <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5">
                  {/* Zone 1: Back + Mansory Wordmark */}
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={handleReturnToSite}
                      className="inline-flex h-10 w-10 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white text-xs font-medium text-[#4A4B57] hover:bg-[#F1F5FA] hover:text-[#0F1016] transition-colors shrink-0"
                      title="Voltar para o site institucional"
                      aria-label="Voltar para o site institucional"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden md:inline">Início</span>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#060C1E] text-[#38BDF8]">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <span className="font-display text-sm font-bold tracking-tight text-[#0F1016] whitespace-nowrap">
                        Mansory
                      </span>
                    </div>
                  </div>

                  {/* Zone 2: Admin 3-Environment Switcher */}
                  <div className="flex items-center rounded-full border border-[#E2E8F0] bg-[#F1F5FA] p-0.5">
                    {adminModes.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMode(m.id)}
                        className={`min-h-[34px] rounded-full px-3 sm:px-4 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          state.mode === m.id
                            ? 'bg-[#0F1016] text-white shadow-xs'
                            : 'text-[#4A4B57] hover:text-[#0F1016]'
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
                          ? 'Voltar para Produção Real (Firestore)'
                          : 'Ativar Modo Teste isolado'
                      }
                      className={`hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                        demoMode
                          ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {demoMode ? (
                        <>
                          <FlaskConical className="h-3.5 w-3.5" />
                          Modo Teste
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Produção Real
                        </>
                      )}
                    </button>

                    {!user ? (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void signInWithGoogle()}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-3.5 sm:px-4 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all whitespace-nowrap disabled:opacity-60"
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
                            className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-3.5 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Cadastro Criador
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void logout()}
                          title={`Sair (${user.email || 'conta'})`}
                          className="inline-flex h-10 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#4A4B57] hover:bg-[#F1F5FA] hover:text-[#0F1016] transition-colors"
                        >
                          <span className="hidden lg:inline max-w-[120px] truncate text-[#4A4B57]">
                            {user.displayName?.split(' ')[0] || user.email?.split('@')[0]}
                          </span>
                          <LogOut className="h-4 w-4 text-[#6E7080]" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </header>
            )}

            {/* Explicit Banner when Admin activates isolated Demo/Test Mode */}
            {isAdmin && demoMode && (
              <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
                <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    <strong>Modo Teste ativo:</strong> você está visualizando dados de simulação.
                    Nenhum cadastro ou vídeo real do Firestore será alterado.
                  </span>
                  <button
                    type="button"
                    onClick={() => setDemoMode(false)}
                    className="rounded-lg bg-amber-900 px-3 py-1 font-semibold text-white hover:bg-amber-950"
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
            {state.mode === 'seller' && <SellerModeView onReturnToSite={handleReturnToSite} />}
            {state.mode === 'admin' && isAdmin && <AdminModeView />}
          </div>
        )}
      </Suspense>

      {/* Toast Notification (Positioned above mobile bottom nav) */}
      {toast && (
        <div className="fixed bottom-20 left-3 right-3 z-50 sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-md rounded-2xl border border-white/10 bg-[#0D0D12] px-4 py-3 text-xs font-medium text-white shadow-2xl flex items-center justify-between gap-3">
          <span
            className={
              toast.tone === 'error'
                ? 'text-red-300'
                : toast.tone === 'success'
                ? 'text-[#38BDF8]'
                : 'text-white/85'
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
      <FirebaseAuthProvider>
        <CreatorRewardsProvider>
          <AppNotificationsProvider>
            <AppNotificationWatcher />
            <WorkspaceShell />
            <OfflineIndicator />
          </AppNotificationsProvider>
        </CreatorRewardsProvider>
      </FirebaseAuthProvider>
    </ErrorBoundary>
  );
}
