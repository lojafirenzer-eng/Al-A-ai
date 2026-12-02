import { useState } from 'react';
import { Award, Radio, Sparkles, Video } from 'lucide-react';
import { getLiveClubTier } from '../../state/scoreEngine.ts';
import { LiveBoostRequest } from '../../state/types.ts';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateTimeBR, safeHttpHref } from '../../lib/format.ts';

export function LiveRewardsTab() {
  const {
    state,
    activeCreator,
    activeCreatorScore,
    submitLiveBoost,
    submitLiveBroadcast,
  } = useCreatorRewardsStore();

  const [subTab, setSubTab] = useState<'overview' | 'boost' | 'campaigns'>('overview');

  // Boost Form
  const [format, setFormat] = useState<LiveBoostRequest['format']>('Cupom exclusivo');
  const [plannedLives, setPlannedLives] = useState<2 | 4 | 8 | 12>(4);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [scheduleText, setScheduleText] = useState('Terças e Quintas às 20h00');
  const [estimatedAudience, setEstimatedAudience] = useState(300);
  const [pastLiveLinks, setPastLiveLinks] = useState('https://www.tiktok.com/@jackson.ia/live/99120');
  const [portfolioUrl, setPortfolioUrl] = useState(activeCreator.portfolioUrl || '');

  // Broadcast Form
  const [campaignId, setCampaignId] = useState(state.liveCampaigns[0]?.id || '');
  const [liveUrl, setLiveUrl] = useState('');
  const [liveDuration, setLiveDuration] = useState(55);
  const [peakViewers, setPeakViewers] = useState(260);
  const [estimatedGmv, setEstimatedGmv] = useState(980);
  const [notes, setNotes] = useState('');

  const validatedLives = state.liveBroadcasts.filter(
    (b) => b.creatorId === activeCreator.id && b.status === 'validada'
  ).length;
  const totalLiveCount = Math.max(activeCreator.liveCount, validatedLives);
  const club = getLiveClubTier(totalLiveCount);
  const unlockedByVideos = activeCreator.validVideosTotal >= 5;
  const isUnlocked = unlockedByVideos || totalLiveCount > 0;

  const myBoosts = state.liveBoosts.filter((b) => b.creatorId === activeCreator.id);
  const myBroadcasts = state.liveBroadcasts.filter((b) => b.creatorId === activeCreator.id);

  function handleBoostSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitLiveBoost({
      format,
      plannedLives,
      durationMinutes,
      scheduleText,
      estimatedAudience,
      pastLiveLinks,
      portfolioUrl,
    });
    setSubTab('overview');
  }

  function handleBroadcastSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!campaignId || !liveUrl.trim()) return;
    submitLiveBroadcast({
      campaignId,
      liveUrl,
      durationMinutes: liveDuration,
      peakViewers,
      estimatedGmvBrl: estimatedGmv,
      notes,
    });
    setLiveUrl('');
    setNotes('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">
            Recompensas ao Vivo — Do vídeo à transmissão
          </h1>
          <p className="mt-1 text-sm text-muted">
            Desbloqueie transmissões patrocinadas, solicite Impulso ao Vivo e acumule Moedas de
            Criador, bônus financeiros e pontos no Pódio Diário.
          </p>
        </div>

        <div className="rounded-xl border border-brand-soft bg-brand-soft/70 px-5 py-3 text-right">
          <p className="text-xs font-medium text-brand-strong">Clube ao Vivo</p>
          <p className="text-lg font-bold text-brand-strong">{club.name}</p>
          <p className="font-mono text-xs text-brand-strong tabular-nums">
            {totalLiveCount} transmissão(ões) validada(s)
            {club.nextName ? ` · Próximo: ${club.nextName} (${club.nextTarget})` : ''}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setSubTab('overview')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            subTab === 'overview'
              ? 'bg-ink text-white'
              : 'bg-white border border-line text-muted hover:bg-subtle'
          }`}
        >
          <Award className="h-4 w-4" />
          Visão Geral e Clube ao Vivo
        </button>
        <button
          type="button"
          onClick={() => setSubTab('boost')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            subTab === 'boost'
              ? 'bg-ink text-white'
              : 'bg-white border border-line text-muted hover:bg-subtle'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          Solicitar Impulso ao Vivo
        </button>
        <button
          type="button"
          onClick={() => setSubTab('campaigns')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            subTab === 'campaigns'
              ? 'bg-ink text-white'
              : 'bg-white border border-line text-muted hover:bg-subtle'
          }`}
        >
          <Radio className="h-4 w-4" />
          Campanhas e Registro de Transmissões
        </button>
      </div>

      {subTab === 'overview' && (
        <div className="space-y-6">
          {/* 2 Unlock paths */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-white p-5">
              <p className="text-xs font-semibold text-success">
                Caminho 1 · Progressão natural
              </p>
              <h3 className="mt-1 text-base font-bold text-ink">
                5 ou mais vídeos válidos aprovados
              </h3>
              <p className="mt-1 text-xs text-muted">
                Você possui{' '}
                <strong className="font-mono text-ink">
                  {activeCreator.validVideosTotal} vídeo(s)
                </strong>{' '}
                válido(s).{' '}
                {unlockedByVideos
                  ? 'Requisito cumprido: elegível a campanhas ao vivo.'
                  : `Faltam ${Math.max(0, 5 - activeCreator.validVideosTotal)} vídeo(s).`}
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded bg-subtle">
                <div
                  className="h-full bg-success"
                  style={{ width: `${Math.min(100, (activeCreator.validVideosTotal / 5) * 100)}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-line bg-white p-5">
              <p className="text-xs font-semibold text-brand">
                Caminho 2 · Revisão antecipada de potencial
              </p>
              <h3 className="mt-1 text-base font-bold text-ink">
                Solicitação de Impulso ao Vivo com portfólio
              </h3>
              <p className="mt-1 text-xs text-muted">
                Mesmo antes de 5 vídeos, envie links de transmissões passadas e portfólio para
                liberação por mérito pelo lojista ou administrador.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('boost')}
                className="mt-3 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-strong"
              >
                Abrir solicitação de Impulso ao Vivo
              </button>
            </div>
          </div>

          {/* 4 Live Club Tiers */}
          <div className="rounded-xl border border-line bg-white p-5">
            <h3 className="text-sm font-semibold text-ink mb-3">
              Clube ao Vivo e Marcos de Recompensa
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  name: 'Ao Vivo Inicial',
                  matchName: 'Live Starter',
                  req: 'Desbloqueado (0–1 transmissão)',
                  bonus: `${state.economyConfig.ccPerValidLive} CC por transmissão validada`,
                },
                {
                  name: 'Ao Vivo Profissional',
                  matchName: 'Live Pro',
                  req: '2 transmissões validadas',
                  bonus: `+${state.economyConfig.liveMilestoneBonus2CC} CC bônus marco`,
                },
                {
                  name: 'Ao Vivo Elite',
                  matchName: 'Live Elite',
                  req: '4 transmissões validadas',
                  bonus: `+${state.economyConfig.liveMilestoneBonus4CC} CC bônus marco`,
                },
                {
                  name: 'Ao Vivo Parceiro',
                  matchName: 'Live Partner',
                  req: '8+ transmissões validadas',
                  bonus: `+${state.economyConfig.liveMilestoneBonus8CC} CC + prioridade VIP`,
                },
              ].map((tier) => {
                const current = club.name === tier.name || club.name === tier.matchName;
                return (
                  <div
                    key={tier.name}
                    className={`rounded-lg border p-3.5 ${
                      current
                        ? 'border-brand bg-brand-soft/50'
                        : 'border-line bg-subtle/50'
                    }`}
                  >
                    <p className="text-sm font-bold text-ink">{tier.name}</p>
                    <p className="text-xs text-faint mt-0.5">{tier.req}</p>
                    <p className="mt-2 font-mono text-xs font-semibold text-success">
                      {tier.bonus}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Minhas Solicitações de Impulso ao Vivo */}
          <div className="rounded-xl border border-line bg-white p-5">
            <h3 className="text-sm font-semibold text-ink mb-3">
              Minhas Solicitações de Impulso ao Vivo ({myBoosts.length})
            </h3>
            {myBoosts.length === 0 ? (
              <p className="text-xs text-faint">Nenhuma solicitação registrada ainda.</p>
            ) : (
              <div className="space-y-3">
                {myBoosts.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-line p-3.5 text-xs flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {b.format} · {b.plannedLives} transmissões de {b.durationMinutes} min
                      </p>
                      <p className="text-muted mt-0.5">
                        Agenda: {b.scheduleText} · Patrocinador: {b.sponsor} · Orçamento:{' '}
                        <span className="font-mono font-semibold">
                          {formatBRL(b.allocatedBudgetBrl)}
                        </span>
                      </p>
                      {b.counterNote && (
                        <p className="mt-1 text-brand-strong">Observação: {b.counterNote}</p>
                      )}
                    </div>
                    <span
                      className={`font-semibold uppercase ${
                        b.status === 'aprovada'
                          ? 'text-success'
                          : b.status === 'recusada'
                          ? 'text-danger'
                          : 'text-warning'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'boost' && (
        <form
          onSubmit={handleBoostSubmit}
          className="rounded-xl border border-line bg-white p-6 space-y-4 max-w-3xl"
        >
          <div>
            <h3 className="text-base font-bold text-ink">Solicitar Impulso ao Vivo</h3>
            <p className="text-xs text-faint">
              Solicite apoio do lojista ou da plataforma para potencializar suas transmissões no
              TikTok Shop.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Formato de apoio desejado
              </label>
              <select aria-label="Formato de apoio desejado"
                value={format}
                onChange={(e) => setFormat(e.target.value as LiveBoostRequest['format'])}
                className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink"
              >
                <option value="Amostra grátis para LIVE">Amostra grátis para transmissão</option>
                <option value="Cupom exclusivo">Cupom exclusivo</option>
                <option value="Subsídio parcial do produto">Subsídio parcial do produto</option>
                <option value="Apoio de produção">Apoio de produção</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Quantidade planejada de transmissões
              </label>
              <select aria-label="Quantidade planejada de transmissões"
                value={plannedLives}
                onChange={(e) => setPlannedLives(Number(e.target.value) as 2 | 4 | 8 | 12)}
                className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm font-mono text-ink"
              >
                <option value={2}>2 transmissões</option>
                <option value={4}>4 transmissões</option>
                <option value={8}>8 transmissões</option>
                <option value={12}>12 transmissões</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Duração média (minutos)
              </label>
              <input aria-label="Duração média (minutos)"
                type="number"
                min={30}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm font-mono text-ink"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Audiência média estimada (espectadores)
              </label>
              <input aria-label="Audiência média estimada (espectadores)"
                type="number"
                min={20}
                value={estimatedAudience}
                onChange={(e) => setEstimatedAudience(Number(e.target.value))}
                className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm font-mono text-ink"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-muted">
                Frequência e horários planejados
              </label>
              <input aria-label="Frequência e horários planejados"
                type="text"
                value={scheduleText}
                onChange={(e) => setScheduleText(e.target.value)}
                className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Links de transmissões anteriores
              </label>
              <input aria-label="Links de transmissões anteriores"
                type="url"
                value={pastLiveLinks}
                onChange={(e) => setPastLiveLinks(e.target.value)}
                className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Portfólio ou apresentação
              </label>
              <input aria-label="Portfólio ou apresentação"
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink"
          >
            Enviar Solicitação de Impulso ao Vivo
          </button>
        </form>
      )}

      {subTab === 'campaigns' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {state.liveCampaigns.map((camp) => {
              const scoreOk = activeCreatorScore >= camp.minScoreRequired;
              return (
                <div
                  key={camp.id}
                  className="rounded-xl border border-line bg-white p-5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-brand">
                        {camp.sellerName} · Patrocínio: {camp.sponsor}
                      </p>
                      <h3 className="text-base font-bold text-ink">{camp.title}</h3>
                      <p className="text-xs text-faint">{camp.productName}</p>
                    </div>
                    <span className="font-mono text-sm font-bold text-success">
                      {camp.commissionPct}% comissão
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-subtle p-3 text-xs font-mono tabular-nums">
                    <div>
                      <span className="font-sans text-faint block">Subsídio</span>
                      <span className="font-bold text-ink">{camp.subsidyPct}%</span>
                    </div>
                    <div>
                      <span className="font-sans text-faint block">Bônus conclusão</span>
                      <span className="font-bold text-brand-strong">
                        {camp.completionBonusCC} CC + {formatBRL(camp.cashBonusBrl)}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-faint block">Pontuação mínima</span>
                      <span className="font-bold text-ink">{camp.minScoreRequired} pts</span>
                    </div>
                  </div>

                  <p className="text-xs font-medium text-muted">
                    {scoreOk && isUnlocked
                      ? 'Elegível para transmitir e registrar transmissões nesta campanha.'
                      : `Requer desbloqueio ao vivo e Pontuação ≥ ${camp.minScoreRequired} pts.`}
                  </p>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleBroadcastSubmit}
            className="rounded-xl border border-line bg-white p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Video className="h-4 w-4 text-brand" />
              <h3 className="text-sm font-bold text-ink">
                Registrar Transmissão ao Vivo para Validação
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-muted">
                  Campanha patrocinada *
                </label>
                <select aria-label="Campanha patrocinada"
                  value={campaignId}
                  onChange={(e) => setCampaignId(e.target.value)}
                  className="w-full rounded-lg border border-line-strong bg-white px-3 py-2 text-sm text-ink"
                >
                  {state.liveCampaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-muted">
                  Link da Transmissão / Gravação no TikTok *
                </label>
                <input aria-label="Link da Transmissão / Gravação no TikTok"
                  type="url"
                  required
                  value={liveUrl}
                  onChange={(e) => setLiveUrl(e.target.value)}
                  placeholder="https://www.tiktok.com/@seuperfil/live/..."
                  className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Duração (min)
                </label>
                <input aria-label="Duração (min)"
                  type="number"
                  min={20}
                  value={liveDuration}
                  onChange={(e) => setLiveDuration(Number(e.target.value))}
                  className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm font-mono text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Pico de espectadores
                </label>
                <input aria-label="Pico de espectadores"
                  type="number"
                  min={1}
                  value={peakViewers}
                  onChange={(e) => setPeakViewers(Number(e.target.value))}
                  className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm font-mono text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Vendas estimadas (R$)
                </label>
                <input aria-label="Vendas estimadas (R$)"
                  type="number"
                  min={0}
                  step="0.01"
                  value={estimatedGmv}
                  onChange={(e) => setEstimatedGmv(Number(e.target.value))}
                  className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm font-mono text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Observações</label>
                <input aria-label="Observações"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Destaques da transmissão"
                  className="w-full rounded-lg border border-line-strong px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>

            <button
              type="submit"
              className="rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
            >
              Enviar Transmissão para Validação
            </button>
          </form>

          <div className="rounded-xl border border-line bg-white p-5">
            <h3 className="text-sm font-semibold text-ink mb-3">
              Minhas Transmissões Registradas
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-faint">
                    <th className="py-2 pr-3 font-semibold">Campanha</th>
                    <th className="py-2 px-3 font-semibold">Duração · Pico</th>
                    <th className="py-2 px-3 font-semibold">Vendas Est.</th>
                    <th className="py-2 px-3 font-semibold">Recompensa</th>
                    <th className="py-2 pl-3 font-semibold">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {myBroadcasts.map((lb) => (
                    <tr key={lb.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-ink">{lb.campaignTitle}</p>
                        <a
                          href={safeHttpHref(lb.liveUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand hover:underline"
                        >
                          Ver transmissão · {formatDateTimeBR(lb.createdAt)}
                        </a>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {lb.durationMinutes} min · {lb.peakViewers} espectadores
                      </td>
                      <td className="py-2.5 px-3 font-mono">{formatBRL(lb.estimatedGmvBrl)}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-success">
                        {lb.ccAwarded > 0 ? `+${lb.ccAwarded} CC · +${lb.dailyPointsAwarded} pts` : '—'}
                      </td>
                      <td className="py-2.5 pl-3 font-semibold uppercase text-muted">
                        {lb.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
