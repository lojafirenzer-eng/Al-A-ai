import { useState } from 'react';
import { LogIn, Menu, X } from 'lucide-react';
import { InstitutionalRoute } from './mansoryData.ts';
import { MansoryWordmark } from './MansoryMark.tsx';
import { useFirebaseAuth } from '../../state/FirebaseAuthContext.tsx';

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
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('para-creators')}
          className="inline-flex min-h-[40px] items-center text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 shrink-0"
          aria-label="MANSORY CO — Para Criadores"
        >
          <MansoryWordmark tone="dark" />
        </button>

        {/* Zone 2: Desktop Navigation */}
        <nav
          aria-label="Navegação principal"
          className="hidden lg:flex items-center gap-6 xl:gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`group relative py-2 text-[0.875rem] whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
                  isActive
                    ? 'font-semibold text-emerald-700'
                    : 'font-medium text-gray-800 hover:text-emerald-700'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0.5 left-0 h-[2px] bg-emerald-600 transition-all duration-200 ${
                    isActive ? 'w-full' : 'w-0 group-hover:w-full'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Direct Auth / Platform CTA + Mobile Toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          {!user ? (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="hidden md:inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5 text-emerald-700" />
              Entrar com Google
            </button>
          ) : (
            onOpenPlatform && (
              <button
                type="button"
                onClick={() => onOpenPlatform('creator')}
                className="hidden md:inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
              >
                Acessar Plataforma
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => handleSelect('fazer-parte')}
            className={`hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
              activeRoute === 'fazer-parte'
                ? 'bg-emerald-700 text-white'
                : 'bg-gray-900 text-white hover:bg-emerald-700'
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
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-900 hover:border-emerald-600 hover:text-emerald-700 lg:hidden focus-visible:outline-2 focus-visible:outline-emerald-600"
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
          className="border-t border-gray-200 bg-white px-4 pb-6 pt-3 lg:hidden"
        >
          <div className="flex flex-col divide-y divide-gray-100">
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`flex min-h-[46px] items-center justify-between text-left text-base transition-colors ${
                    isActive
                      ? 'font-semibold text-emerald-700'
                      : 'font-medium text-gray-900 hover:text-emerald-700'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="text-xs font-semibold text-emerald-700">Atual</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => handleSelect('fazer-parte')}
              className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 transition-colors"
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
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-5 py-3 text-sm font-semibold text-gray-900 hover:bg-gray-100 transition-colors"
              >
                <LogIn className="h-4 w-4 text-emerald-700" />
                Entrar com Google
              </button>
            ) : (
              onOpenPlatform && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenPlatform('creator');
                  }}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-lg border border-gray-900 bg-gray-900 px-5 py-3 text-sm font-semibold text-white hover:bg-gray-800 transition-colors"
                >
                  Acessar Plataforma
                </button>
              )
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
