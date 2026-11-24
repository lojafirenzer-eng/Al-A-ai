import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
  XCircle,
} from 'lucide-react';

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

interface MansoryAppShellProps {
  profileLabel: string;
  profileSubtitle?: string;
  navGroups: NavGroup[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  sidebarFooter?: React.ReactNode;
  headerRight?: React.ReactNode;
  banner?: React.ReactNode;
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
  children,
}: MansoryAppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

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
    <div className="flex min-h-[calc(100vh-3.5rem)] w-full bg-[#F6F7F9] text-[#111827]">
      {/* Desktop Collapsible Sidebar (lg+) */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 border-r border-gray-200 bg-white transition-[width] duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-3.5 py-3">
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-xs font-bold tracking-tight text-gray-900">
                {profileLabel}
              </p>
              {profileSubtitle && (
                <p className="truncate text-[11px] text-gray-500">{profileSubtitle}</p>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors"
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

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold text-gray-400">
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
                      className={`group flex w-full min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
                        active
                          ? 'bg-emerald-50 font-semibold text-emerald-800'
                          : 'font-medium text-gray-600 hover:bg-gray-100/80 hover:text-gray-900'
                      } ${collapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon
                        className={`h-[18px] w-[18px] shrink-0 ${
                          active ? 'text-emerald-600' : 'text-gray-400 group-hover:text-gray-600'
                        }`}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums ${
                                active ? 'text-emerald-700' : 'text-amber-700'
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

        {!collapsed && sidebarFooter && (
          <div className="border-t border-gray-100 p-3">{sidebarFooter}</div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Contextual Sub-header (Breadcrumb + Right Actions) */}
        <div className="sticky top-14 z-20 flex min-h-[48px] items-center justify-between gap-3 border-b border-gray-200 bg-white/95 px-4 py-2 backdrop-blur sm:px-6 lg:top-14">
          <div className="flex min-w-0 items-center gap-2 text-xs text-gray-500">
            <span className="hidden sm:inline font-medium text-gray-500">{profileLabel}</span>
            <span className="hidden sm:inline text-gray-300">/</span>
            <span className="truncate text-sm font-semibold text-gray-900">
              {activeItem?.label || profileLabel}
            </span>
          </div>
          {headerRight && <div className="flex items-center gap-2 shrink-0">{headerRight}</div>}
        </div>

        {banner && <div className="px-4 pt-4 sm:px-6">{banner}</div>}

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 sm:px-6 lg:px-8 mb-mobile-nav">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (<lg) */}
      <nav
        aria-label="Navegação principal mobile"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden"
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
                  active ? 'text-emerald-700' : 'text-gray-500 active:text-gray-900'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full bg-amber-600 px-1 text-center font-mono text-[10px] font-bold leading-4 text-white tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="max-w-full truncate text-[10px] font-semibold tracking-tight">
                  {item.shortLabel || item.label}
                </span>
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-600" />
                )}
              </button>
            );
          })}

          {/* 5th slot: "Mais" opens full categorized drawer */}
          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className={`relative flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
              activeInMore || moreSheetOpen ? 'text-emerald-700' : 'text-gray-500'
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-tight">Mais</span>
            {activeInMore && (
              <span className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-600" />
            )}
          </button>
        </div>
      </nav>

      {/* Mobile "Mais" Bottom Sheet */}
      {moreSheetOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
          <div
            className="absolute inset-0 bg-gray-950/50 backdrop-blur-[1px]"
            onClick={() => setMoreSheetOpen(false)}
          />
          <div className="relative z-10 max-h-[84vh] w-full overflow-hidden rounded-t-2xl bg-white shadow-2xl pb-safe">
            <div className="flex flex-col items-center pt-2.5 pb-2 border-b border-gray-100">
              <div className="h-1 w-10 rounded-full bg-gray-300" />
              <div className="mt-2 flex w-full items-center justify-between px-4">
                <div>
                  <p className="text-sm font-bold text-gray-900">{profileLabel}</p>
                  {profileSubtitle && (
                    <p className="text-xs text-gray-500">{profileSubtitle}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(false)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-100"
                  aria-label="Fechar menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="max-h-[65vh] overflow-y-auto px-4 py-3 space-y-4">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="mb-1.5 text-xs font-semibold text-gray-400">{group.label}</p>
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
                              ? 'bg-emerald-50 font-semibold text-emerald-800'
                              : 'text-gray-700 hover:bg-gray-100'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`h-5 w-5 shrink-0 ${
                                active ? 'text-emerald-600' : 'text-gray-400'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span className="font-mono text-xs font-bold text-amber-700 tabular-nums">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {sidebarFooter && (
                <div className="pt-2 border-t border-gray-100">{sidebarFooter}</div>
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
        <h1 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-gray-600 max-w-3xl">{description}</p>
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
      ? 'text-emerald-700'
      : tone === 'amber'
      ? 'text-amber-700'
      : tone === 'red'
      ? 'text-red-700'
      : 'text-gray-900';

  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`w-full rounded-xl border border-gray-200 bg-white p-4 text-left transition-colors ${
        onClick ? 'hover:border-gray-300 hover:bg-gray-50/50 cursor-pointer min-h-[84px]' : ''
      }`}
    >
      <p className="text-xs font-medium text-gray-500 truncate">{label}</p>
      <p className={`mt-1.5 font-mono text-xl sm:text-2xl font-bold tabular-nums ${valueTone}`}>
        {value}
      </p>
      {hint && <p className="mt-1 text-[11px] text-gray-500 truncate">{hint}</p>}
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
      ? 'text-emerald-700'
      : tone === 'warning'
      ? 'text-amber-700'
      : tone === 'danger'
      ? 'text-red-700'
      : 'text-gray-600';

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
    <div className="rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs text-gray-500">{description}</p>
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
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full min-h-[44px] rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            )}

            {filters && filters.length > 0 && onFilterChange && (
              <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-gray-100/80 p-1">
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
                      className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-white text-gray-900 shadow-xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {f.label}
                      {typeof f.count === 'number' && (
                        <span className="ml-1.5 font-mono text-[11px] text-gray-400 tabular-nums">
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
        <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-11 w-full animate-pulse rounded-lg bg-gray-100" />
          ))}
        </div>
      ) : paginatedRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <>
          {/* Desktop Table (md+) */}
          <div className="hidden md:block overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50/80 text-gray-500">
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
                <tbody className="divide-y divide-gray-100">
                  {paginatedRows.map((row) => (
                    <tr
                      key={rowKey(row)}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      className={`transition-colors hover:bg-gray-50/70 ${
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
                className={`rounded-xl border border-gray-200 bg-white p-4 ${
                  onRowClick ? 'cursor-pointer active:bg-gray-50' : ''
                }`}
              >
                {renderMobileCard(row)}
              </div>
            ))}
          </div>

          {/* Pagination Footer */}
          {filteredRows.length > pageSize && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-gray-500">
              <span className="tabular-nums">
                Exibindo {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredRows.length)} de {filteredRows.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg border border-gray-200 bg-white px-3 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">Anterior</span>
                </button>
                <span className="px-2 font-mono font-semibold text-gray-700 tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg border border-gray-200 bg-white px-3 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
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
        className="absolute inset-0 bg-gray-950/50 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Mobile Bottom Sheet / Desktop Right Slide-Over */}
      <div className="relative z-10 flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl md:h-full md:max-h-none md:max-w-lg md:rounded-none md:border-l md:border-gray-200">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-gray-300" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-gray-900 truncate">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-100 hover:text-gray-900"
            aria-label="Fechar detalhes"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">{children}</div>

        {footer && (
          <div className="border-t border-gray-200 bg-gray-50 px-5 py-3.5 pb-safe">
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
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : tone === 'dark'
      ? 'bg-gray-900 hover:bg-gray-800 text-white'
      : 'bg-emerald-600 hover:bg-emerald-700 text-white';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-gray-950/55 backdrop-blur-[1px]"
        onClick={onCancel}
      />
      <div className="relative z-10 w-full rounded-t-2xl bg-white p-5 shadow-2xl pb-safe sm:max-w-md sm:rounded-2xl sm:p-6">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-300 sm:hidden" />
        <h3 className="text-base font-bold text-gray-900">{title}</h3>
        <p className="mt-1.5 text-sm text-gray-600">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[46px] rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`min-h-[46px] rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${confirmStyle}`}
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
    <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-gray-900">{title}</p>
          <p className="mt-0.5 text-xs text-gray-500 tabular-nums">
            {completed} de {steps.length} etapas concluídas
          </p>
        </div>
        {nextStep && (
          <button
            type="button"
            onClick={nextStep.onAction}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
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
              className={`flex min-h-[48px] items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                step.done
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                  : isNext
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'border-gray-200 bg-gray-50/70 text-gray-600 hover:bg-gray-100'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                  step.done
                    ? 'bg-emerald-600 text-white'
                    : isNext
                    ? 'bg-emerald-500 text-white'
                    : 'bg-gray-200 text-gray-600'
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
  'inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const BTN_SECONDARY =
  'inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const BTN_CONTEXTUAL =
  'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const BTN_DESTRUCTIVE =
  'inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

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
      ? 'border-amber-200 bg-amber-50/75'
      : tone === 'emerald'
      ? 'border-emerald-200 bg-emerald-50/60'
      : 'border-gray-200 bg-white';

  const labelColor =
    tone === 'warning'
      ? 'text-amber-800'
      : tone === 'emerald'
      ? 'text-emerald-800'
      : 'text-gray-600';

  const Icon = tone === 'warning' ? Clock : tone === 'emerald' ? CheckCircle2 : AlertCircle;

  return (
    <div className={`mb-5 rounded-xl border p-4 ${containerStyles}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${labelColor}`} aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className={`text-[11px] font-bold uppercase tracking-wide ${labelColor}`}>
              {statusLabel}
            </p>
            <p className="text-sm font-semibold text-gray-900">{title}</p>
            {description && <p className="text-xs text-gray-600 leading-relaxed">{description}</p>}

            {((completedItems && completedItems.length > 0) ||
              (pendingItems && pendingItems.length > 0)) && (
              <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                {completedItems && completedItems.length > 0 && (
                  <span className="text-emerald-800">
                    <strong>Concluído:</strong> {completedItems.join(' · ')}
                  </span>
                )}
                {pendingItems && pendingItems.length > 0 && (
                  <span className="text-amber-900">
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
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

