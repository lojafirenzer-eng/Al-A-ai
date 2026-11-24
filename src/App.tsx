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
      <div className="h-8 w-56 animate-pulse rounded-lg bg-gray-200" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-24 animate-pulse rounded-xl bg-white border border-gray-200" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-white border border-gray-200" />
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
  } = useFirebaseAuth();

  const {
    state,
    hasRealCreatorProfile,
    setMode,
    toast,
    clearToast,
  } = useCreatorRewardsStore();

  const [surface, setSurface] = useState<'institutional' | 'platform'>('institutional');
  const [externalRegistrationRequest, setExternalRegistrationRequest] = useState<{
    type: 'marca' | 'creator';
    nonce: number;
  } | null>(null);

  // Prevent non-admin users from accidentally staying stuck on admin mode
  useEffect(() => {
    if (authReady && state.mode === 'admin' && !isAdmin) {
      // AdminModeView shows secure access gate; keep explicit if user navigated intentionally
    }
  }, [authReady, state.mode, isAdmin]);

  const visibleModes: Array<{ id: AppMode; label: string }> = isAdmin
    ? [
        { id: 'creator', label: 'Criador' },
        { id: 'seller', label: 'Lojista' },
        { id: 'admin', label: 'Admin' },
      ]
    : [
        { id: 'creator', label: 'Criador' },
        { id: 'seller', label: 'Lojista' },
      ];

  const handleOpenPlatform = (mode: AppMode = 'creator') => {
    setMode(mode);
    setSurface('platform');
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
          <div className="min-h-screen bg-[#F6F7F9] text-[#111827]">
            {/* Clean Seller-Center Top Header (56px sticky, 3 focused zones) */}
            <header className="sticky top-0 z-30 h-14 border-b border-gray-200 bg-white/95 backdrop-blur pt-safe">
              <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5">
                {/* Zone 1: Back + Mansory Wordmark */}
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSurface('institutional');
                      window.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    className="inline-flex h-10 w-10 sm:w-auto sm:px-2.5 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 shrink-0"
                    title="Voltar para o site institucional"
                    aria-label="Voltar para o site institucional"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden md:inline">Início</span>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111827] text-emerald-400">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <span className="font-display text-sm font-bold tracking-tight text-gray-900 whitespace-nowrap">
                      Mansory
                    </span>
                  </div>
                </div>

                {/* Zone 2: Clean Profile Switcher */}
                <div className="flex items-center rounded-xl border border-gray-200 bg-gray-100/90 p-0.5">
                  {visibleModes.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`min-h-[34px] rounded-lg px-2.5 sm:px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        state.mode === m.id
                          ? 'bg-[#111827] text-white shadow-xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Zone 3: Auth & Primary Action */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setDemoMode(!demoMode)}
                      title={
                        demoMode
                          ? 'Voltar para Produção Real (Firestore)'
                          : 'Ativar Modo Teste isolado'
                      }
                      className={`hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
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
                  )}

                  {!user ? (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signInWithGoogle()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 sm:px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap disabled:opacity-60"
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
                          className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Cadastro Criador
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void logout()}
                        title={`Sair (${user.email || 'conta'})`}
                        className="inline-flex h-10 sm:w-auto sm:px-2.5 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        <span className="hidden lg:inline max-w-[120px] truncate text-gray-600">
                          {user.displayName?.split(' ')[0] || user.email?.split('@')[0]}
                        </span>
                        <LogOut className="h-4 w-4 text-gray-500" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>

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

            {/* Active Platform Mode View */}
            {state.mode === 'creator' && (
              <CreatorModeView
                onGoToOfficialRegistration={() => handleGoToOfficialRegistration('creator')}
              />
            )}
            {state.mode === 'seller' && <SellerModeView />}
            {state.mode === 'admin' && <AdminModeView />}
          </div>
        )}
      </Suspense>

      {/* Toast Notification (Positioned above mobile bottom nav) */}
      {toast && (
        <div className="fixed bottom-20 left-3 right-3 z-50 sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-md rounded-xl border border-gray-800 bg-[#111827] px-4 py-3 text-xs font-medium text-white shadow-xl flex items-center justify-between gap-3">
          <span
            className={
              toast.tone === 'error'
                ? 'text-red-300'
                : toast.tone === 'success'
                ? 'text-emerald-300'
                : 'text-gray-200'
            }
          >
            {toast.text}
          </span>
          <button
            type="button"
            onClick={clearToast}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-800 hover:text-white"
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
          <WorkspaceShell />
        </CreatorRewardsProvider>
      </FirebaseAuthProvider>
    </ErrorBoundary>
  );
}
