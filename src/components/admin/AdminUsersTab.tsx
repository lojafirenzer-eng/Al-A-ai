import { useEffect, useMemo, useState } from 'react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { Ban, RefreshCw, UserCheck } from 'lucide-react';
import {
  ConfirmDialog,
  DataTable,
  DetailDrawer,
  PageHeader,
  StatusText,
  type DataTableColumn,
} from '../ui/MansoryUI.tsx';
import { useFirebaseAuth } from '../../state/FirebaseAuthContext.tsx';
import {
  fetchAccountStatuses,
  fetchUserActivityPage,
  setAccountStatus,
  type AccountStatusRecord,
  type UserActivityRecord,
} from '../../lib/accountAdmin.ts';
import { formatDateTimeBR } from '../../lib/format.ts';

type RoleFilter = 'todos' | 'creator' | 'seller' | 'sem_perfil' | 'bloqueados';

interface UserRow {
  uid: string;
  name: string;
  handle: string;
  isCreator: boolean;
  storeNames: string[];
  creatorStatus: string;
  activity: UserActivityRecord | null;
  status: AccountStatusRecord | null;
  videosCount: number;
}

/**
 * User directory for the administration. Sources (all real Firestore data):
 *  - userActivity (who has accessed since tracking started), paginated
 *  - creators / stores already loaded by FirebaseAuthContext
 *  - accountStatus (blocking)
 * Contact PII (e-mail, WhatsApp, CPF) is intentionally NOT listed here.
 */
export function AdminUsersTab() {
  const { user, isAdmin, production } = useFirebaseAuth();
  const [activity, setActivity] = useState<UserActivityRecord[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [statuses, setStatuses] = useState<Record<string, AccountStatusRecord>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<RoleFilter>('todos');
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [confirm, setConfirm] = useState<{ row: UserRow; next: 'blocked' | 'active' } | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function loadFirstPage() {
    setLoading(true);
    setError('');
    try {
      const [page, st] = await Promise.all([fetchUserActivityPage(null), fetchAccountStatuses()]);
      setActivity(page.rows);
      setCursor(page.cursor);
      setStatuses(st);
    } catch {
      setError('Não foi possível carregar os usuários. Verifique se as regras do Firestore foram publicadas.');
    } finally {
      setLoading(false);
    }
  }

  async function loadMore() {
    if (!cursor) return;
    setLoading(true);
    try {
      const page = await fetchUserActivityPage(cursor);
      setActivity((prev) => [...prev, ...page.rows]);
      setCursor(page.cursor);
    } catch {
      setError('Falha ao carregar mais usuários.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadFirstPage();
  }, []);

  const rows = useMemo<UserRow[]>(() => {
    const byUid = new Map<string, UserRow>();
    const ensure = (uid: string): UserRow => {
      let row = byUid.get(uid);
      if (!row) {
        row = {
          uid,
          name: '',
          handle: '',
          isCreator: false,
          storeNames: [],
          creatorStatus: '',
          activity: null,
          status: statuses[uid] || null,
          videosCount: 0,
        };
        byUid.set(uid, row);
      }
      return row;
    };
    for (const a of activity) ensure(a.uid).activity = a;
    for (const c of production.creators) {
      const row = ensure(c.id);
      row.isCreator = true;
      row.name = c.name;
      row.handle = c.tiktokHandle;
      row.creatorStatus = c.verificationStatus;
    }
    for (const s of production.stores) {
      if (!s.ownerUid) continue;
      const row = ensure(s.ownerUid);
      row.storeNames.push(s.name);
      if (!row.name) row.name = s.name;
    }
    for (const v of production.videos) {
      const row = byUid.get(v.creatorId || '');
      if (row) row.videosCount += 1;
    }
    for (const uid of Object.keys(statuses)) ensure(uid).status = statuses[uid];
    return Array.from(byUid.values()).sort((a, b) =>
      (b.activity?.lastSeenAt || '').localeCompare(a.activity?.lastSeenAt || '')
    );
  }, [activity, statuses, production.creators, production.stores, production.videos]);

  const counts = useMemo(
    () => ({
      todos: rows.length,
      creator: rows.filter((r) => r.isCreator).length,
      seller: rows.filter((r) => r.storeNames.length > 0).length,
      sem_perfil: rows.filter((r) => !r.isCreator && r.storeNames.length === 0).length,
      bloqueados: rows.filter((r) => r.status?.status === 'blocked').length,
    }),
    [rows]
  );

  const visibleRows = useMemo(() => {
    switch (filter) {
      case 'creator':
        return rows.filter((r) => r.isCreator);
      case 'seller':
        return rows.filter((r) => r.storeNames.length > 0);
      case 'sem_perfil':
        return rows.filter((r) => !r.isCreator && r.storeNames.length === 0);
      case 'bloqueados':
        return rows.filter((r) => r.status?.status === 'blocked');
      default:
        return rows;
    }
  }, [rows, filter]);

  const roleLabel = (r: UserRow) =>
    [r.isCreator ? 'Creator' : '', r.storeNames.length ? 'Seller' : ''].filter(Boolean).join(' + ') ||
    'Sem perfil';

  const statusBadge = (r: UserRow) =>
    r.status?.status === 'blocked' ? (
      <StatusText tone="danger" label="Bloqueado" />
    ) : (
      <StatusText tone="success" label="Ativo" />
    );

  const columns: DataTableColumn<UserRow>[] = [
    {
      key: 'name',
      header: 'Usuário',
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-[#111111]">{r.name || 'Sem nome cadastrado'}</p>
          <p className="truncate font-mono text-[11px] text-[#6E7080]">{r.handle || r.uid}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Perfil', render: (r) => roleLabel(r) },
    {
      key: 'last',
      header: 'Última atividade',
      render: (r) => (r.activity ? formatDateTimeBR(r.activity.lastSeenAt) : '—'),
    },
    {
      key: 'sessions',
      header: 'Sessões',
      align: 'right',
      render: (r) => <span className="font-mono tabular-nums">{r.activity?.sessionsCount ?? '—'}</span>,
    },
    { key: 'status', header: 'Status', render: statusBadge },
  ];

  async function applyStatus() {
    if (!confirm || !user?.email) return;
    setSaving(true);
    setFeedback('');
    try {
      await setAccountStatus({
        uid: confirm.row.uid,
        status: confirm.next,
        reason,
        adminEmail: user.email,
        displayName: confirm.row.name || confirm.row.handle,
      });
      const updated: AccountStatusRecord = {
        uid: confirm.row.uid,
        status: confirm.next,
        reason: reason.trim(),
        updatedAt: new Date().toISOString(),
        updatedByEmail: user.email,
      };
      setStatuses((prev) => ({ ...prev, [confirm.row.uid]: updated }));
      setSelected((prev) => (prev && prev.uid === confirm.row.uid ? { ...prev, status: updated } : prev));
      setFeedback(confirm.next === 'blocked' ? 'Conta bloqueada e registrada na auditoria.' : 'Conta reativada.');
      setConfirm(null);
      setReason('');
    } catch (err) {
      setFeedback(err instanceof Error && !err.message.startsWith('{') ? err.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  }

  if (!isAdmin) {
    return <p role="alert" className="text-sm text-[#4A4B57]">Acesso restrito à administração.</p>;
  }

  const userAudit = selected
    ? production.auditLogs.filter((l) => l.targetId === selected.uid).slice(0, 10)
    : [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Usuários"
        description="Quem usa a plataforma, com qual perfil e quando foi a última atividade. Bloqueios valem na hora, inclusive no banco de dados."
        secondaryAction={
          <button
            type="button"
            onClick={() => void loadFirstPage()}
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#EEDCFA] bg-white px-4 text-xs font-semibold hover:bg-[#F8F2FC] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Atualizar
          </button>
        }
      />

      {error && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {error}
        </p>
      )}
      {feedback && (
        <p role="status" className="rounded-xl border border-[#EEDCFA] bg-[#F8F2FC] px-4 py-3 text-xs text-[#111111]">
          {feedback}
        </p>
      )}

      <DataTable
        rows={visibleRows}
        rowKey={(r) => r.uid}
        columns={columns}
        loading={loading && rows.length === 0}
        onRowClick={setSelected}
        searchPlaceholder="Buscar por nome, @ do TikTok, loja ou ID"
        searchPredicate={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.handle.toLowerCase().includes(q) ||
          r.uid.toLowerCase().includes(q) ||
          r.storeNames.some((s) => s.toLowerCase().includes(q))
        }
        filters={[
          { id: 'todos', label: 'Todos', count: counts.todos },
          { id: 'creator', label: 'Creators', count: counts.creator },
          { id: 'seller', label: 'Sellers', count: counts.seller },
          { id: 'sem_perfil', label: 'Sem perfil', count: counts.sem_perfil },
          { id: 'bloqueados', label: 'Bloqueados', count: counts.bloqueados },
        ]}
        activeFilter={filter}
        onFilterChange={(id) => setFilter(id as RoleFilter)}
        pageSize={15}
        emptyTitle="Nenhum usuário encontrado"
        emptyDescription="Usuários aparecem aqui depois do primeiro acesso logado ou quando têm perfil de creator/loja."
        renderMobileCard={(r) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{r.name || 'Sem nome cadastrado'}</p>
              <p className="text-xs text-[#6E7080]">
                {roleLabel(r)} · {r.activity ? formatDateTimeBR(r.activity.lastSeenAt) : 'sem atividade'}
              </p>
            </div>
            {statusBadge(r)}
          </div>
        )}
      />

      {cursor && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loading}
            className="min-h-[44px] rounded-full border border-[#EEDCFA] px-5 text-xs font-semibold hover:bg-[#F8F2FC] disabled:opacity-60"
          >
            {loading ? 'Carregando…' : 'Carregar mais usuários ativos'}
          </button>
        </div>
      )}

      <DetailDrawer
        open={Boolean(selected)}
        title={selected?.name || 'Usuário'}
        subtitle={selected ? `${roleLabel(selected)} · ID ${selected.uid}` : ''}
        onClose={() => setSelected(null)}
        footer={
          selected && (
            <div className="flex justify-end">
              {selected.status?.status === 'blocked' ? (
                <button
                  type="button"
                  onClick={() => setConfirm({ row: selected, next: 'active' })}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#111111] px-4 text-xs font-semibold text-white"
                >
                  <UserCheck className="h-4 w-4" aria-hidden="true" /> Reativar conta
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirm({ row: selected, next: 'blocked' })}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" /> Bloquear conta
                </button>
              )}
            </div>
          )
        }
      >
        {selected && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
            <div>
              <dt className="text-[#6E7080]">Status</dt>
              <dd className="mt-0.5">{statusBadge(selected)}</dd>
            </div>
            <div>
              <dt className="text-[#6E7080]">TikTok</dt>
              <dd className="mt-0.5 font-mono">{selected.handle || '—'}</dd>
            </div>
            <div>
              <dt className="text-[#6E7080]">Primeiro acesso rastreado</dt>
              <dd className="mt-0.5">{selected.activity ? formatDateTimeBR(selected.activity.firstSeenAt) : '—'}</dd>
            </div>
            <div>
              <dt className="text-[#6E7080]">Última atividade</dt>
              <dd className="mt-0.5">{selected.activity ? formatDateTimeBR(selected.activity.lastSeenAt) : '—'}</dd>
            </div>
            <div>
              <dt className="text-[#6E7080]">Sessões</dt>
              <dd className="mt-0.5 font-mono">{selected.activity?.sessionsCount ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-[#6E7080]">Vídeos enviados</dt>
              <dd className="mt-0.5 font-mono">{selected.videosCount}</dd>
            </div>
            <div>
              <dt className="text-[#6E7080]">Cadastro de creator</dt>
              <dd className="mt-0.5">{selected.creatorStatus || '—'}</dd>
            </div>
            <div>
              <dt className="text-[#6E7080]">Lojas</dt>
              <dd className="mt-0.5">{selected.storeNames.join(', ') || '—'}</dd>
            </div>
            {selected.status?.status === 'blocked' && (
              <div className="col-span-2">
                <dt className="text-[#6E7080]">Motivo do bloqueio</dt>
                <dd className="mt-0.5">
                  {selected.status.reason || '—'} · por {selected.status.updatedByEmail || 'admin'}
                </dd>
              </div>
            )}
            <div className="col-span-2">
              <dt className="text-[#6E7080]">Histórico administrativo</dt>
              <dd className="mt-1 space-y-1.5">
                {userAudit.length === 0 && <p className="text-[#6E7080]">Nenhuma ação registrada.</p>}
                {userAudit.map((l) => (
                  <p key={l.id}>
                    <span className="font-semibold">{l.action}</span> · {formatDateTimeBR(l.createdAt)} ·{' '}
                    <span className="text-[#6E7080]">{l.actorEmail}</span>
                  </p>
                ))}
              </dd>
            </div>
          </dl>
        )}
      </DetailDrawer>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.next === 'blocked' ? 'Bloquear esta conta?' : 'Reativar esta conta?'}
        description={
          confirm?.next === 'blocked'
            ? 'A pessoa perde o acesso a todos os dados da plataforma imediatamente. A ação fica registrada na auditoria e pode ser desfeita.'
            : 'A pessoa volta a acessar a plataforma normalmente. A ação fica registrada na auditoria.'
        }
        confirmLabel={confirm?.next === 'blocked' ? 'Bloquear' : 'Reativar'}
        tone={confirm?.next === 'blocked' ? 'danger' : 'dark'}
        loading={saving}
        onConfirm={() => void applyStatus()}
        onCancel={() => {
          setConfirm(null);
          setReason('');
        }}
      >
        <label className="block text-xs font-semibold text-[#111111]">
          {confirm?.next === 'blocked' ? 'Motivo (obrigatório, visível para a pessoa)' : 'Observação (opcional)'}
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={400}
            rows={3}
            className="mt-1 w-full rounded-lg border border-[#EEDCFA] px-3 py-2 text-xs font-normal"
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}
