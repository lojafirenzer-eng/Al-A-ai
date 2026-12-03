import { Eye } from 'lucide-react';
import { useAuth } from '../../state/AuthContext.tsx';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';

/**
 * Faixa que só o admin vê no topo dos painéis de Criador e Lojista: escolhe qualquer
 * criador/loja da plataforma. Se não for o próprio perfil/loja do admin, a tela é só consulta
 * (as ações em nome da pessoa ficam bloqueadas em useCreatorRewardsStore → guardAdminView).
 */
export function AdminScopeBar({
  kind,
  showSelector = true,
}: {
  kind: 'creator' | 'seller';
  /** No painel do lojista o seletor de loja já existe (barra multilojas); aqui fica só o resumo e o aviso. */
  showSelector?: boolean;
}) {
  const { isAdmin, user } = useAuth();
  const { state, activeCreator, activeSellerStore, setActiveCreatorId, setActiveSellerStoreId, isProductionLive } =
    useCreatorRewardsStore();
  if (!isAdmin) return null;

  const isCreator = kind === 'creator';
  const options = isCreator
    ? [...state.creators]
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map((c) => ({
          id: c.id,
          label: `${c.name}${c.tiktokHandle ? ` · ${c.tiktokHandle}` : ''} · ${c.verificationStatus}`,
        }))
    : [...state.stores]
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map((s) => ({ id: s.id, label: `${s.name} · ${s.verificationStatus || 'Em análise'}` }));

  const selectedId = isCreator ? activeCreator.id : activeSellerStore.id;
  const isOwn = isCreator ? activeCreator.id === user?.uid : activeSellerStore.ownerUid === user?.uid;
  const viewOnly = isProductionLive && !isOwn;
  const selectId = `admin-scope-${kind}`;

  return (
    <div
      role="region"
      aria-label="Visão do admin"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-brand/25 bg-brand-soft px-4 py-3"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-brand-ink">
        <Eye className="h-4 w-4" aria-hidden="true" />
        Visão do admin · {options.length} {isCreator ? (options.length === 1 ? 'criador' : 'criadores') : options.length === 1 ? 'loja' : 'lojas'}
      </p>
      {!showSelector ? null : options.length > 0 ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
          <label htmlFor={selectId} className="shrink-0 text-sm text-brand-ink">
            {isCreator ? 'Ver criador:' : 'Ver loja:'}
          </label>
          <select
            id={selectId}
            value={selectedId}
            onChange={(e) => (isCreator ? setActiveCreatorId(e.target.value) : setActiveSellerStoreId(e.target.value))}
            className="h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 sm:w-80 sm:flex-none"
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="text-sm text-brand-ink">{isCreator ? 'Nenhum criador cadastrado ainda.' : 'Nenhuma loja cadastrada ainda.'}</p>
      )}
      {viewOnly && options.length > 0 && (
        <p className="w-full text-xs text-brand-ink">
          {isCreator
            ? 'Só consulta: você vê o painel deste criador como ele vê, mas não age em nome dele.'
            : 'Só consulta: você vê o painel desta loja como o lojista vê, mas não age em nome dele.'}{' '}
          Para aprovar, revisar ou ajustar, use as abas do painel Admin.
        </p>
      )}
    </div>
  );
}
