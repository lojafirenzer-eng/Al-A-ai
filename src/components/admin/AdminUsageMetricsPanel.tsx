import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { KpiCard } from '../ui/MansoryUI.tsx';
import { fetchUsageMetrics, type UsageMetrics } from '../../lib/analytics.ts';
import { formatDateTimeBR } from '../../lib/format.ts';

/**
 * Real platform usage (Firestore userActivity). Definitions in docs/ANALYTICS.md.
 * Loaded on demand (count() aggregations) — no real-time listener, to control cost.
 */
export function AdminUsageMetricsPanel() {
  const [metrics, setMetrics] = useState<UsageMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setMetrics(await fetchUsageMetrics());
    } catch {
      setError(
        'Não foi possível carregar as métricas de uso. Verifique se as regras do Firestore com "userActivity" já foram publicadas.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const pct = (part: number, total: number) =>
    total > 0 ? `${Math.round((part / total) * 100)}% do total` : '—';

  return (
    <section aria-labelledby="usage-metrics-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="usage-metrics-title" className="text-sm font-bold text-[#111111]">
            Uso real da plataforma
          </h3>
          <p className="text-xs text-[#6E7080]">
            Usuários logados contados a partir da implantação do tracking. Modo Teste não é contado.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#EEDCFA] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] hover:bg-[#F8F2FC] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          {loading ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {error}
        </p>
      )}

      {!metrics && loading && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[84px] animate-pulse rounded-2xl border border-[#EEDCFA] bg-[#F8F2FC]/60" />
          ))}
        </div>
      )}

      {metrics && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Ativos hoje (DAU)" value={metrics.dau} hint={pct(metrics.dau, metrics.totalUsers)} />
            <KpiCard label="Ativos 7 dias (WAU)" value={metrics.wau} hint={pct(metrics.wau, metrics.totalUsers)} />
            <KpiCard label="Ativos 30 dias (MAU)" value={metrics.mau} hint={pct(metrics.mau, metrics.totalUsers)} />
            <KpiCard label="Usuários rastreados" value={metrics.totalUsers} hint="Já acessaram logados" />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Novos em 7 dias" value={metrics.newLast7d} tone="emerald" />
            <KpiCard label="Novos em 30 dias" value={metrics.newLast30d} tone="emerald" />
            <KpiCard
              label="Só 1 sessão"
              value={metrics.singleSessionUsers}
              hint="Entraram uma vez e não voltaram (inclui os de hoje)"
              tone="amber"
            />
            <KpiCard
              label="Inativos há +30 dias"
              value={Math.max(0, metrics.totalUsers - metrics.mau)}
              tone="amber"
            />
          </div>
          <p className="text-[11px] text-[#6E7080]">
            Atualizado em {formatDateTimeBR(metrics.computedAt.toISOString())}. DAU usa o início do dia no
            fuso do seu navegador.
          </p>
        </>
      )}
    </section>
  );
}
