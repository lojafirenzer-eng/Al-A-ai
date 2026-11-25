import { useState } from 'react';
import { LogIn, Menu, X } from 'lucide-react';
import { InstitutionalRoute } from './mansoryData.ts';
import { MansoryWordmark } from './MansoryMark.tsx';
import { useFirebaseAuth } from '../../state/FirebaseAuthContext.tsx';
import { AppUtilityControls } from '../pwa/PWAAndNotificationsControls.tsx';

interface InstitutionalHeaderProps {
  activeRoute: InstitutionalRoute;
  onNavigate: (route: InstitutionalRoute) => void;
  onOpenPlatform?: (mode?: 'creator' | 'seller' | 'admin') => void;
}

const NAV_ITEMS: Array<{ id: InstitutionalRoute; label: string }> = [
  { id: 'para-creators', label: 'Para Criadores' },
  { id: 'para-marcas', label: 'Para Marcas' },
  { id: 'ecossistema', label: 'Nosso Ecossistema' },
  { id: 'sobre', label: 'Sobre a Mansory' },
  { id: 'contato', label: 'Contato' },
];

export function InstitutionalHeader({
  activeRoute,
  onNavigate,
  onOpenPlatform,
}: InstitutionalHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signInWithGoogle } = useFirebaseAuth();

  const handleSelect = (route: InstitutionalRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-3 z-40 px-3 sm:px-6 lg:px-8 pt-2">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border border-black/[0.08] bg-white/85 px-4 py-2 shadow-lg shadow-black/[0.05] backdrop-blur-xl sm:px-5">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('para-creators')}
          className="inline-flex min-h-[40px] items-center text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B1530] shrink-0"
          aria-label="MANSORY CO — Para Criadores"
        >
          <MansoryWordmark tone="dark" showMark />
        </button>

        {/* Zone 2: Desktop Navigation */}
        <nav
          aria-label="Navegação principal"
          className="hidden lg:flex items-center gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`rounded-full px-3.5 py-2 text-[0.84rem] whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1530] ${
                  isActive
                    ? 'bg-[#0B1530]/10 font-semibold text-[#0B1530]'
                    : 'font-medium text-[#4A4B57] hover:bg-[#F1F5FA] hover:text-[#0B1530]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Notifications, Install App, Auth / Platform CTA + Mobile Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <AppUtilityControls variant="header-desktop" />
          {!user ? (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] hover:border-[#0B1530]/30 transition-all whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5 text-[#0B1530]" />
              Entrar com Google
            </button>
          ) : (
            onOpenPlatform && (
              <button
                type="button"
                onClick={() => onOpenPlatform()}
                className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0B1530]/20 bg-[#0B1530]/10 px-4 py-1.5 text-xs font-semibold text-[#0B1530] hover:bg-[#0B1530]/15 transition-all whitespace-nowrap shrink-0"
              >
                Acessar Plataforma
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => handleSelect('fazer-parte')}
            className={`hidden sm:inline-flex min-h-[38px] items-center justify-center rounded-full px-5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1530] ${
              activeRoute === 'fazer-parte'
                ? 'bg-[#060C1E] text-white shadow-md shadow-[#0B1530]/25'
                : 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] text-white shadow-md shadow-[#0B1530]/25 hover:from-[#132652] hover:to-[#0B1530]'
            }`}
          >
            Fazer parte
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mansory-mobile-nav"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F1016] hover:border-[#0B1530] hover:text-[#0B1530] lg:hidden focus-visible:outline-2 focus-visible:outline-[#0B1530]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <nav
          id="mansory-mobile-nav"
          aria-label="Navegação mobile"
          className="mx-auto mt-2 max-w-6xl rounded-3xl border border-black/[0.08] bg-white/95 p-5 shadow-xl shadow-black/10 backdrop-blur-xl lg:hidden"
        >
          <div className="flex flex-col divide-y divide-[#F1F5FA]">
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`flex min-h-[46px] items-center justify-between text-left text-base transition-colors ${
                    isActive
                      ? 'font-semibold text-[#0B1530]'
                      : 'font-medium text-[#0F1016] hover:text-[#132652]'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="text-xs font-semibold text-[#0B1530]">Atual</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => handleSelect('fazer-parte')}
              className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-3 text-sm font-bold text-white shadow-md shadow-[#0B1530]/25 hover:from-[#132652] hover:to-[#0B1530] transition-all"
            >
              Fazer parte
            </button>
            {!user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  signInWithGoogle();
                }}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F1F5FA] px-5 py-3 text-sm font-semibold text-[#0F1016] hover:bg-[#E2E8F0] transition-colors"
              >
                <LogIn className="h-4 w-4 text-[#0B1530]" />
                Entrar com Google
              </button>
            ) : (
              onOpenPlatform && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenPlatform();
                  }}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#060C1E] px-5 py-3 text-sm font-semibold text-white hover:bg-[#132652] transition-colors"
                >
                  Acessar Plataforma
                </button>
              )
            )}
            <AppUtilityControls variant="header-mobile" />
          </div>
        </nav>
      )}
    </header>
  );
}
