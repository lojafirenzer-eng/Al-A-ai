import { useState } from 'react';
import { LogIn, Menu, X } from 'lucide-react';
import { InstitutionalRoute } from './mansoryData.ts';
import { MansoryWordmark } from './MansoryMark.tsx';
import { useAuth } from '../../state/AuthContext.tsx';
import { AppUtilityControls } from '../pwa/PWAAndNotificationsControls.tsx';

interface InstitutionalHeaderProps {
  activeRoute: InstitutionalRoute;
  onNavigate: (route: InstitutionalRoute) => void;
  onOpenPlatform?: (mode?: 'creator' | 'seller' | 'admin') => void;
  onOpenRegistration?: () => void;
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
  onOpenRegistration,
}: InstitutionalHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signInWithGoogle } = useAuth();

  const handleSelect = (route: InstitutionalRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-3 z-40 px-3 sm:px-6 lg:px-8 pt-2">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border border-line bg-white/95 px-4 py-2 shadow-lg shadow-brand-strong/[0.06] backdrop-blur-xl sm:px-5">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('para-creators')}
          className="inline-flex min-h-[40px] items-center text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand shrink-0"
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
                className={`rounded-full px-3.5 py-2 text-[0.84rem] whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  isActive
                    ? 'bg-subtle font-semibold text-brand-strong'
                    : 'font-medium text-ink/80 hover:bg-subtle hover:text-brand-strong'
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
              className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-subtle hover:border-brand-bright transition-all whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5 text-brand" />
              Entrar com Google
            </button>
          ) : (
            onOpenPlatform && (
              <button
                type="button"
                onClick={() => onOpenPlatform()}
                className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-subtle px-4 py-1.5 text-xs font-semibold text-brand-strong hover:bg-line transition-all whitespace-nowrap shrink-0"
              >
                Acessar Plataforma
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => (onOpenRegistration ? onOpenRegistration() : handleSelect('fazer-parte'))}
            className={`hidden sm:inline-flex min-h-[38px] items-center justify-center rounded-full px-5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
              activeRoute === 'fazer-parte'
                ? 'bg-brand-strong text-white shadow-md shadow-brand/25'
                : 'bg-brand text-white shadow-md shadow-brand/25 hover:bg-brand-strong'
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-ink hover:border-brand hover:text-brand-strong lg:hidden focus-visible:outline-2 focus-visible:outline-brand"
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
          className="mx-auto mt-2 max-w-6xl rounded-3xl border border-line bg-white/95 p-5 shadow-xl shadow-brand-strong/10 backdrop-blur-xl lg:hidden"
        >
          <div className="flex flex-col divide-y divide-subtle">
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`flex min-h-[46px] items-center justify-between text-left text-base transition-colors ${
                    isActive
                      ? 'font-semibold text-brand-strong'
                      : 'font-medium text-ink hover:text-brand-strong'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="text-xs font-semibold text-brand">Atual</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                if (onOpenRegistration) {
                  onOpenRegistration();
                } else {
                  handleSelect('fazer-parte');
                }
              }}
              className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-brand px-5 py-3 text-sm font-bold text-white shadow-md shadow-brand/25 hover:bg-brand-strong transition-all"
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
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-line bg-white px-5 py-3 text-sm font-semibold text-ink hover:bg-subtle transition-colors"
              >
                <LogIn className="h-4 w-4 text-brand" />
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
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-brand-strong px-5 py-3 text-sm font-semibold text-white hover:bg-brand transition-colors"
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
