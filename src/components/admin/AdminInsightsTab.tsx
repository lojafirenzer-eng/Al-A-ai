import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { PageHeader } from '../ui/MansoryUI.tsx';
import { AdminUsageMetricsPanel } from './AdminUsageMetricsPanel.tsx';
import { useFirebaseAuth } from '../../state/FirebaseAuthContext.tsx';
import {
  fetchRecentEvents,
  rankEntities,
  RECENT_EVENTS_CAP,
  usersPerEvent,
  type RecentEvent,
} from '../../lib/analytics.ts';

const FEATURE_LABELS: Record<string, string> = {
  session_started: 'Abriram a plataforma',
  dashboard_viewed: 'Abriram um painel',
  product_viewed: 'Viram roteiros de um produto',
  search_performed: 'Usaram a busca de produtos',
  filter_applied: 'Usaram filtros',
  tiktok_link_clicked: 'Abriram uma loja no TikTok Shop',
  video_submitted: 'Enviaram vídeo',
  login_success: 'Fizeram login',
};

function Bar({ label, value, max, hint }: { label: string; value: number; max: number; hint?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <li className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="truncate text-[#111111]">{label}</span>
        <span className="shrink-0 font-mono tabular-nums text-[#4A4B57]">
          {value}
          {hint ? <span className="text-[#6E7080]"> · {hint}</span> : null}
        </span>
      </div>
      <div className="h-2 rounded-full bg-[#F3E8FB]" aria-hidden="true">
        <div className="h-2 rounded-full bg-[#A82BEF]" style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#EEDCFA] bg-white p-4">
      <h3 className="text-sm font-bold text-[#111111]">{title}</h3>
      <p className="mb-3 text-xs text-[#6E7080]">{subtitle}</p>
      {children}
    </section>
  );
}

const Empty = () => (
  <p className="text-xs text-[#6E7080]">Ainda não há dados no período. Eles aparecem conforme os usuários navegam.</p>
);

/**
 * Admin intelligence: what users actually do. All numbers come from real
 * Firestore data (analyticsEvents, creators, videos). Definitions: docs/ANALYTICS.md.
 */
export function AdminInsightsTab() {
  const { production } = useFirebaseAuth();
  const [days, setDays] = useState(30);
  const [events, setEvents] = useState<RecentEvent[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function load(windowDays = days) {
    setLoading(true);
    setError('');
    try {
      const res = await fetchRecentEvents(windowDays);
      setEvents(res.events);
      setTruncated(res.truncated);
    } catch {
      setError('Não foi possível carregar os eventos. Verifique se as regras do Firestore foram publicadas.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(days);
  }, [days]);

  const productName = (id: string) => production.products.find((p) => p.id === id)?.name || `Produto ${id}`;
  const storeName = (id: string) => production.stores.find((s) => s.id === id)?.name || `Loja ${id}`;

  const topProducts = useMemo(() => rankEntities(events, 'product_viewed'), [events]);
  const topStores = useMemo(() => rankEntities(events, 'tiktok_link_clicked'), [events]);
  const adoption = useMemo(() => usersPerEvent(events), [events]);
  const activeUsers = adoption.session_started || 0;

  // Creator journey funnel from real profile + video records (not from events).
  const funnel = useMemo(() => {
    const creators = production.creators;
    const approved = creators.filter((c) => c.verificationStatus === 'Aprovado');
    const withVideo = new Set(production.videos.map((v) => v.creatorId));
    const withApprovedVideo = new Set(
      production.videos.filter((v) => v.status === 'aprovado').map((v) => v.creatorId)
    );
    return [
      { label: 'Cadastraram perfil de creator', value: creators.length },
      { label: 'Aprovados pela equipe', value: approved.length },
      { label: 'Enviaram ao menos 1 vídeo', value: approved.filter((c) => withVideo.has(c.id)).length },
      {
        label: 'Tiveram ao menos 1 vídeo aprovado',
        value: approved.filter((c) => withApprovedVideo.has(c.id)).length,
      },
    ];
  }, [production.creators, production.videos]);

  const ignoredFeatures = Object.keys(FEATURE_LABELS).filter(
    (k) => !['session_started', 'login_success', 'dashboard_viewed'].includes(k) && !adoption[k]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inteligência da plataforma"
        description="O que os usuários realmente fazem: uso, interesse por produtos e lojas, e onde a jornada do creator trava."
        secondaryAction={
          <div className="flex items-center gap-2">
            <label className="text-xs text-[#4A4B57]">
              <span className="sr-only">Período</span>
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="min-h-[44px] rounded-full border border-[#EEDCFA] bg-white px-3 text-xs"
              >
                <option value={7}>Últimos 7 dias</option>
                <option value={30}>Últimos 30 dias</option>
                <option value={90}>Últimos 90 dias</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => void load(days)}
              disabled={loading}
              aria-label="Atualizar"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#EEDCFA] bg-white px-4 text-xs font-semibold hover:bg-[#F8F2FC] disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        }
      />

      <AdminUsageMetricsPanel />

      {error && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {error}
        </p>
      )}
      {truncated && (
        <p role="status" className="rounded-xl border border-[#EEDCFA] bg-[#F8F2FC] px-4 py-3 text-xs text-[#4A4B57]">
          Limite de {RECENT_EVENTS_CAP.toLocaleString('pt-BR')} eventos atingido: os números abaixo refletem só os
          eventos mais recentes do período. Reduza o período para uma leitura completa.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Jornada do creator" subtitle="Dados reais de perfis e vídeos (todo o histórico).">
          <ul className="space-y-3">
            {funnel.map((f) => (
              <Bar
                key={f.label}
                label={f.label}
                value={f.value}
                max={funnel[0].value}
                hint={funnel[0].value ? `${Math.round((f.value / funnel[0].value) * 100)}%` : undefined}
              />
            ))}
          </ul>
        </Card>

        <Card
          title="Uso das funcionalidades"
          subtitle={`Usuários distintos no período · base: ${activeUsers} que abriram a plataforma.`}
        >
          {Object.keys(adoption).length === 0 ? (
            <Empty />
          ) : (
            <ul className="space-y-3">
              {Object.entries(FEATURE_LABELS)
                .filter(([k]) => k !== 'login_success')
                .map(([k, label]) => (
                  <Bar key={k} label={label} value={adoption[k] || 0} max={Math.max(activeUsers, 1)} />
                ))}
            </ul>
          )}
          {ignoredFeatures.length > 0 && Object.keys(adoption).length > 0 && (
            <p className="mt-3 text-[11px] text-[#6E7080]">
              Sem uso no período: {ignoredFeatures.map((k) => FEATURE_LABELS[k].toLowerCase()).join(', ')}.
            </p>
          )}
        </Card>

        <Card title="Produtos com mais interesse" subtitle="Creators distintos que abriram os roteiros do produto.">
          {topProducts.length === 0 ? (
            <Empty />
          ) : (
            <ul className="space-y-3">
              {topProducts.map((r) => (
                <Bar
                  key={r.entityId}
                  label={productName(r.entityId)}
                  value={r.uniqueUsers}
                  max={topProducts[0].uniqueUsers}
                  hint={`${r.total} aberturas`}
                />
              ))}
            </ul>
          )}
        </Card>

        <Card title="Lojas mais acessadas no TikTok Shop" subtitle="Creators distintos que clicaram para abrir a loja.">
          {topStores.length === 0 ? (
            <Empty />
          ) : (
            <ul className="space-y-3">
              {topStores.map((r) => (
                <Bar
                  key={r.entityId}
                  label={storeName(r.entityId)}
                  value={r.uniqueUsers}
                  max={topStores[0].uniqueUsers}
                  hint={`${r.total} cliques`}
                />
              ))}
            </ul>
          )}
        </Card>
      </div>

      <p className="text-[11px] text-[#6E7080]">
        Cliques e aberturas medem interesse, não vendas. Vendas e GMV dependem de dados do TikTok Shop e não aparecem
        aqui.
      </p>
    </div>
  );
}
