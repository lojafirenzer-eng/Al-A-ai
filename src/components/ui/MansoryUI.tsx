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
      className={`flex w-full bg-[#F8F2FC]/45 text-[#111111] ${
        hasTopBar ? 'min-h-[calc(100vh-3.5rem)]' : 'min-h-screen'
      }`}
    >
      {/* Desktop Collapsible Sidebar (lg+) */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 border-r border-[#EEDCFA] bg-white transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <div className="relative border-b border-[#EEDCFA] px-3 py-3">
          <div className="flex items-center justify-between gap-1.5">
            {accountMenu ? (
              <button
                type="button"
                onClick={() => setAccountDropdownOpen((open) => !open)}
                aria-expanded={accountDropdownOpen}
                aria-label="Menu da conta"
                title={collapsed ? `${accountMenu.displayName} · Menu da conta` : undefined}
                className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#F8F2FC] ${
                  collapsed ? 'justify-center px-0' : ''
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#A82BEF] text-xs font-bold text-white">
                  {accountMenu.displayName.trim().charAt(0).toUpperCase() || (
                    <User className="h-3.5 w-3.5" />
                  )}
                </span>
                {!collapsed && (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold tracking-tight text-[#111111]">
                        {profileLabel}
                      </p>
                      <p className="truncate text-[11px] text-[#6E7080]">
                        {profileSubtitle || accountMenu.displayName}
                      </p>
                    </div>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#6E7080] transition-transform ${
                        accountDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </>
                )}
              </button>
            ) : (
              !collapsed && (
                <div className="min-w-0 px-0.5">
                  <p className="truncate text-xs font-bold tracking-tight text-[#111111]">
                    {profileLabel}
                  </p>
                  {profileSubtitle && (
                    <p className="truncate text-[11px] text-[#6E7080]">{profileSubtitle}</p>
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
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#6E7080] hover:bg-[#F8F2FC] hover:text-[#111111] transition-colors"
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
                onClick={() => setAccountDropdownOpen(false)}
              />
              <div className="absolute left-3 right-3 top-[calc(100%+4px)] z-40 min-w-[216px] rounded-2xl border border-[#EEDCFA] bg-white p-2 shadow-xl shadow-black/10">
                <div className="border-b border-[#EEDCFA] px-2.5 py-2">
                  <p className="truncate text-xs font-bold text-[#111111]">
                    {accountMenu.displayName}
                  </p>
                  {accountMenu.email && (
                    <p className="truncate text-[11px] text-[#6E7080]">{accountMenu.email}</p>
                  )}
                </div>
                <div className="mt-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountDropdownOpen(false);
                      accountMenu.onBackToSite();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#4A4B57] hover:bg-[#F8F2FC] hover:text-[#111111] transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#6E7080]" />
                    Voltar ao site institucional
                  </button>
                  {accountMenu.isAuthenticated && accountMenu.onLogout ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountDropdownOpen(false);
                        accountMenu.onLogout?.();
                      }}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#70219A] hover:bg-[#F8F2FC] transition-colors"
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
                        className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#70219A] hover:bg-[#F8F2FC] transition-colors"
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
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6E7080]">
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
                      className={`group flex w-full min-h-[40px] items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors ${
                        active
                          ? 'bg-[#F8F2FC] font-semibold text-[#70219A]'
                          : 'font-medium text-[#4A4B57] hover:bg-[#F8F2FC] hover:text-[#111111]'
                      } ${collapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${
                          active ? 'text-[#A82BEF]' : 'text-[#6E7080] group-hover:text-[#111111]'
                        }`}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums ${
                                active ? 'text-[#70219A]' : 'text-[#A82BEF]'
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

        <div className="border-t border-[#EEDCFA] px-2.5 py-2.5">
          <AppUtilityControls variant={collapsed ? 'sidebar-collapsed' : 'sidebar'} />
        </div>

        {!collapsed && sidebarFooter && (
          <div className="border-t border-[#EEDCFA] p-3">{sidebarFooter}</div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Contextual Sub-header (Breadcrumb + Right Actions) */}
        {!hideSubHeader && (
          <div
            className={`sticky z-20 flex min-h-[48px] items-center justify-between gap-3 border-b border-[#EEDCFA] bg-white/95 px-4 py-2 backdrop-blur-xl sm:px-6 ${
              hasTopBar ? 'top-14 lg:top-14' : 'top-0 lg:top-0'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2 text-xs text-[#6E7080]">
              <span className="hidden sm:inline font-medium text-[#6E7080]">{profileLabel}</span>
              <span className="hidden sm:inline text-[#EEDCFA]">/</span>
              <span className="truncate text-sm font-semibold text-[#111111]">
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
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#EEDCFA] bg-white/95 backdrop-blur-md pb-safe lg:hidden"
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
                className={`relative flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active ? 'text-[#A82BEF]' : 'text-[#6E7080] active:text-[#111111]'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full bg-[#A82BEF] px-1 text-center font-mono text-[10px] font-bold leading-4 text-white tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="max-w-full truncate text-[10px] font-semibold tracking-tight">
                  {item.shortLabel || item.label}
                </span>
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#A82BEF]" />
                )}
              </button>
            );
          })}

          {/* 5th slot: "Mais" opens full categorized drawer */}
          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className={`relative flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
              activeInMore || moreSheetOpen ? 'text-[#A82BEF]' : 'text-[#6E7080]'
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-tight">Mais</span>
            {activeInMore && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#A82BEF]" />
            )}
          </button>
        </div>
      </nav>

      {/* Mobile "Mais" Bottom Sheet */}
      {moreSheetOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
          <div
            className="absolute inset-0 bg-[#111111]/60 backdrop-blur-[2px]"
            onClick={() => setMoreSheetOpen(false)}
          />
          <div className="relative z-10 max-h-[84vh] w-full overflow-hidden rounded-t-3xl bg-white shadow-2xl pb-safe">
            <div className="flex flex-col items-center pt-2.5 pb-2 border-b border-[#EEDCFA]">
              <div className="h-1 w-10 rounded-full bg-[#EEDCFA]" />
              <div className="mt-2 flex w-full items-center justify-between px-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#111111]">{profileLabel}</p>
                  {profileSubtitle && (
                    <p className="truncate text-xs text-[#6E7080]">{profileSubtitle}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(false)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#6E7080] hover:bg-[#F8F2FC]"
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
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#EEDCFA] bg-white px-3 text-xs font-semibold text-[#111111] hover:bg-[#F8F2FC]"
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
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[#EEDCFA] bg-[#F8F2FC] px-3.5 text-xs font-semibold text-[#70219A] hover:bg-[#EEDCFA]"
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
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#A82BEF] px-3.5 text-xs font-semibold text-white hover:bg-[#70219A]"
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
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#6E7080]">{group.label}</p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = item.id === activeTab;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          className={`flex w-full min-h-[48px] items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                            active
                              ? 'bg-[#F8F2FC] font-semibold text-[#70219A]'
                              : 'text-[#4A4B57] hover:bg-[#F8F2FC]'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`h-5 w-5 shrink-0 ${
                                active ? 'text-[#A82BEF]' : 'text-[#6E7080]'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span className="font-mono text-xs font-bold text-[#A82BEF] tabular-nums">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="pt-2 border-t border-[#EEDCFA]">
                <AppUtilityControls variant="sidebar" />
              </div>

              {sidebarFooter && (
                <div className="pt-2 border-t border-[#EEDCFA]">{sidebarFooter}</div>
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
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-[#111111] sm:text-2xl text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#4A4B57] max-w-3xl">{description}</p>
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
  const valueTone =
    tone === 'emerald'
      ? 'text-[#A82BEF]'
      : tone === 'amber'
      ? 'text-[#70219A]'
      : tone === 'red'
      ? 'text-[#70219A]'
      : 'text-[#111111]';

  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`w-full rounded-2xl border border-[#EEDCFA] bg-white p-4 text-left shadow-xs transition-colors ${
        onClick ? 'hover:border-[#C45BFA] hover:bg-[#F8F2FC]/60 cursor-pointer min-h-[84px]' : ''
      }`}
    >
      <p className="text-xs font-medium text-[#6E7080] truncate">{label}</p>
      <p className={`mt-1.5 font-mono text-xl sm:text-2xl font-bold tabular-nums ${valueTone}`}>
        {value}
      </p>
      {hint && <p className="mt-1 text-[11px] text-[#6E7080] truncate">{hint}</p>}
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
      ? 'text-[#A82BEF]'
      : tone === 'warning'
      ? 'text-[#70219A]'
      : tone === 'danger'
      ? 'text-[#111111]'
      : 'text-[#4A4B57]';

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
    <div className="rounded-2xl border border-[#EEDCFA] bg-white px-6 py-10 text-center">
      <p className="text-sm font-semibold text-[#111111]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs text-[#6E7080]">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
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
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7080]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full min-h-[44px] rounded-full border border-[#EEDCFA] bg-white pl-10 pr-4 text-sm text-[#111111] placeholder:text-[#6E7080] focus:border-[#A82BEF] focus:outline-none transition-colors"
                />
              </div>
            )}

            {filters && filters.length > 0 && onFilterChange && (
              <div className="flex items-center gap-1 overflow-x-auto rounded-full border border-[#EEDCFA] bg-[#F8F2FC] p-1">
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
                      className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#A82BEF] text-white shadow-xs'
                          : 'text-[#4A4B57] hover:text-[#111111]'
                      }`}
                    >
                      {f.label}
                      {typeof f.count === 'number' && (
                        <span
                          className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                            active ? 'text-[#EEDCFA]' : 'text-[#6E7080]'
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
        <div className="rounded-2xl border border-[#EEDCFA] bg-white p-4 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-11 w-full animate-pulse rounded-xl bg-[#F8F2FC]" />
          ))}
        </div>
      ) : paginatedRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <>
          {/* Desktop Table (md+) */}
          <div className="hidden md:block overflow-hidden rounded-2xl border border-[#EEDCFA] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EEDCFA] bg-[#F8F2FC]/65 text-[#6E7080]">
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        className={`px-4 py-3 font-semibold whitespace-nowrap ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {col.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEDCFA]/70">
                  {paginatedRows.map((row) => (
                    <tr
                      key={rowKey(row)}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      className={`transition-colors hover:bg-[#F8F2FC]/55 ${
                        onRowClick ? 'cursor-pointer' : ''
                      }`}
                    >
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-4 py-3 align-middle ${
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
                className={`rounded-2xl border border-[#EEDCFA] bg-white p-4 ${
                  onRowClick ? 'cursor-pointer active:bg-[#F8F2FC]' : ''
                }`}
              >
                {renderMobileCard(row)}
              </div>
            ))}
          </div>

          {/* Pagination Footer */}
          {filteredRows.length > pageSize && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#6E7080]">
              <span className="tabular-nums">
                Exibindo {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredRows.length)} de {filteredRows.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-full border border-[#EEDCFA] bg-white px-3.5 font-medium text-[#111111] hover:bg-[#F8F2FC] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">Anterior</span>
                </button>
                <span className="px-2 font-mono font-semibold text-[#111111] tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-full border border-[#EEDCFA] bg-white px-3.5 font-medium text-[#111111] hover:bg-[#F8F2FC] disabled:opacity-40"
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
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:flex-row md:justify-end">
      <div
        className="absolute inset-0 bg-[#111111]/55 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Mobile Bottom Sheet / Desktop Right Slide-Over */}
      <div className="relative z-10 flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl md:h-full md:max-h-none md:max-w-lg md:rounded-none md:border-l md:border-[#EEDCFA]">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-[#EEDCFA]" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-[#EEDCFA] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#111111] truncate">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#6E7080]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#6E7080] hover:bg-[#F8F2FC] hover:text-[#111111]"
            aria-label="Fechar detalhes"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">{children}</div>

        {footer && (
          <div className="border-t border-[#EEDCFA] bg-[#F8F2FC]/45 px-5 py-3.5 pb-safe">
            {footer}
          </div>
        )}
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
  if (!open) return null;

  const confirmStyle =
    tone === 'danger'
      ? 'bg-[#111111] hover:bg-[#70219A] text-white'
      : tone === 'dark'
      ? 'bg-[#111111] hover:bg-[#70219A] text-white'
      : 'bg-[#A82BEF] hover:bg-[#70219A] text-white shadow-sm shadow-[#A82BEF]/25';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-[#111111]/60 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div className="relative z-10 w-full rounded-t-3xl bg-white p-5 shadow-2xl pb-safe sm:max-w-md sm:rounded-3xl sm:p-6">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#EEDCFA] sm:hidden" />
        <h3 className="text-base font-bold text-[#111111]">{title}</h3>
        <p className="mt-1.5 text-sm text-[#4A4B57]">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[46px] rounded-full border border-[#EEDCFA] bg-white px-5 py-2.5 text-sm font-semibold text-[#111111] hover:bg-[#F8F2FC] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`min-h-[46px] rounded-full px-5 py-2.5 text-sm font-semibold transition-all disabled:opacity-50 ${confirmStyle}`}
          >
            {loading ? 'Processando...' : confirmLabel}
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
    <div className="rounded-2xl border border-[#EEDCFA] bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-[#111111]">{title}</p>
          <p className="mt-0.5 text-xs text-[#6E7080] tabular-nums">
            {completed} de {steps.length} etapas concluídas
          </p>
        </div>
        {nextStep && (
          <button
            type="button"
            onClick={nextStep.onAction}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-all whitespace-nowrap shrink-0"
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
                  ? 'border-[#EEDCFA] bg-[#F8F2FC] text-[#70219A]'
                  : isNext
                  ? 'border-[#A82BEF] bg-[#A82BEF] text-white'
                  : 'border-[#EEDCFA] bg-white text-[#4A4B57] hover:bg-[#F8F2FC]'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                  step.done
                    ? 'bg-[#A82BEF] text-white'
                    : isNext
                    ? 'bg-white text-[#70219A]'
                    : 'bg-[#EEDCFA] text-[#70219A]'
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

/**
 * Standardized button hierarchy tokens (Principal / Secundária / Contextual / Destrutiva)
 */
export const BTN_PRIMARY =
  'inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#A82BEF] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-all whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const BTN_SECONDARY =
  'inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#EEDCFA] bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:bg-[#F8F2FC] hover:border-[#C45BFA] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const BTN_CONTEXTUAL =
  'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#111111] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const BTN_DESTRUCTIVE =
  'inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#C45BFA] bg-[#F8F2FC] px-4 py-2 text-xs font-semibold text-[#70219A] hover:bg-[#EEDCFA] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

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
      ? 'border-[#C45BFA] bg-[#F8F2FC]'
      : tone === 'emerald'
      ? 'border-[#EEDCFA] bg-[#F8F2FC]'
      : 'border-[#EEDCFA] bg-white';

  const labelColor =
    tone === 'warning'
      ? 'text-[#70219A]'
      : tone === 'emerald'
      ? 'text-[#A82BEF]'
      : 'text-[#6E7080]';

  const Icon = tone === 'warning' ? Clock : tone === 'emerald' ? CheckCircle2 : AlertCircle;

  return (
    <div className={`mb-5 rounded-2xl border p-4 ${containerStyles}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${labelColor}`} aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className={`text-[11px] font-bold uppercase tracking-wide ${labelColor}`}>
              {statusLabel}
            </p>
            <p className="text-sm font-semibold text-[#111111]">{title}</p>
            {description && <p className="text-xs text-[#4A4B57] leading-relaxed">{description}</p>}

            {((completedItems && completedItems.length > 0) ||
              (pendingItems && pendingItems.length > 0)) && (
              <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                {completedItems && completedItems.length > 0 && (
                  <span className="text-[#70219A]">
                    <strong>Concluído:</strong> {completedItems.join(' · ')}
                  </span>
                )}
                {pendingItems && pendingItems.length > 0 && (
                  <span className="text-[#111111]">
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
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-[#A82BEF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

