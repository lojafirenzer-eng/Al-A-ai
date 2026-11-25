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
          <h1 className="text-2xl font-bold text-slate-900">
            Recompensas ao Vivo — Do vídeo à transmissão
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Desbloqueie transmissões patrocinadas, solicite Impulso ao Vivo e acumule Moedas de
            Criador, bônus financeiros e pontos no Pódio Diário.
          </p>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-5 py-3 text-right">
          <p className="text-xs font-medium text-indigo-800">Clube ao Vivo</p>
          <p className="text-lg font-bold text-indigo-950">{club.name}</p>
          <p className="font-mono text-xs text-indigo-700 tabular-nums">
            {totalLiveCount} transmissão(ões) validada(s)
            {club.nextName ? ` · Próximo: ${club.nextName} (${club.nextTarget})` : ''}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('overview')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            subTab === 'overview'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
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
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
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
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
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
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Caminho 1 · Progressão natural
              </p>
              <h3 className="mt-1 text-base font-bold text-slate-900">
                5 ou mais vídeos válidos aprovados
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Você possui{' '}
                <strong className="font-mono text-slate-900">
                  {activeCreator.validVideosTotal} vídeo(s)
                </strong>{' '}
                válido(s).{' '}
                {unlockedByVideos
                  ? 'Requisito cumprido: elegível a campanhas ao vivo.'
                  : `Faltam ${Math.max(0, 5 - activeCreator.validVideosTotal)} vídeo(s).`}
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded bg-slate-100">
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${Math.min(100, (activeCreator.validVideosTotal / 5) * 100)}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Caminho 2 · Revisão antecipada de potencial
              </p>
              <h3 className="mt-1 text-base font-bold text-slate-900">
                Solicitação de Impulso ao Vivo com portfólio
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Mesmo antes de 5 vídeos, envie links de transmissões passadas e portfólio para
                liberação por mérito pelo lojista ou administrador.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('boost')}
                className="mt-3 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Abrir solicitação de Impulso ao Vivo
              </button>
            </div>
          </div>

          {/* 4 Live Club Tiers */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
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
                        ? 'border-indigo-500 bg-indigo-50/50'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900">{tier.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{tier.req}</p>
                    <p className="mt-2 font-mono text-xs font-semibold text-emerald-700">
                      {tier.bonus}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Minhas Solicitações de Impulso ao Vivo */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Minhas Solicitações de Impulso ao Vivo ({myBoosts.length})
            </h3>
            {myBoosts.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhuma solicitação registrada ainda.</p>
            ) : (
              <div className="space-y-3">
                {myBoosts.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-slate-200 p-3.5 text-xs flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {b.format} · {b.plannedLives} transmissões de {b.durationMinutes} min
                      </p>
                      <p className="text-slate-600 mt-0.5">
                        Agenda: {b.scheduleText} · Patrocinador: {b.sponsor} · Orçamento:{' '}
                        <span className="font-mono font-semibold">
                          {formatBRL(b.allocatedBudgetBrl)}
                        </span>
                      </p>
                      {b.counterNote && (
                        <p className="mt-1 text-indigo-700">Observação: {b.counterNote}</p>
                      )}
                    </div>
                    <span
                      className={`font-semibold uppercase ${
                        b.status === 'aprovada'
                          ? 'text-emerald-700'
                          : b.status === 'recusada'
                          ? 'text-red-600'
                          : 'text-amber-700'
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
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 max-w-3xl"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900">Solicitar Impulso ao Vivo</h3>
            <p className="text-xs text-slate-500">
              Solicite apoio do lojista ou da plataforma para potencializar suas transmissões no
              TikTok Shop.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Formato de apoio desejado
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as LiveBoostRequest['format'])}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="Amostra grátis para LIVE">Amostra grátis para transmissão</option>
                <option value="Cupom exclusivo">Cupom exclusivo</option>
                <option value="Subsídio parcial do produto">Subsídio parcial do produto</option>
                <option value="Apoio de produção">Apoio de produção</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Quantidade planejada de transmissões
              </label>
              <select
                value={plannedLives}
                onChange={(e) => setPlannedLives(Number(e.target.value) as 2 | 4 | 8 | 12)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900"
              >
                <option value={2}>2 transmissões</option>
                <option value={4}>4 transmissões</option>
                <option value={8}>8 transmissões</option>
                <option value={12}>12 transmissões</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Duração média (minutos)
              </label>
              <input
                type="number"
                min={30}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Audiência média estimada (espectadores)
              </label>
              <input
                type="number"
                min={20}
                value={estimatedAudience}
                onChange={(e) => setEstimatedAudience(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Frequência e horários planejados
              </label>
              <input
                type="text"
                value={scheduleText}
                onChange={(e) => setScheduleText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Links de transmissões anteriores
              </label>
              <input
                type="url"
                value={pastLiveLinks}
                onChange={(e) => setPastLiveLinks(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Portfólio ou apresentação
              </label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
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
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-indigo-600">
                        {camp.sellerName} · Patrocínio: {camp.sponsor}
                      </p>
                      <h3 className="text-base font-bold text-slate-900">{camp.title}</h3>
                      <p className="text-xs text-slate-500">{camp.productName}</p>
                    </div>
                    <span className="font-mono text-sm font-bold text-emerald-700">
                      {camp.commissionPct}% comissão
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs font-mono tabular-nums">
                    <div>
                      <span className="font-sans text-slate-500 block">Subsídio</span>
                      <span className="font-bold text-slate-900">{camp.subsidyPct}%</span>
                    </div>
                    <div>
                      <span className="font-sans text-slate-500 block">Bônus conclusão</span>
                      <span className="font-bold text-indigo-700">
                        {camp.completionBonusCC} CC + {formatBRL(camp.cashBonusBrl)}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-slate-500 block">Pontuação mínima</span>
                      <span className="font-bold text-slate-900">{camp.minScoreRequired} pts</span>
                    </div>
                  </div>

                  <p className="text-xs font-medium text-slate-600">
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
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Video className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Registrar Transmissão ao Vivo para Validação
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Campanha patrocinada *
                </label>
                <select
                  value={campaignId}
                  onChange={(e) => setCampaignId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {state.liveCampaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Link da Transmissão / Gravação no TikTok *
                </label>
                <input
                  type="url"
                  required
                  value={liveUrl}
                  onChange={(e) => setLiveUrl(e.target.value)}
                  placeholder="https://www.tiktok.com/@seuperfil/live/..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Duração (min)
                </label>
                <input
                  type="number"
                  min={20}
                  value={liveDuration}
                  onChange={(e) => setLiveDuration(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Pico de espectadores
                </label>
                <input
                  type="number"
                  min={1}
                  value={peakViewers}
                  onChange={(e) => setPeakViewers(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Vendas estimadas (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={estimatedGmv}
                  onChange={(e) => setEstimatedGmv(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Observações</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Destaques da transmissão"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              className="rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
            >
              Enviar Transmissão para Validação
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Minhas Transmissões Registradas
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Campanha</th>
                    <th className="py-2 px-3 font-semibold">Duração · Pico</th>
                    <th className="py-2 px-3 font-semibold">Vendas Est.</th>
                    <th className="py-2 px-3 font-semibold">Recompensa</th>
                    <th className="py-2 pl-3 font-semibold">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myBroadcasts.map((lb) => (
                    <tr key={lb.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-slate-900">{lb.campaignTitle}</p>
                        <a
                          href={safeHttpHref(lb.liveUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 hover:underline"
                        >
                          Ver transmissão · {formatDateTimeBR(lb.createdAt)}
                        </a>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {lb.durationMinutes} min · {lb.peakViewers} espectadores
                      </td>
                      <td className="py-2.5 px-3 font-mono">{formatBRL(lb.estimatedGmvBrl)}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700">
                        {lb.ccAwarded > 0 ? `+${lb.ccAwarded} CC · +${lb.dailyPointsAwarded} pts` : '—'}
                      </td>
                      <td className="py-2.5 pl-3 font-semibold uppercase text-slate-700">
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
