import { authedFetch } from '../../lib/api.ts';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  History,
  Link2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { ExternalOperationType, ExternalTikTokOperation } from '../../state/types.ts';
import {
  DEFAULT_LOCAL_AUDIT_REPORT,
  formatTikTokStatusPtBr,
  TikTokIntegrationAuditReport,
} from '../../lib/tiktokExternal.ts';
import { formatDateTimeBR, safeHttpHref } from '../../lib/format.ts';
import { DataTable, DetailDrawer, PageHeader, StatusText } from '../ui/MansoryUI.tsx';

type MetricFilterKey =
  | 'all'
  | 'awaiting_config'
  | 'links_registered'
  | 'invites_sent'
  | 'commissions_confirmed'
  | 'samples_requested'
  | 'samples_approved'
  | 'samples_rejected'
  | 'orders_awaiting_shipment'
  | 'divergences';

const TYPE_LABELS: Record<ExternalOperationType, string> = {
  comissao: 'Comissão',
  cupom: 'Cupom Oficial',
  amostra: 'Campanha de Amostra',
  pedido_amostra: 'Pedido de Amostra',
};

function matchesMetricFilter(op: ExternalTikTokOperation, key: MetricFilterKey): boolean {
  const internal = op.internalStatus.toLowerCase();
  const external = op.externalStatusConfirmed.toLowerCase();
  switch (key) {
    case 'all':
      return true;
    case 'awaiting_config':
      return (
        internal.includes('aguardando configuração') ||
        internal.includes('rascunho') ||
        external.includes('não configurado') ||
        external.includes('não confirmado')
      );
    case 'links_registered':
      return Boolean(op.officialLink);
    case 'invites_sent':
      return (
        op.operationType === 'comissao' &&
        (internal.includes('convite enviado') || internal.includes('aguardando aceite'))
      );
    case 'commissions_confirmed':
      return (
        op.operationType === 'comissao' &&
        (internal === 'comissão confirmada' ||
          external.includes('colaboração ativa e comissão confirmada'))
      );
    case 'samples_requested':
      return op.operationType === 'pedido_amostra' && internal.includes('amostra solicitada');
    case 'samples_approved':
      return op.operationType === 'pedido_amostra' && internal.includes('amostra aprovada');
    case 'samples_rejected':
      return op.operationType === 'pedido_amostra' && internal.includes('amostra recusada');
    case 'orders_awaiting_shipment':
      return (
        op.operationType === 'pedido_amostra' && internal.includes('aguardando envio')
      );
    case 'divergences':
      return op.divergenceFlag || external.includes('divergência');
  }
}

export function AdminExternalOperationsTab() {
  const { state, adminFlagOperationDivergence } = useCreatorRewardsStore();

  const [metricFilter, setMetricFilter] = useState<MetricFilterKey>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedOp, setSelectedOp] = useState<ExternalTikTokOperation | null>(null);
  const [divergenceNote, setDivergenceNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Live Real TikTok Shop Integration Audit state
  const [auditReport, setAuditReport] = useState<TikTokIntegrationAuditReport>(
    DEFAULT_LOCAL_AUDIT_REPORT
  );
  const [auditLoading, setAuditLoading] = useState(false);

  async function loadAuditReport() {
    setAuditLoading(true);
    try {
      const resp = await authedFetch('/api/tiktok-shop/audit-status');
      if (resp.ok) {
        const data = (await resp.json()) as TikTokIntegrationAuditReport;
        if (data && data.summary) {
          setAuditReport(data);
        }
      }
    } catch {
      // Keep local fallback audit report
    } finally {
      setAuditLoading(false);
    }
  }

  useEffect(() => {
    void loadAuditReport();
  }, []);

  const ops = state.externalOperations;

  const counters = useMemo(
    () => ({
      awaiting_config: ops.filter((o) => matchesMetricFilter(o, 'awaiting_config')).length,
      links_registered: ops.filter((o) => matchesMetricFilter(o, 'links_registered')).length,
      invites_sent: ops.filter((o) => matchesMetricFilter(o, 'invites_sent')).length,
      commissions_confirmed: ops.filter((o) => matchesMetricFilter(o, 'commissions_confirmed'))
        .length,
      samples_requested: ops.filter((o) => matchesMetricFilter(o, 'samples_requested')).length,
      samples_approved: ops.filter((o) => matchesMetricFilter(o, 'samples_approved')).length,
      samples_rejected: ops.filter((o) => matchesMetricFilter(o, 'samples_rejected')).length,
      orders_awaiting_shipment: ops.filter((o) =>
        matchesMetricFilter(o, 'orders_awaiting_shipment')
      ).length,
      divergences: ops.filter((o) => matchesMetricFilter(o, 'divergences')).length,
    }),
    [ops]
  );

  const filteredOps = useMemo(() => {
    return ops.filter((op) => {
      if (typeFilter !== 'all' && op.operationType !== typeFilter) return false;
      return matchesMetricFilter(op, metricFilter);
    });
  }, [ops, typeFilter, metricFilter]);

  const liveSelectedOp = selectedOp
    ? ops.find((o) => o.id === selectedOp.id) || selectedOp
    : null;

  async function handleToggleDivergence(flag: boolean) {
    if (!liveSelectedOp) return;
    setBusy(true);
    const res = await adminFlagOperationDivergence(
      liveSelectedOp.id,
      flag,
      divergenceNote ||
        (flag
          ? 'Divergência sinalizada para o lojista verificar na conta oficial TikTok Shop.'
          : 'Divergência encerrada após verificação.')
    );
    setBusy(false);
    if (res.ok) {
      setDivergenceNote('');
    }
  }

  const metricCards: Array<{
    key: MetricFilterKey;
    label: string;
    value: number;
    tone: 'default' | 'emerald' | 'amber' | 'red';
  }> = [
    {
      key: 'awaiting_config',
      label: 'Aguardando configuração',
      value: counters.awaiting_config,
      tone: counters.awaiting_config > 0 ? 'amber' : 'default',
    },
    {
      key: 'links_registered',
      label: 'Links cadastrados',
      value: counters.links_registered,
      tone: 'default',
    },
    {
      key: 'invites_sent',
      label: 'Convites enviados',
      value: counters.invites_sent,
      tone: 'default',
    },
    {
      key: 'commissions_confirmed',
      label: 'Comissões confirmadas',
      value: counters.commissions_confirmed,
      tone: 'emerald',
    },
    {
      key: 'samples_requested',
      label: 'Amostras solicitadas',
      value: counters.samples_requested,
      tone: 'default',
    },
    {
      key: 'samples_approved',
      label: 'Amostras aprovadas',
      value: counters.samples_approved,
      tone: 'emerald',
    },
    {
      key: 'samples_rejected',
      label: 'Amostras recusadas',
      value: counters.samples_rejected,
      tone: 'default',
    },
    {
      key: 'orders_awaiting_shipment',
      label: 'Pedidos aguardando envio',
      value: counters.orders_awaiting_shipment,
      tone: counters.orders_awaiting_shipment > 0 ? 'amber' : 'default',
    },
    {
      key: 'divergences',
      label: 'Divergências Mansory × TikTok',
      value: counters.divergences,
      tone: counters.divergences > 0 ? 'red' : 'default',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central de Operações Externas e Auditoria TikTok Shop"
        description="Monitoramento global de cupons oficiais, amostras grátis e pedidos com rastreabilidade entre a situação interna na Mansory e a situação confirmada no TikTok Shop."
        primaryAction={
          <button
            type="button"
            onClick={() => {
              setMetricFilter('all');
              setTypeFilter('all');
            }}
            className="min-h-[40px] rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50"
          >
            Mostrar todas ({ops.length})
          </button>
        }
      />

      {/* Governance Rule Banner */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 flex items-start gap-3 text-xs text-gray-700">
        <Lock className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold text-gray-900">
            Governança Estrita: Somente Leitura nas Configurações da Loja do Lojista
          </p>
          <p className="mt-0.5 text-gray-600">
            A administração acompanha todo o histórico de links, datas, responsáveis e evidências e
            pode <strong>sinalizar ou encerrar divergências</strong> para auditoria, sem alterar
            cupons ou configurações externas da loja de um lojista sem autorização.
          </p>
        </div>
      </div>

      {/* 9 Exact Operational Counters (Clickable Filters) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-3">
        {metricCards.map((card) => {
          const active = metricFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setMetricFilter(active ? 'all' : card.key)}
              className={`rounded-xl border p-4 text-left transition ${
                active
                  ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              }`}
            >
              <p className="text-xs font-medium text-gray-600">{card.label}</p>
              <p
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  card.tone === 'emerald'
                    ? 'text-emerald-700'
                    : card.tone === 'amber'
                    ? 'text-amber-700'
                    : card.tone === 'red'
                    ? 'text-red-700'
                    : 'text-gray-900'
                }`}
              >
                {card.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* Operations Ledger Table */}
      <DataTable<ExternalTikTokOperation>
        rows={filteredOps}
        rowKey={(op) => op.id}
        searchPlaceholder="Buscar por loja, produto, criador, código interno ou código externo..."
        searchPredicate={(op, q) =>
          op.storeName.toLowerCase().includes(q) ||
          (op.productName || '').toLowerCase().includes(q) ||
          (op.creatorName || '').toLowerCase().includes(q) ||
          op.referenceTitle.toLowerCase().includes(q) ||
          op.id.toLowerCase().includes(q) ||
          (op.externalId || '').toLowerCase().includes(q)
        }
        filters={[
          { id: 'all', label: 'Todos os tipos', count: ops.length },
          {
            id: 'cupom',
            label: 'Cupons Oficiais',
            count: ops.filter((o) => o.operationType === 'cupom').length,
          },
          {
            id: 'amostra',
            label: 'Campanhas de Amostra',
            count: ops.filter((o) => o.operationType === 'amostra').length,
          },
          {
            id: 'pedido_amostra',
            label: 'Pedidos de Amostra',
            count: ops.filter((o) => o.operationType === 'pedido_amostra').length,
          },
        ]}
        activeFilter={typeFilter}
        onFilterChange={setTypeFilter}
        onRowClick={(op) => {
          setSelectedOp(op);
          setDivergenceNote(op.divergenceNote || '');
        }}
        emptyTitle="Nenhuma operação externa encontrada neste filtro"
        emptyDescription="Selecione outro indicador ou aguarde novos registros dos lojistas."
        columns={[
          {
            key: 'op',
            header: 'Operação / Loja',
            render: (op) => (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                    {TYPE_LABELS[op.operationType]}
                  </span>
                  {op.divergenceFlag && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-700">
                      <AlertTriangle className="h-3 w-3" /> Divergência
                    </span>
                  )}
                </div>
                <p className="font-semibold text-gray-900 truncate max-w-xs">{op.referenceTitle}</p>
                <p className="text-[11px] text-gray-500">
                  {op.storeName} · {formatTikTokStatusPtBr(op.creatorName || 'Grupo elegível')}
                </p>
              </div>
            ),
          },
          {
            key: 'internal',
            header: 'Situação Interna (Mansory)',
            render: (op) => (
              <StatusText
                tone={
                  op.internalStatus.toLowerCase().includes('confirmada') ||
                  op.internalStatus.toLowerCase().includes('aprovada') ||
                  op.internalStatus.toLowerCase().includes('disponível')
                    ? 'success'
                    : op.internalStatus.toLowerCase().includes('recusada') ||
                      op.internalStatus.toLowerCase().includes('cancelad') ||
                      op.internalStatus.toLowerCase().includes('erro')
                    ? 'danger'
                    : 'warning'
                }
                label={formatTikTokStatusPtBr(op.internalStatus)}
              />
            ),
          },
          {
            key: 'external',
            header: 'Situação Externa (TikTok Shop)',
            render: (op) => (
              <StatusText
                tone={
                  op.divergenceFlag || op.externalStatusConfirmed.toLowerCase().includes('divergência')
                    ? 'danger'
                    : op.externalStatusConfirmed.toLowerCase().includes('confirmad') ||
                      op.externalStatusConfirmed.toLowerCase().includes('aprovada')
                    ? 'success'
                    : 'neutral'
                }
                label={formatTikTokStatusPtBr(op.externalStatusConfirmed)}
              />
            ),
          },
          {
            key: 'updated',
            header: 'Última Atualização',
            render: (op) => (
              <div className="text-xs font-mono text-gray-600 tabular-nums">
                <p>{formatDateTimeBR(op.updatedAt)}</p>
                <p className="text-[11px] font-sans text-gray-500">
                  {op.confirmedBy || 'Pendente'}
                </p>
              </div>
            ),
          },
        ]}
        renderMobileCard={(op) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase text-emerald-700">
                  {TYPE_LABELS[op.operationType]}
                </span>
                <p className="text-sm font-bold text-gray-900">{op.referenceTitle}</p>
                <p className="text-xs text-gray-500">{op.storeName}</p>
              </div>
              {op.divergenceFlag && <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />}
            </div>
            <div className="grid grid-cols-1 gap-1 pt-2 border-t border-gray-100 text-xs">
              <p>
                <span className="text-gray-500">Mansory:</span>{' '}
                <strong>{formatTikTokStatusPtBr(op.internalStatus)}</strong>
              </p>
              <p>
                <span className="text-gray-500">TikTok Shop:</span>{' '}
                <strong>{formatTikTokStatusPtBr(op.externalStatusConfirmed)}</strong>
              </p>
            </div>
          </div>
        )}
      />

      {/* ===================================================================== */}
      {/* REAL TIKTOK SHOP INTEGRATION AUDIT PANEL                              */}
      {/* ===================================================================== */}
      <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              Auditoria Técnica de Integrações TikTok Shop
            </div>
            <h2 className="mt-1 text-base font-bold text-gray-900">
              Estado Real das Integrações, Permissões e Notificações
            </h2>
            <p className="mt-0.5 text-xs text-gray-600">{auditReport.summary}</p>
          </div>
          <button
            type="button"
            disabled={auditLoading}
            onClick={() => void loadAuditReport()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
            Reauditar
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-[10px] font-semibold uppercase text-gray-500">Modo Operacional</p>
            <p className="mt-1 font-bold text-gray-900">Fluxo Externo Assistido</p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-[10px] font-semibold uppercase text-gray-500">
              Autorização Oficial
            </p>
            <p className="mt-1 font-bold text-amber-800">
              {auditReport.tokensAndAuth.sellerOAuthConnected
                ? `Conectado (${auditReport.tokensAndAuth.activeTokensCount} acesso(s))`
                : 'Não configurada (0 acessos)'}
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-[10px] font-semibold uppercase text-gray-500">
              Notificações Automáticas
            </p>
            <p className="mt-1 font-bold text-amber-800">
              {auditReport.webhooks.configured ? 'Ativas' : 'Não configuradas'}
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-[10px] font-semibold uppercase text-gray-500">
              Verificado em
            </p>
            <p className="mt-1 font-mono font-semibold text-gray-800">
              {formatDateTimeBR(auditReport.auditedAt)}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-2 text-xs">
          <p className="font-bold text-gray-900">Integrações e Rotas Auditadas</p>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            {auditReport.availableApis.map((api) => (
              <div key={api.endpoint} className="rounded-lg border border-gray-200 bg-white p-3">
                <p className="font-mono text-[11px] font-bold text-gray-900 break-all">
                  {api.endpoint}
                </p>
                <p className="mt-1 text-[11px] text-gray-600">{api.scope}</p>
                <div className="mt-1.5">
                  <StatusText
                    tone={api.status === 'ativo' ? 'success' : 'warning'}
                    label={
                      api.status === 'ativo'
                        ? 'Ativo (leitura assistida)'
                        : api.status === 'credencial_sem_oauth'
                        ? 'Credencial sem autorização do lojista'
                        : 'Não configurada'
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
          <div className="rounded-xl border border-gray-200 p-4 space-y-2">
            <p className="font-bold text-gray-900 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Operações Sincronizáveis / Validadas Hoje
            </p>
            <ul className="space-y-1.5 text-gray-700 list-disc list-inside">
              {auditReport.syncableOperations.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
            <p className="font-bold text-amber-950 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-amber-700" />
              Operações que Exigem Intervenção Humana no TikTok Shop
            </p>
            <ul className="space-y-1.5 text-amber-950 list-disc list-inside">
              {auditReport.humanInterventionOperations.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* OPERATION AUDIT DRAWER (STRICTLY READ-ONLY ON SELLER CONFIG)          */}
      {/* ===================================================================== */}
      <DetailDrawer
        open={Boolean(liveSelectedOp)}
        onClose={() => setSelectedOp(null)}
        title={liveSelectedOp?.referenceTitle || 'Detalhes da Operação'}
        subtitle={
          liveSelectedOp
            ? `${TYPE_LABELS[liveSelectedOp.operationType]} · ID ${liveSelectedOp.id}`
            : undefined
        }
      >
        {liveSelectedOp && (
          <div className="space-y-5 text-xs">
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div>
                <dt className="text-[10px] font-semibold uppercase text-gray-500">ID Interno</dt>
                <dd className="mt-0.5 font-mono font-semibold text-gray-900 break-all">
                  {liveSelectedOp.id}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-gray-500">ID Externo</dt>
                <dd className="mt-0.5 font-mono font-semibold text-gray-900 break-all">
                  {liveSelectedOp.externalId || 'Não informado'}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-gray-500">Loja</dt>
                <dd className="mt-0.5 font-semibold text-gray-900">{liveSelectedOp.storeName}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-gray-500">Produto</dt>
                <dd className="mt-0.5 font-semibold text-gray-900">
                  {liveSelectedOp.productName || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-gray-500">Criador(es)</dt>
                <dd className="mt-0.5 text-gray-800">
                  {formatTikTokStatusPtBr(liveSelectedOp.creatorName || '—')}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-gray-500">Responsável</dt>
                <dd className="mt-0.5 text-gray-800">
                  {liveSelectedOp.confirmedBy || 'Aguardando confirmação do lojista'}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-gray-500">
                  Situação Interna (Mansory)
                </dt>
                <dd className="mt-0.5 font-semibold text-gray-900">
                  {formatTikTokStatusPtBr(liveSelectedOp.internalStatus)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase text-gray-500">
                  Situação Externa (TikTok Shop)
                </dt>
                <dd className="mt-0.5 font-semibold text-gray-900">
                  {formatTikTokStatusPtBr(liveSelectedOp.externalStatusConfirmed)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[10px] font-semibold uppercase text-gray-500">
                  Evidência registrada
                </dt>
                <dd className="mt-0.5 text-gray-700">
                  {liveSelectedOp.confirmationEvidence || 'Nenhuma evidência anexada ainda.'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[10px] font-semibold uppercase text-gray-500">
                  Link Oficial TikTok Shop
                </dt>
                <dd className="mt-0.5">
                  {liveSelectedOp.officialLink ? (
                    <a
                      href={safeHttpHref(liveSelectedOp.officialLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline break-all"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                      {liveSelectedOp.officialLink}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-amber-700">Sem link oficial cadastrado</span>
                  )}
                </dd>
              </div>
            </dl>

            {/* Audit-Only Divergence Flagging */}
            <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
              <p className="font-bold text-gray-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Sinalização de Divergência (Somente Auditoria Administrativa)
              </p>
              <p className="text-[11px] text-gray-500">
                Esta ação registra uma nota de auditoria para o lojista revisar a operação no TikTok
                Shop, sem modificar configurações da loja.
              </p>
              <textarea
                rows={2}
                value={divergenceNote}
                onChange={(e) => setDivergenceNote(e.target.value)}
                placeholder="Descreva a divergência identificada entre a Mansory e o TikTok Shop..."
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs"
              />
              <div className="flex gap-2">
                {!liveSelectedOp.divergenceFlag ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleDivergence(true)}
                    className="min-h-[40px] flex-1 rounded-full bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors"
                  >
                    Sinalizar Divergência ao Lojista
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleDivergence(false)}
                    className="min-h-[40px] flex-1 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 py-2 font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] disabled:opacity-60 transition-all"
                  >
                    Encerrar Sinalização de Divergência
                  </button>
                )}
              </div>
            </div>

            {/* Chronological Change History */}
            <div className="space-y-2">
              <p className="font-bold text-gray-900 flex items-center gap-1.5">
                <History className="h-4 w-4 text-emerald-700" />
                Histórico de Alterações ({liveSelectedOp.history.length})
              </p>
              <div className="space-y-2">
                {[...liveSelectedOp.history].reverse().map((h, idx) => (
                  <div
                    key={`${h.timestamp}-${idx}`}
                    className="rounded-lg border border-gray-200 bg-white p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-gray-900">
                        {formatTikTokStatusPtBr(h.action)}
                      </span>
                      <span className="font-mono text-[10px] text-gray-500">
                        {formatDateTimeBR(h.timestamp)}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600">
                      {h.actorRole === 'Seller'
                        ? 'Lojista'
                        : h.actorRole === 'Admin'
                        ? 'Administrador'
                        : h.actorRole}
                      : <strong>{h.actor}</strong>
                    </p>
                    {h.toInternal && (
                      <p className="text-[11px] text-gray-600">
                        Mansory:{' '}
                        {h.fromInternal ? `${formatTikTokStatusPtBr(h.fromInternal)} → ` : ''}
                        <strong>{formatTikTokStatusPtBr(h.toInternal)}</strong>
                      </p>
                    )}
                    {h.toExternal && (
                      <p className="text-[11px] text-gray-600">
                        TikTok Shop:{' '}
                        {h.fromExternal ? `${formatTikTokStatusPtBr(h.fromExternal)} → ` : ''}
                        <strong>{formatTikTokStatusPtBr(h.toExternal)}</strong>
                      </p>
                    )}
                    {h.evidence && (
                      <p className="text-[11px] text-gray-500 italic">
                        Evidência: {formatTikTokStatusPtBr(h.evidence)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}
