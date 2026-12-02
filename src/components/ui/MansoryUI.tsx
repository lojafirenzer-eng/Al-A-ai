import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  LogIn,
  LogOut,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { AppUtilityControls } from '../pwa/PWAAndNotificationsControls.tsx';

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  mobilePrimary?: boolean;
}

export interface SidebarAccountMenuConfig {
  displayName: string;
  email?: string;
  isAuthenticated: boolean;
  onBackToSite: () => void;
  onSignIn?: () => void;
  onLogout?: () => void;
}

interface MansoryAppShellProps {
  profileLabel: string;
  profileSubtitle?: string;
  navGroups: NavGroup[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  sidebarFooter?: React.ReactNode;
  headerRight?: React.ReactNode;
  banner?: React.ReactNode;
  hasTopBar?: boolean;
  hideSubHeader?: boolean;
  accountMenu?: SidebarAccountMenuConfig;
  children: React.ReactNode;
}

/**
 * Standardized button hierarchy tokens (Principal / Secundária / Contextual / Destrutiva)
 */
const BTN_BASE =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-[0.85rem] font-semibold whitespace-nowrap shrink-0 transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45';

export const BTN_PRIMARY = `${BTN_BASE} bg-brand text-white shadow-sm hover:bg-brand-strong`;

export const BTN_SECONDARY = `${BTN_BASE} border border-line-strong bg-surface text-ink hover:bg-subtle`;

export const BTN_CONTEXTUAL = `${BTN_BASE} min-h-9 bg-ink text-white hover:bg-ink-soft`;

export const BTN_DESTRUCTIVE = `${BTN_BASE} border border-danger/25 bg-danger-soft text-danger hover:bg-danger hover:text-white`;

export function MansoryAppShell({
  profileLabel,
  profileSubtitle,
  navGroups,
  activeTab,
  onSelectTab,
  sidebarFooter,
  headerRight,
  banner,
  hasTopBar = true,
  hideSubHeader = false,
  accountMenu,
  children,
}: MansoryAppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);

  const allItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);
  const activeItem = allItems.find((i) => i.id === activeTab) || allItems[0];

  const primaryMobileItems = useMemo(() => {
    const flagged = allItems.filter((i) => i.mobilePrimary);
    return (flagged.length > 0 ? flagged : allItems).slice(0, 4);
  }, [allItems]);

  const secondaryMobileItems = useMemo(() => {
    const primaryIds = new Set(primaryMobileItems.map((i) => i.id));
    return allItems.filter((i) => !primaryIds.has(i.id));
  }, [allItems, primaryMobileItems]);

  const activeInMore = secondaryMobileItems.some((i) => i.id === activeTab);

  function handleSelect(id: string) {
    onSelectTab(id);
    setMoreSheetOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div
      className={`flex w-full bg-canvas text-ink ${
        hasTopBar ? 'min-h-[calc(100vh-3.5rem)]' : 'min-h-screen'
      }`}
    >
      {/* Desktop Collapsible Sidebar (lg+) */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 border-r border-line bg-white transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <div className="relative border-b border-line px-3 py-3">
          <div className="flex items-center justify-between gap-1.5">
            {accountMenu ? (
              <button
                type="button"
                onClick={() => setAccountDropdownOpen((open) => !open)}
                aria-expanded={accountDropdownOpen}
                aria-label="Menu da conta"
                title={collapsed ? `${accountMenu.displayName} · Menu da conta` : undefined}
                className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-subtle ${
                  collapsed ? 'justify-center px-0' : ''
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                  {accountMenu.displayName.trim().charAt(0).toUpperCase() || (
                    <User className="h-3.5 w-3.5" />
                  )}
                </span>
                {!collapsed && (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold tracking-tight text-ink">
                        {profileLabel}
                      </p>
                      <p className="truncate text-[11px] text-faint">
                        {profileSubtitle || accountMenu.displayName}
                      </p>
                    </div>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-faint transition-transform ${
                        accountDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </>
                )}
              </button>
            ) : (
              !collapsed && (
                <div className="min-w-0 px-0.5">
                  <p className="truncate text-xs font-bold tracking-tight text-ink">
                    {profileLabel}
                  </p>
                  {profileSubtitle && (
                    <p className="truncate text-[11px] text-faint">{profileSubtitle}</p>
                  )}
                </div>
              )
            )}
            <button
              type="button"
              onClick={() => {
                setCollapsed((c) => !c);
                setAccountDropdownOpen(false);
              }}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-faint hover:bg-subtle hover:text-ink transition-colors"
              title={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
              aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Discreet Account Dropdown Popover */}
          {accountMenu && accountDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                aria-hidden="true"
                onClick={() => setAccountDropdownOpen(false)}
              />
              <div className="absolute left-3 right-3 top-[calc(100%+4px)] z-40 min-w-[216px] rounded-2xl border border-line bg-white p-2 shadow-xl shadow-black/10">
                <div className="border-b border-line px-2.5 py-2">
                  <p className="truncate text-xs font-bold text-ink">
                    {accountMenu.displayName}
                  </p>
                  {accountMenu.email && (
                    <p className="truncate text-[11px] text-faint">{accountMenu.email}</p>
                  )}
                </div>
                <div className="mt-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountDropdownOpen(false);
                      accountMenu.onBackToSite();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-muted hover:bg-subtle hover:text-ink transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-faint" />
                    Voltar ao site institucional
                  </button>
                  {accountMenu.isAuthenticated && accountMenu.onLogout ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountDropdownOpen(false);
                        accountMenu.onLogout?.();
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-brand-strong hover:bg-subtle transition-colors"
                    >
                      <LogOut className="h-3.5 w-3.5 shrink-0" />
                      Sair da conta
                    </button>
                  ) : (
                    accountMenu.onSignIn && (
                      <button
                        type="button"
                        onClick={() => {
                          setAccountDropdownOpen(false);
                          accountMenu.onSignIn?.();
                        }}
                        className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-brand-strong hover:bg-subtle transition-colors"
                      >
                        <LogIn className="h-3.5 w-3.5 shrink-0" />
                        Entrar com Google
                      </button>
                    )
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="mb-1.5 px-2.5 text-xs font-medium text-faint">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === activeTab;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex w-full min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[0.875rem] transition-colors ${
                        active
                          ? 'bg-brand-soft font-semibold text-brand-ink'
                          : 'font-medium text-muted hover:bg-subtle hover:text-ink'
                      } ${collapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${
                          active ? 'text-brand' : 'text-faint group-hover:text-ink'
                        }`}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span
                              className={`min-w-5 rounded-full px-1.5 text-center text-[0.7rem] font-semibold leading-5 tabular-nums ${
                                active ? 'bg-brand text-white' : 'bg-subtle text-muted'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-line px-2.5 py-2.5">
          <AppUtilityControls variant={collapsed ? 'sidebar-collapsed' : 'sidebar'} />
        </div>

        {!collapsed && sidebarFooter && (
          <div className="border-t border-line p-3">{sidebarFooter}</div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Contextual Sub-header (Breadcrumb + Right Actions) */}
        {!hideSubHeader && (
          <div
            className={`sticky z-20 flex min-h-[48px] items-center justify-between gap-3 border-b border-line bg-white/95 px-4 py-2 backdrop-blur-xl sm:px-6 ${
              hasTopBar ? 'top-14 lg:top-14' : 'top-0 lg:top-0'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2 text-xs text-faint">
              <span className="hidden sm:inline font-medium text-faint">{profileLabel}</span>
              <span className="hidden sm:inline text-line">/</span>
              <span className="truncate text-sm font-semibold text-ink">
                {activeItem?.label || profileLabel}
              </span>
            </div>
            {headerRight && <div className="flex items-center gap-2 shrink-0">{headerRight}</div>}
          </div>
        )}

        {banner && <div className="px-4 pt-4 sm:px-6">{banner}</div>}

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 sm:px-6 lg:px-8 mb-mobile-nav">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (<lg) */}
      <nav
        aria-label="Navegação principal mobile"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-line bg-white/95 backdrop-blur-md pb-safe lg:hidden"
      >
        <div className="grid grid-cols-5 items-center h-[60px]">
          {primaryMobileItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active ? 'text-brand' : 'text-faint active:text-ink'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full bg-brand px-1 text-center font-mono text-[11px] font-bold leading-4 text-white tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="max-w-full truncate text-[11px] font-semibold tracking-tight">
                  {item.shortLabel || item.label}
                </span>
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-brand" />
                )}
              </button>
            );
          })}

          {/* 5th slot: "Mais" opens full categorized drawer */}
          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className={`relative flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
              activeInMore || moreSheetOpen ? 'text-brand' : 'text-faint'
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span className="text-[11px] font-semibold tracking-tight">Mais</span>
            {activeInMore && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-brand" />
            )}
          </button>
        </div>
      </nav>

      {/* Mobile "Mais" Bottom Sheet */}
      {moreSheetOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
          <div
            className="absolute inset-0 bg-ink/60 backdrop-blur-[2px]"
            aria-hidden="true"
            onClick={() => setMoreSheetOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mais opções"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setMoreSheetOpen(false);
            }}
            className="relative z-10 max-h-[84vh] w-full overflow-hidden rounded-t-2xl bg-surface shadow-xl pb-safe"
          >
            <div className="flex flex-col items-center pt-2.5 pb-2 border-b border-line">
              <div className="h-1 w-10 rounded-full bg-line" />
              <div className="mt-2 flex w-full items-center justify-between px-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{profileLabel}</p>
                  {profileSubtitle && (
                    <p className="truncate text-xs text-faint">{profileSubtitle}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(false)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-faint hover:bg-subtle"
                  aria-label="Fechar menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {accountMenu && (
                <div className="mt-2 flex w-full flex-wrap items-center gap-2 px-4 pb-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreSheetOpen(false);
                      accountMenu.onBackToSite();
                    }}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-3 text-xs font-semibold text-ink hover:bg-subtle"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Site institucional
                  </button>
                  {accountMenu.isAuthenticated && accountMenu.onLogout ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreSheetOpen(false);
                        accountMenu.onLogout?.();
                      }}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-line bg-subtle px-3.5 text-xs font-semibold text-brand-strong hover:bg-line"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sair
                    </button>
                  ) : (
                    accountMenu.onSignIn && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreSheetOpen(false);
                          accountMenu.onSignIn?.();
                        }}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-semibold text-white hover:bg-brand-strong"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        Entrar
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            <div className="max-h-[65vh] overflow-y-auto px-4 py-3 space-y-4">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="mb-1.5 text-xs font-semibold text-faint">{group.label}</p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = item.id === activeTab;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`flex w-full min-h-[48px] items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-sm transition-colors ${
                            active
                              ? 'bg-brand-soft font-semibold text-brand-ink'
                              : 'text-muted hover:bg-subtle'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`h-5 w-5 shrink-0 ${
                                active ? 'text-brand' : 'text-faint'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span className="font-mono text-xs font-bold text-brand tabular-nums">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="pt-2 border-t border-line">
                <AppUtilityControls variant="sidebar" />
              </div>

              {sidebarFooter && (
                <div className="pt-2 border-t border-line">{sidebarFooter}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  primaryAction,
  secondaryAction,
}: {
  title: string;
  description?: string;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[1.6rem] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[1.85rem] text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-2xl text-[0.95rem] leading-relaxed text-muted text-pretty">{description}</p>
        )}
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {secondaryAction}
          {primaryAction}
        </div>
      )}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  tone = 'default',
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'red';
  onClick?: () => void;
}) {
  // Cor no número só quando ela significa algo (ok, atenção, problema); o resto fica neutro.
  const valueTone =
    tone === 'emerald'
      ? 'text-success'
      : tone === 'amber'
      ? 'text-warning'
      : tone === 'red'
      ? 'text-danger'
      : 'text-ink';

  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`group flex w-full flex-col rounded-xl border border-line bg-surface px-5 py-4 text-left transition-colors ${
        onClick ? 'cursor-pointer hover:border-line-strong hover:bg-subtle/50' : ''
      }`}
    >
      <p className="text-[0.8rem] font-medium text-muted">{label}</p>
      <p className={`mt-2 text-[1.75rem] font-semibold leading-none tracking-[-0.02em] tabular-nums ${valueTone}`}>
        {value}
      </p>
      {hint && <p className="mt-2 text-xs leading-snug text-faint line-clamp-2">{hint}</p>}
    </Wrapper>
  );
}

export function StatusText({
  tone,
  label,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  label: string;
}) {
  const styles =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
      ? 'text-warning'
      : tone === 'danger'
      ? 'text-danger'
      : 'text-muted';

  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
      ? Clock
      : tone === 'danger'
      ? XCircle
      : AlertCircle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${styles}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
      <p className="text-[0.95rem] font-semibold text-ink">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => React.ReactNode;
}

export interface DataTableFilterOption {
  id: string;
  label: string;
  count?: number;
}

interface DataTableProps<T> {
  rows: T[];
  rowKey: (row: T) => string;
  columns: DataTableColumn<T>[];
  renderMobileCard: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  searchPlaceholder?: string;
  searchPredicate?: (row: T, query: string) => boolean;
  filters?: DataTableFilterOption[];
  activeFilter?: string;
  onFilterChange?: (id: string) => void;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  loading?: boolean;
  toolbarRight?: React.ReactNode;
}

export function DataTable<T>({
  rows,
  rowKey,
  columns,
  renderMobileCard,
  onRowClick,
  searchPlaceholder = 'Buscar...',
  searchPredicate,
  filters,
  activeFilter,
  onFilterChange,
  pageSize = 8,
  emptyTitle = 'Nenhum registro encontrado',
  emptyDescription = 'Ajuste os filtros ou aguarde novos registros aparecerem aqui.',
  emptyAction,
  loading = false,
  toolbarRight,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !searchPredicate) return rows;
    return rows.filter((r) => searchPredicate(r, q));
  }, [rows, query, searchPredicate]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  return (
    <div className="space-y-3">
      {/* Toolbar: Search + Segmented Filters */}
      {(searchPredicate || (filters && filters.length > 0) || toolbarRight) && (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center flex-1 min-w-0">
            {searchPredicate && (
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder || 'Buscar'}
                  className="w-full min-h-10 rounded-lg border border-line-strong bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-faint focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15 transition-colors"
                />
              </div>
            )}

            {filters && filters.length > 0 && onFilterChange && (
              <div className="flex items-center gap-0.5 overflow-x-auto rounded-lg border border-line bg-subtle p-0.5">
                {filters.map((f) => {
                  const active = activeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        onFilterChange(f.id);
                        setPage(1);
                      }}
                      aria-pressed={active}
                      className={`min-h-8 rounded-md px-3 text-[0.8rem] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-surface text-ink shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {f.label}
                      {typeof f.count === 'number' && (
                        <span
                          className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                            active ? 'text-brand' : 'text-faint'
                          }`}
                        >
                          {f.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {toolbarRight && <div className="shrink-0">{toolbarRight}</div>}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-line bg-surface p-4 space-y-3" aria-busy="true" aria-label="Carregando">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-11 w-full animate-pulse rounded-lg bg-subtle" />
          ))}
        </div>
      ) : paginatedRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <>
          {/* Desktop Table (md+) */}
          <div className="hidden md:block overflow-hidden rounded-xl border border-line bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[0.85rem]">
                <thead>
                  <tr className="border-b border-line bg-subtle/70 text-[0.75rem] text-muted">
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        scope="col"
                        className={`px-4 py-2.5 font-semibold whitespace-nowrap ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {col.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {paginatedRows.map((row) => (
                    <tr
                      key={rowKey(row)}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      onKeyDown={
                        onRowClick
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onRowClick(row);
                              }
                            }
                          : undefined
                      }
                      tabIndex={onRowClick ? 0 : undefined}
                      className={`transition-colors hover:bg-subtle/60 ${
                        onRowClick ? 'cursor-pointer focus-visible:bg-subtle focus-visible:outline-none' : ''
                      }`}
                    >
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-4 py-3 align-middle text-ink ${
                            col.align === 'right' ? 'text-right' : 'text-left'
                          }`}
                        >
                          {col.render(row)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List (<md) — zero horizontal overflow */}
          <div className="space-y-2.5 md:hidden">
            {paginatedRows.map((row) => (
              <div
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                role={onRowClick ? 'button' : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                className={`rounded-xl border border-line bg-surface p-4 ${
                  onRowClick ? 'cursor-pointer active:bg-subtle' : ''
                }`}
              >
                {renderMobileCard(row)}
              </div>
            ))}
          </div>

          {/* Pagination Footer */}
          {filteredRows.length > pageSize && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-faint">
              <span className="tabular-nums">
                Exibindo {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredRows.length)} de {filteredRows.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-full border border-line bg-white px-3.5 font-medium text-ink hover:bg-subtle disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">Anterior</span>
                </button>
                <span className="px-2 font-mono font-semibold text-ink tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-full border border-line bg-white px-3.5 font-medium text-ink hover:bg-subtle disabled:opacity-40"
                >
                  <span className="hidden sm:inline">Próxima</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Fecha com Esc e trava a rolagem da página enquanto um painel/diálogo está aberto. */
function useOverlay(open: boolean, onClose: () => void) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
}

export function DetailDrawer({
  open,
  title,
  subtitle,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const titleId = React.useId();
  useOverlay(open, onClose);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:flex-row md:justify-end">
      <div className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />

      {/* Celular: folha de baixo para cima · Desktop: painel à direita */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface shadow-xl md:h-full md:max-h-none md:max-w-xl md:rounded-none md:border-l md:border-line"
      >
        <div className="flex justify-center pt-2.5 md:hidden" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-line-strong" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[1.05rem] font-semibold text-ink truncate">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[0.8rem] text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="-mr-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-faint hover:bg-subtle hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">{children}</div>

        {footer && <div className="border-t border-line bg-subtle/60 px-6 py-3.5 pb-safe">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'emerald',
  loading = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'emerald' | 'danger' | 'dark';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  const titleId = React.useId();
  const descId = React.useId();
  useOverlay(open && !loading, onCancel);
  if (!open) return null;

  const confirmStyle =
    tone === 'danger'
      ? `${BTN_BASE} min-h-11 bg-danger text-white hover:bg-danger/90`
      : tone === 'dark'
      ? `${BTN_BASE} min-h-11 bg-ink text-white hover:bg-ink-soft`
      : `${BTN_BASE} min-h-11 bg-brand text-white hover:bg-brand-strong`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-[2px]" onClick={loading ? undefined : onCancel} aria-hidden="true" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="relative z-10 w-full rounded-t-2xl bg-surface p-6 shadow-xl pb-safe sm:max-w-md sm:rounded-2xl"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong sm:hidden" aria-hidden="true" />
        <h3 id={titleId} className="text-[1.05rem] font-semibold text-ink">{title}</h3>
        <p id={descId} className="mt-1.5 text-sm leading-relaxed text-muted">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" disabled={loading} onClick={onCancel} autoFocus className={`${BTN_BASE} min-h-11 border border-line-strong bg-surface text-ink hover:bg-subtle`}>
            {cancelLabel}
          </button>
          <button type="button" disabled={loading} onClick={onConfirm} className={confirmStyle} aria-busy={loading}>
            {loading ? 'Processando…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface OperationalStep {
  id: string;
  number: number;
  title: string;
  done: boolean;
  actionLabel: string;
  onAction: () => void;
}

export function StepChecklist({
  title,
  steps,
}: {
  title: string;
  steps: OperationalStep[];
}) {
  const completed = steps.filter((s) => s.done).length;
  const nextStep = steps.find((s) => !s.done);

  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-ink">{title}</p>
          <p className="mt-0.5 text-xs text-faint tabular-nums">
            {completed} de {steps.length} etapas concluídas
          </p>
        </div>
        {nextStep && (
          <button
            type="button"
            onClick={nextStep.onAction}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-brand/25 hover:bg-brand-strong transition-all whitespace-nowrap shrink-0"
          >
            Próxima etapa: {nextStep.actionLabel}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((step) => {
          const isNext = nextStep?.id === step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={step.onAction}
              className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                step.done
                  ? 'border-line bg-subtle text-brand-strong'
                  : isNext
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-white text-muted hover:bg-subtle'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                  step.done
                    ? 'bg-brand text-white'
                    : isNext
                    ? 'bg-white text-brand-strong'
                    : 'bg-line text-brand-strong'
                }`}
              >
                {step.done ? '✓' : step.number}
              </span>
              <span className="truncate font-medium">{step.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}



export interface ConsolidatedStatusNoticeProps {
  tone: 'emerald' | 'warning' | 'neutral';
  statusLabel: string;
  title: string;
  description?: string;
  completedItems?: string[];
  pendingItems?: string[];
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
}

/**
 * Single consolidated notice block per screen (replaces stacked onboarding/login/triage banners)
 */
export function ConsolidatedStatusNotice({
  tone,
  statusLabel,
  title,
  description,
  completedItems,
  pendingItems,
  actionLabel,
  onAction,
  actionDisabled = false,
}: ConsolidatedStatusNoticeProps) {
  const containerStyles =
    tone === 'warning'
      ? 'border-warning/25 bg-warning-soft'
      : tone === 'emerald'
      ? 'border-success/20 bg-success-soft'
      : 'border-line bg-surface';

  const labelColor =
    tone === 'warning'
      ? 'text-warning'
      : tone === 'emerald'
      ? 'text-success'
      : 'text-faint';

  const Icon = tone === 'warning' ? Clock : tone === 'emerald' ? CheckCircle2 : AlertCircle;

  return (
    <div className={`mb-5 rounded-xl border px-5 py-4 ${containerStyles}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${labelColor}`} aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className={`text-xs font-semibold ${labelColor}`}>
              {statusLabel}
            </p>
            <p className="text-sm font-semibold text-ink">{title}</p>
            {description && <p className="text-xs text-muted leading-relaxed">{description}</p>}

            {((completedItems && completedItems.length > 0) ||
              (pendingItems && pendingItems.length > 0)) && (
              <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                {completedItems && completedItems.length > 0 && (
                  <span className="text-success">
                    <strong>Concluído:</strong> {completedItems.join(' · ')}
                  </span>
                )}
                {pendingItems && pendingItems.length > 0 && (
                  <span className="text-ink">
                    <strong>Pendente:</strong> {pendingItems.join(' · ')}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {actionLabel && onAction && (
          <button
            type="button"
            disabled={actionDisabled}
            onClick={onAction}
            className={BTN_PRIMARY}
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

