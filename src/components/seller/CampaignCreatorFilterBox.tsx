import { useMemo } from 'react';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { Check, Filter, MapPin, PackageCheck, Trophy, Users, Video } from 'lucide-react';
import { BRAZIL_UFS } from '../../lib/address.ts';
import { computeCreatorScore, getScoreLevel } from '../../state/scoreEngine.ts';
import {
  CampaignCreatorFilterRules,
  CreatorRecord,
  ScoreLevelConfig,
  ScoreWeights,
} from '../../state/types.ts';
import { formatBRL } from '../../lib/format.ts';

export const DEFAULT_CAMPAIGN_CREATOR_FILTERS: CampaignCreatorFilterRules = {
  allowedUfs: [],
  cityQuery: '',
  minScore: 0,
  minVideosPosted: 0,
  minSamplesAccepted: 0,
  requireAvailableForSamples: false,
  requireLiveHistory: false,
  minFollowers: 0,
};

export function filterCreatorsByRules(
  creators: CreatorRecord[],
  rules: CampaignCreatorFilterRules,
  weights: ScoreWeights
): CreatorRecord[] {
  const cityQ = (rules.cityQuery || '').trim().toLowerCase();
  return creators.filter((c) => {
    const score = computeCreatorScore(c.scoreIndicators, weights);
    if (score < (rules.minScore || 0)) return false;
    if ((c.validVideosTotal || 0) < (rules.minVideosPosted || 0)) return false;
    const accepted = c.samplesAcceptedCount ?? 0;
    if (accepted < (rules.minSamplesAccepted || 0)) return false;
    if (rules.requireAvailableForSamples && !c.availableForSamples) return false;
    if (rules.requireLiveHistory && !c.hasLiveHistory) return false;
    if ((c.followers || 0) < (rules.minFollowers || 0)) return false;
    if (rules.allowedUfs && rules.allowedUfs.length > 0) {
      if (!rules.allowedUfs.includes((c.uf || '').toUpperCase())) return false;
    }
    if (cityQ) {
      const cCity = (c.city || c.address?.city || '').toLowerCase();
      if (!cCity.includes(cityQ)) return false;
    }
    return true;
  });
}

interface CampaignCreatorFilterBoxProps {
  creators: CreatorRecord[];
  weights: ScoreWeights;
  levels: ScoreLevelConfig[];
  rules: CampaignCreatorFilterRules;
  onChangeRules: (next: CampaignCreatorFilterRules) => void;
  selectedCreatorIds?: string[];
  onToggleCreatorId?: (creatorId: string) => void;
  onSelectAllMatching?: (ids: string[]) => void;
}

export function CampaignCreatorFilterBox({
  creators,
  weights,
  levels,
  rules,
  onChangeRules,
  selectedCreatorIds,
  onToggleCreatorId,
  onSelectAllMatching,
}: CampaignCreatorFilterBoxProps) {
  // Em produção ainda não há dado de amostras aceitas nem de histórico de lives:
  // esses filtros ficam ocultos (zerariam a lista), até existir a fonte no banco.
  const { isProductionLive } = useCreatorRewardsStore();
  const showUnbackedFilters = !isProductionLive;
  const matchingCreators = useMemo(
    () => filterCreatorsByRules(creators, rules, weights),
    [creators, rules, weights]
  );

  function toggleUf(uf: string) {
    const exists = rules.allowedUfs.includes(uf);
    onChangeRules({
      ...rules,
      allowedUfs: exists
        ? rules.allowedUfs.filter((u) => u !== uf)
        : [...rules.allowedUfs, uf],
    });
  }

  return (
    <div className="rounded-xl border border-line bg-subtle/70 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-brand" />
          <div>
            <h4 className="text-xs font-bold text-ink">
              Filtro Avançado da Base de Criadores (Elegibilidade da Campanha)
            </h4>
            <p className="text-[11px] text-faint">
              Filtre por estado/cidade onde moram, pontuação, vídeos já postados e amostras aceitas.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-brand/10 px-3 py-1 font-mono text-xs font-bold text-brand-strong">
            {matchingCreators.length} de {creators.length} criador(es) elegível(is)
          </span>
          <button
            type="button"
            onClick={() => onChangeRules({ ...DEFAULT_CAMPAIGN_CREATOR_FILTERS })}
            className="text-[11px] font-semibold text-muted hover:text-ink underline"
          >
            Limpar filtros
          </button>
        </div>
      </div>

      {/* Numeric & Boolean Criteria Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div>
          <label className="mb-1 flex items-center gap-1 font-semibold text-muted">
            <Trophy className="h-3.5 w-3.5 text-brand" /> Pontuação mínima
          </label>
          <select
            value={rules.minScore}
            onChange={(e) => onChangeRules({ ...rules, minScore: Number(e.target.value) })}
            className="min-h-[40px] w-full rounded-lg border border-line-strong bg-white px-2.5 py-1.5 font-mono"
          >
            <option value={0}>0 pts (Todos os níveis)</option>
            <option value={400}>400+ pts (Prata+)</option>
            <option value={600}>600+ pts (Ouro+)</option>
            <option value={800}>800+ pts (Diamante)</option>
          </select>
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1 font-semibold text-muted">
            <Video className="h-3.5 w-3.5 text-brand" /> Mín. vídeos postados
          </label>
          <input
            type="number"
            min={0}
            value={rules.minVideosPosted}
            onChange={(e) =>
              onChangeRules({ ...rules, minVideosPosted: Math.max(0, Number(e.target.value)) })
            }
            placeholder="Ex.: 10"
            className="min-h-[40px] w-full rounded-lg border border-line-strong bg-white px-2.5 py-1.5 font-mono"
          />
        </div>

        {showUnbackedFilters && (
        <div>
          <label className="mb-1 flex items-center gap-1 font-semibold text-muted">
            <PackageCheck className="h-3.5 w-3.5 text-brand" /> Mín. amostras aceitas
          </label>
          <input
            type="number"
            min={0}
            value={rules.minSamplesAccepted}
            onChange={(e) =>
              onChangeRules({ ...rules, minSamplesAccepted: Math.max(0, Number(e.target.value)) })
            }
            placeholder="Ex.: 2"
            aria-label="Mínimo de amostras aceitas"
            className="min-h-[40px] w-full rounded-lg border border-line-strong bg-white px-2.5 py-1.5 font-mono"
          />
        </div>
        )}

        <div>
          <label className="mb-1 flex items-center gap-1 font-semibold text-muted">
            <MapPin className="h-3.5 w-3.5 text-brand" /> Cidade onde mora
          </label>
          <input
            type="text"
            value={rules.cityQuery || ''}
            onChange={(e) => onChangeRules({ ...rules, cityQuery: e.target.value })}
            placeholder="Ex.: São Paulo, Curitiba..."
            className="min-h-[40px] w-full rounded-lg border border-line-strong bg-white px-2.5 py-1.5"
          />
        </div>
      </div>

      {/* Location UF Multi-select Pills */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-muted">
            Localização por Estado (UF) —{' '}
            {rules.allowedUfs.length === 0
              ? 'Todo o Brasil'
              : `${rules.allowedUfs.length} estado(s) selecionado(s)`}
          </span>
          {rules.allowedUfs.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeRules({ ...rules, allowedUfs: [] })}
              className="text-[11px] font-semibold text-brand-strong hover:underline"
            >
              Selecionar todos (Brasil)
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {BRAZIL_UFS.map((uf) => {
            const active = rules.allowedUfs.includes(uf);
            return (
              <button
                key={uf}
                type="button"
                onClick={() => toggleUf(uf)}
                className={`rounded-md border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-line bg-white text-muted hover:bg-subtle'
                }`}
              >
                {uf}
              </button>
            );
          })}
        </div>
      </div>

      {/* Extra Toggles */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={rules.requireAvailableForSamples}
            onChange={(e) =>
              onChangeRules({ ...rules, requireAvailableForSamples: e.target.checked })
            }
            className="h-4 w-4 rounded border-line-strong accent-brand"
          />
          <span>Somente disponíveis para receber amostras</span>
        </label>
        {showUnbackedFilters && (
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={rules.requireLiveHistory}
            onChange={(e) => onChangeRules({ ...rules, requireLiveHistory: e.target.checked })}
            className="h-4 w-4 rounded border-line-strong accent-brand"
          />
          <span>Somente com histórico de transmissões ao vivo</span>
        </label>
        )}
      </div>

      {/* Live Preview of Matching Creators from Database */}
      <div className="rounded-lg border border-line bg-white p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 font-bold text-ink">
            <Users className="h-3.5 w-3.5 text-brand" />
            Criadores na base que atendem aos filtros ({matchingCreators.length})
          </span>
          {onSelectAllMatching && matchingCreators.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectAllMatching(matchingCreators.map((c) => c.id))}
              className="text-[11px] font-semibold text-brand-strong hover:underline"
            >
              Marcar todos os {matchingCreators.length} elegíveis
            </button>
          )}
        </div>

        {matchingCreators.length === 0 ? (
          <p className="py-2 text-xs text-faint">
            Nenhum criador da base atende a essa combinação exata de filtros. Reduza os critérios acima.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-56 overflow-y-auto pr-1">
            {matchingCreators.map((cr) => {
              const score = computeCreatorScore(cr.scoreIndicators, weights);
              const lvl = getScoreLevel(score, levels);
              const isSelected = selectedCreatorIds?.includes(cr.id) ?? false;
              const loc = [cr.city || cr.address?.city, cr.uf].filter(Boolean).join('/');
              return (
                <div
                  key={cr.id}
                  onClick={() => onToggleCreatorId?.(cr.id)}
                  className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs transition ${
                    onToggleCreatorId ? 'cursor-pointer' : ''
                  } ${
                    isSelected
                      ? 'border-brand bg-brand-soft/40'
                      : 'border-line bg-subtle/40 hover:bg-subtle'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-ink truncate">
                      {cr.name}{' '}
                      <span className="font-normal text-faint">{cr.tiktokHandle}</span>
                    </p>
                    <p className="text-[11px] text-muted truncate">
                      {loc || cr.uf} · <strong className="font-mono">{score} pts</strong> ({lvl.name})
                    </p>
                    <p className="text-[11px] text-faint font-mono">
                      {cr.validVideosTotal} víd. · {cr.samplesAcceptedCount ?? 0} amostras · GMV{' '}
                      {formatBRL(cr.gmvTotalBrl)}
                    </p>
                  </div>
                  {onToggleCreatorId && (
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                        isSelected
                          ? 'border-brand bg-brand text-white'
                          : 'border-line-strong bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
