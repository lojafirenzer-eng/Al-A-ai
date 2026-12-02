import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Flame,
  ShieldCheck,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { computeCreatorScore, getScoreLevel } from '../../state/scoreEngine.ts';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { formatBRL, formatDateBR, formatDateTimeBR } from '../../lib/format.ts';
import { CreatorScoreEmblem, SCORE_BENEFIT_MATRIX } from '../CreatorScoreEmblem.tsx';

export type RankingHubSection = 'podium' | 'score' | 'general';

interface RankingChallengesTabProps {
  onNavigateTab: (tab: string) => void;
  initialSection?: RankingHubSection;
  navigationNonce?: number;
}

export function RankingChallengesTab({
  onNavigateTab,
  initialSection = 'podium',
  navigationNonce = 0,
}: RankingChallengesTabProps) {
  const { state, activeCreator, activeCreatorScore, activeCreatorLevel, contestScoreEvent } =
    useCreatorRewardsStore();

  const [section, setSection] = useState<RankingHubSection>(initialSection);
  const [contestingId, setContestingId] = useState<string | null>(null);
  const [contestReason, setContestReason] = useState('');

  useEffect(() => {
    if (navigationNonce === 0) return;
    setSection(initialSection);
  }, [initialSection, navigationNonce]);

  const sortedLevels = [...state.scoreLevels].sort((a, b) => a.minScore - b.minScore);
  const nextLevel = sortedLevels.find((l) => l.minScore > activeCreatorScore);
  const pointsToNext = nextLevel ? Math.max(0, nextLevel.minScore - activeCreatorScore) : 0;
  const levelSpan = nextLevel
    ? Math.max(1, nextLevel.minScore - activeCreatorLevel.minScore)
    : 1;
  const progressWithinLevel = nextLevel
    ? Math.min(
        100,
        Math.max(0, Math.round(((activeCreatorScore - activeCreatorLevel.minScore) / levelSpan) * 100))
      )
    : 100;

  const dailyRanking = [...state.creators]
    .filter((c) => c.verificationStatus === 'Aprovado')
    .sort(
      (a, b) =>
        (b.dailyVideosToday || 0) - (a.dailyVideosToday || 0) ||
        b.dailyPointsToday - a.dailyPointsToday ||
        b.validVideosTotal - a.validVideosTotal
    );

  const myDailyRank = dailyRanking.findIndex((c) => c.id === activeCreator.id) + 1;

  const generalRanking = [...state.creators]
    .filter((c) => c.verificationStatus === 'Aprovado')
    .map((c) => {
      const score = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
      const level = getScoreLevel(score, state.scoreLevels);
      return { creator: c, score, level };
    })
    .sort((a, b) => b.score - a.score || b.creator.gmvTotalBrl - a.creator.gmvTotalBrl)
    .slice(0, 10);

  const myEvents = state.scoreEvents.filter((e) => e.creatorId === activeCreator.id);

  const prizes = [
    state.dailyTop3Config.firstPlaceBrl,
    state.dailyTop3Config.secondPlaceBrl,
    state.dailyTop3Config.thirdPlaceBrl,
  ];

  const indicators = [
    {
      key: 'videoQuality',
      label: 'Qualidade dos vídeos',
      weight: state.scoreWeights.videoQuality,
      value: activeCreator.scoreIndicators.videoQuality,
      tip: 'Publique vídeos 9:16 com gancho nos 3 primeiros segundos, boa iluminação e Nota de Qualidade ≥ 85.',
      ctaLabel: 'Enviar vídeo',
      targetTab: 'submit',
    },
    {
      key: 'consistency',
      label: 'Consistência e regularidade',
      weight: state.scoreWeights.consistency,
      value: activeCreator.scoreIndicators.consistency,
      tip: 'Mantenha ritmo frequente de vídeos válidos aprovados ao longo da semana para subir no Pódio Diário.',
      ctaLabel: 'Ver produtos',
      targetTab: 'products',
    },
    {
      key: 'commercial',
      label: 'Desempenho comercial (vendas e cliques)',
      weight: state.scoreWeights.commercial,
      value: activeCreator.scoreIndicators.commercial,
      tip: 'Escolha produtos com alta taxa de conversão na Classificação de Lojas e use o link oficial no carrinho.',
      ctaLabel: 'Abrir lojas',
      targetTab: 'stores',
    },
    {
      key: 'compliance',
      label: 'Cumprimento das campanhas',
      weight: state.scoreWeights.compliance,
      value: activeCreator.scoreIndicators.compliance,
      tip: 'Respeite as diretrizes das marcas, evite infrações e mantenha boas avaliações dos lojistas.',
      ctaLabel: 'Ver regras',
      targetTab: 'community',
    },
    {
      key: 'liveQuality',
      label: 'Qualidade das transmissões ao vivo',
      weight: state.scoreWeights.liveQuality,
      value: activeCreator.scoreIndicators.liveQuality,
      tip: 'Alcance 5+ vídeos válidos para liberar transmissões ao vivo e acumule pontos extras por transmissão validada.',
      ctaLabel: 'Recompensas ao Vivo',
      targetTab: 'live',
    },
  ];

  // Identify the indicator with the biggest weighted room for improvement
  const topImprovementFocus = [...indicators].sort(
    (a, b) => (100 - b.value) * b.weight - (100 - a.value) * a.weight
  )[0];

  const milestones = [
    {
      title: nextLevel
        ? `Alcançar Nível ${nextLevel.name} (${nextLevel.minScore} pts)`
        : 'Nível Máximo Diamante alcançado',
      detail: nextLevel
        ? `Faltam ${pointsToNext} pts para desbloquear: ${nextLevel.benefitsSummary}`
        : 'Prioridade máxima em amostras, Impulso ao Vivo VIP e bônus especiais.',
      progress: nextLevel
        ? Math.min(100, Math.round((activeCreatorScore / nextLevel.minScore) * 100))
        : 100,
      ctaLabel: 'Enviar vídeo com alta qualidade',
      targetTab: 'submit',
    },
    {
      title: 'Subir para 5+ vídeos válidos para liberar Transmissões ao Vivo',
      detail: `${activeCreator.validVideosTotal} vídeo(s) válido(s) até agora · 5 vídeos ou revisão antecipada.`,
      progress: Math.min(100, Math.round((activeCreator.validVideosTotal / 5) * 100)),
      ctaLabel: 'Acessar Recompensas ao Vivo',
      targetTab: 'live',
    },
    {
      title: 'Participar do próximo Leilão ou Resgate de Amostra',
      detail: `Saldo atual de ${state.creditBalanceCC} Moedas de Criador disponível na Central e Carteira de Recompensas.`,
      progress: Math.min(100, Math.round((state.creditBalanceCC / 50) * 100)),
      ctaLabel: 'Ir para Central de Recompensas',
      targetTab: 'marketplace',
    },
  ];

  function handleSubmitContest(eventId: string) {
    if (!contestReason.trim()) return;
    contestScoreEvent(eventId, contestReason);
    setContestingId(null);
    setContestReason('');
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-ink">
          Classificação, Desafios e Pontuação do Criador
        </h1>
        <p className="mt-1 text-sm text-muted max-w-3xl">
          Acompanhe sua Pontuação do Criador, veja exatamente o que fazer para subir de nível e
          desbloquear benefícios, dispute o Pódio Diário e conclua desafios ativos.
        </p>
      </div>

      {/* ALWAYS-VISIBLE SCORE & PROGRESS STRIP RIGHT INSIDE CLASSIFICAÇÃO E DESAFIOS */}
      <div className="rounded-xl border border-line bg-white p-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-center">
          {/* Current Score & Emblem */}
          <div className="lg:col-span-4 flex items-center gap-4">
            <CreatorScoreEmblem levelId={activeCreatorLevel.id} size="md" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-brand-strong">
                Sua Pontuação · Nível {activeCreatorLevel.name}
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-ink">
                {activeCreatorScore}{' '}
                <span className="text-xs font-normal text-faint">/ 1.000 pts</span>
              </p>
              <p className="text-xs text-faint font-mono tabular-nums">
                Pódio hoje: #{myDailyRank || '—'} ({activeCreator.dailyVideosToday || 0} víd.) ·
                Infrações: {activeCreator.strikes}/3
              </p>
            </div>
          </div>

          {/* Progress toward next level & benefits */}
          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-subtle pt-4 lg:pt-0 lg:pl-5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">
                {nextLevel ? `Progresso para ${nextLevel.name}` : 'Nível máximo alcançado'}
              </span>
              <span className="font-mono font-bold tabular-nums text-brand-strong">
                {nextLevel ? `Faltam ${pointsToNext} pts` : '100%'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded bg-subtle">
              <div
                className="h-full bg-brand transition-all"
                style={{ width: `${progressWithinLevel}%` }}
              />
            </div>
            <p className="text-xs text-muted leading-relaxed">
              {nextLevel ? (
                <>
                  <strong className="text-ink">Próximo benefício:</strong>{' '}
                  {nextLevel.benefitsSummary}
                </>
              ) : (
                activeCreatorLevel.benefitsSummary
              )}
            </p>
          </div>

          {/* Fastest way to improve right now */}
          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-subtle pt-4 lg:pt-0 lg:pl-5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-success">
                <TrendingUp className="h-3.5 w-3.5 text-success" />
                Onde mais ganhar pontos agora
              </span>
              <span className="font-mono tabular-nums text-faint">
                {topImprovementFocus.value}/100
              </span>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              <strong className="text-ink">{topImprovementFocus.label}:</strong>{' '}
              {topImprovementFocus.tip}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
              <button
                type="button"
                onClick={() => onNavigateTab(topImprovementFocus.targetTab)}
                className="inline-flex items-center gap-1 font-semibold text-success hover:text-success whitespace-nowrap"
              >
                {topImprovementFocus.ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
              </button>
              {section !== 'score' && (
                <button
                  type="button"
                  onClick={() => setSection('score')}
                  className="font-semibold text-brand hover:text-brand-strong whitespace-nowrap"
                >
                  Ver todos os benefícios e indicadores →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Integrated Sub-navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-subtle p-1">
          <button
            type="button"
            onClick={() => setSection('podium')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              section === 'podium'
                ? 'bg-white text-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            Pódio Diário e Desafios ({state.challenges.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('score')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              section === 'score'
                ? 'bg-white text-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Minha Pontuação, Melhoria e Benefícios
          </button>
          <button
            type="button"
            onClick={() => setSection('general')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              section === 'general'
                ? 'bg-white text-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            Classificação Geral (Top 10)
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: PÓDIO DIÁRIO E DESAFIOS                                        */}
      {/* ===================================================================== */}
      {section === 'podium' && (
        <div className="space-y-6">
          {/* PÓDIO DIÁRIO */}
          <div className="rounded-xl border border-line bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-warning" />
                  <h2 className="text-lg font-bold text-ink">
                    Pódio Diário de Criadores — Premiação por Vídeos do Dia
                  </h2>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Premiação automática aos 3 criadores que mais postaram vídeos válidos e aprovados
                  no dia (desempate por pontos diários · fechamento às 23h59 no{' '}
                  <span className="font-semibold text-ink">
                    {state.dailyTop3Config.timezone === 'America/Sao_Paulo'
                      ? 'Horário de Brasília'
                      : state.dailyTop3Config.timezone}
                  </span>{' '}
                  · orçamento:{' '}
                  <strong className="font-mono tabular-nums text-success">
                    {formatBRL(state.dailyTop3Config.dailyBudgetBrl)}
                  </strong>
                  ). Sem solicitação de saque via Pix.
                </p>
              </div>
              <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                <span className="rounded border border-warning/25 bg-warning-soft px-2.5 py-1 font-bold text-warning">
                  1º {formatBRL(state.dailyTop3Config.firstPlaceBrl)}
                </span>
                <span className="rounded border border-line bg-subtle px-2.5 py-1 font-bold text-ink">
                  2º {formatBRL(state.dailyTop3Config.secondPlaceBrl)}
                </span>
                <span className="rounded border border-warning/25 bg-warning-soft px-2.5 py-1 font-bold text-warning">
                  3º {formatBRL(state.dailyTop3Config.thirdPlaceBrl)}
                </span>
              </div>
            </div>

            {/* Visual 3-place Podium */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:items-end">
              {dailyRanking[1] && (
                <div className="order-2 md:order-1 rounded-xl border border-line bg-subtle p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-muted">2º Lugar</span>
                    <span className="font-mono text-sm font-bold tabular-nums text-success">
                      {formatBRL(state.dailyTop3Config.secondPlaceBrl)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-ink">{dailyRanking[1].name}</p>
                  <p className="text-xs text-faint">
                    {dailyRanking[1].tiktokHandle} ·{' '}
                    <strong className="font-mono tabular-nums text-success">
                      {dailyRanking[1].dailyVideosToday || 0} vídeos hoje
                    </strong>{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums text-brand-strong">
                      {dailyRanking[1].dailyPointsToday} pts
                    </span>
                  </p>
                </div>
              )}

              {dailyRanking[0] && (
                <div className="order-1 md:order-2 rounded-xl border-2 border-warning/25 bg-warning-soft/60 p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-warning">
                      1º Lugar · Líder do Dia
                    </span>
                    <span className="font-mono text-base font-bold tabular-nums text-success">
                      {formatBRL(state.dailyTop3Config.firstPlaceBrl)}
                    </span>
                  </div>
                  <p className="mt-2 text-base font-bold text-ink">{dailyRanking[0].name}</p>
                  <p className="text-xs text-muted">
                    {dailyRanking[0].tiktokHandle} ·{' '}
                    <strong className="font-mono tabular-nums text-success">
                      {dailyRanking[0].dailyVideosToday || 0} vídeos hoje
                    </strong>{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums text-brand-strong">
                      {dailyRanking[0].dailyPointsToday} pts
                    </span>
                  </p>
                </div>
              )}

              {dailyRanking[2] && (
                <div className="order-3 rounded-xl border border-warning/25 bg-warning-soft/40 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-warning">3º Lugar</span>
                    <span className="font-mono text-sm font-bold tabular-nums text-success">
                      {formatBRL(state.dailyTop3Config.thirdPlaceBrl)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-ink">{dailyRanking[2].name}</p>
                  <p className="text-xs text-faint">
                    {dailyRanking[2].tiktokHandle} ·{' '}
                    <strong className="font-mono tabular-nums text-success">
                      {dailyRanking[2].dailyVideosToday || 0} vídeos hoje
                    </strong>{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums text-brand-strong">
                      {dailyRanking[2].dailyPointsToday} pts
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg border border-subtle bg-subtle p-3 text-xs sm:grid-cols-5">
              <div>
                <span className="text-faint block">Vídeo aprovado</span>
                <span className="font-mono font-bold tabular-nums text-ink">
                  +{state.dailyTop3Config.pointsVideoApproved} pts
                </span>
              </div>
              <div>
                <span className="text-faint block">Qualidade ≥ 90</span>
                <span className="font-mono font-bold tabular-nums text-ink">
                  +{state.dailyTop3Config.pointsExceptionalQuality} pts
                </span>
              </div>
              <div>
                <span className="text-faint block">Campanha concluída</span>
                <span className="font-mono font-bold tabular-nums text-ink">
                  +{state.dailyTop3Config.pointsCampaignCompleted} pts
                </span>
              </div>
              <div>
                <span className="text-faint block">Transmissão validada</span>
                <span className="font-mono font-bold tabular-nums text-ink">
                  +{state.dailyTop3Config.pointsLiveValid} pts
                </span>
              </div>
              <div>
                <span className="text-faint block">Meta comercial</span>
                <span className="font-mono font-bold tabular-nums text-ink">
                  +{state.dailyTop3Config.pointsCommercialGoal} pts
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-subtle/70 p-3.5 text-xs text-muted">
              <p className="font-semibold text-ink mb-1">
                Regras oficiais do Pódio Diário (Top 3)
              </p>
              <p>
                Contabilização diária em{' '}
                <span className="font-mono">{state.dailyTop3Config.timezone}</span> · Critério
                principal: maior quantidade de vídeos válidos aprovados no dia (desempate por
                pontos diários) · Máx. 3 vídeos premiados por produto/dia · Vídeos duplicados,
                reprovados ou suspeitos de fraude não pontuam · Premiação creditada automaticamente
                após fechamento diário (sem saque manual via Pix).
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-faint">
                    <th className="py-2 pr-3 font-semibold">Posição</th>
                    <th className="py-2 px-3 font-semibold">Criador</th>
                    <th className="py-2 px-3 font-semibold">Nível · Pontuação</th>
                    <th className="py-2 px-3 font-semibold">Vídeos Válidos Hoje</th>
                    <th className="py-2 px-3 font-semibold">Pontos Hoje</th>
                    <th className="py-2 pl-3 font-semibold">Prêmio Diário</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {dailyRanking.map((c, idx) => {
                    const isMe = c.id === activeCreator.id;
                    const prize = idx < 3 ? prizes[idx] : 0;
                    const cScore = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
                    const cLevel = getScoreLevel(cScore, state.scoreLevels);
                    return (
                      <tr key={c.id} className={isMe ? 'bg-brand-soft/50' : ''}>
                        <td className="py-2.5 pr-3 font-mono font-bold tabular-nums text-ink">
                          #{idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-ink">
                          {c.name} <span className="text-faint">· {c.tiktokHandle}</span>
                          {isMe && (
                            <span className="ml-1.5 text-brand-strong font-semibold">(Você)</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-muted">
                          <span className="font-sans font-semibold text-brand-strong">
                            {cLevel.name}
                          </span>{' '}
                          · {cScore} pts
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-success">
                          {c.dailyVideosToday || 0} vídeos
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold tabular-nums text-brand-strong">
                          {c.dailyPointsToday} pts
                        </td>
                        <td className="py-2.5 pl-3 font-mono font-semibold tabular-nums text-success">
                          {prize > 0 ? formatBRL(prize) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {state.dailyClosures.length > 0 && (
              <div className="border-t border-subtle pt-3">
                <p className="text-xs font-semibold text-muted mb-2">
                  Últimos fechamentos diários ({state.dailyClosures.length})
                </p>
                <div className="space-y-1.5 text-xs text-muted">
                  {state.dailyClosures.slice(0, 3).map((dc) => (
                    <div key={dc.id} className="flex flex-wrap justify-between gap-2">
                      <span>
                        <strong>{formatDateBR(dc.dateLabel)}:</strong>{' '}
                        {dc.winners
                          .map(
                            (w) =>
                              `${w.position}º ${w.creatorName} (${
                                w.dailyVideos !== undefined ? `${w.dailyVideos} víd. · ` : ''
                              }${formatBRL(w.prizeBrl)})`
                          )
                          .join(' · ')}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-success">
                        Premiação diária: {formatBRL(dc.totalPaidBrl)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* DESAFIOS DOS CRIADORES */}
          <div className="rounded-xl border border-line bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-success" />
              <h2 className="text-lg font-bold text-ink">Desafios dos Criadores</h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {state.challenges.map((chg) => {
                const pct = Math.min(
                  100,
                  Math.round((chg.currentProgress / Math.max(1, chg.targetProgress)) * 100)
                );
                return (
                  <div
                    key={chg.id}
                    className="rounded-xl border border-line bg-subtle/60 p-4 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-brand-strong">
                          Desafio {chg.period === 'diario' ? 'Diário' : 'Semanal'}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-success">
                          {chg.rewardType === 'CC'
                            ? `+${chg.rewardAmount} CC`
                            : `+${formatBRL(chg.rewardAmount)}`}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-bold text-ink">{chg.title}</h3>
                      <p className="mt-1 text-xs text-muted">{chg.description}</p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono tabular-nums">
                        <span className="font-sans text-faint">{chg.metricLabel}</span>
                        <span className="font-semibold text-ink">
                          {chg.currentProgress} / {chg.targetProgress}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded bg-line">
                        <div
                          className={`h-full ${
                            chg.status === 'concluido' ? 'bg-success' : 'bg-brand'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-faint">
                        <span>Patrocínio: {chg.sponsor}</span>
                        <span
                          className={`font-semibold ${
                            chg.status === 'concluido' ? 'text-success' : 'text-muted'
                          }`}
                        >
                          {chg.status === 'concluido' ? 'Concluído' : 'Em andamento'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: MINHA PONTUAÇÃO, COMO MELHORAR E BENEFÍCIOS                    */}
      {/* ===================================================================== */}
      {section === 'score' && (
        <div className="space-y-6">
          {/* Overview + 5 Weighted Indicators with actionable improvement tips */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-line bg-white p-6 flex flex-col justify-between">
              <div className="flex items-center gap-4">
                <CreatorScoreEmblem levelId={activeCreatorLevel.id} size="lg" />
                <div>
                  <p className="text-xs font-semibold text-brand">Nível Atual</p>
                  <h2 className="text-xl font-bold text-ink">{activeCreatorLevel.name}</h2>
                  <p className="text-xs font-mono text-faint tabular-nums">
                    Faixa {activeCreatorLevel.minScore}–{activeCreatorLevel.maxScore} pts
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-xs text-muted mb-1.5">
                  <span>Progresso na escala global</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {Math.round((activeCreatorScore / 1000) * 100)}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded bg-subtle">
                  <div
                    className="h-full bg-brand transition-all"
                    style={{ width: `${Math.min(100, (activeCreatorScore / 1000) * 100)}%` }}
                  />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  <strong className="text-ink">Benefícios ativos no seu nível:</strong>{' '}
                  {activeCreatorLevel.benefitsSummary}
                </p>
              </div>

              <div className="mt-5 border-t border-subtle pt-4 text-xs text-faint flex items-center justify-between">
                <span>Infrações ativas:</span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {activeCreator.strikes} / 3
                </span>
              </div>
            </div>

            <div className="lg:col-span-2 rounded-xl border border-line bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-base font-semibold text-ink">
                    Composição da Pontuação e Como Melhorar Cada Pilar
                  </h3>
                  <p className="text-xs text-faint">
                    A pontuação reflete histórico e qualidade real — nunca pode ser comprada com
                    Moedas de Criador.
                  </p>
                </div>
                <span className="text-xs text-faint font-mono">Soma dos pesos: 100%</span>
              </div>

              <div className="space-y-4">
                {indicators.map((ind) => (
                  <div key={ind.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-ink">
                        {ind.label}{' '}
                        <span className="text-xs font-normal text-faint font-mono">
                          · Peso {ind.weight}%
                        </span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-ink">
                        {ind.value} / 100
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-subtle">
                      <div
                        className={`h-full transition-all ${
                          ind.value >= 80
                            ? 'bg-success'
                            : ind.value >= 60
                            ? 'bg-brand'
                            : 'bg-warning'
                        }`}
                        style={{ width: `${ind.value}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-faint">
                      <span>{ind.tip}</span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab(ind.targetTab)}
                        className="font-semibold text-brand hover:underline whitespace-nowrap shrink-0"
                      >
                        {ind.ctaLabel} →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Levels Showcase + Comparison Matrix */}
          <div className="rounded-xl border border-line bg-white p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-ink">
                Níveis de Qualificação e Matriz de Benefícios
              </h3>
              <p className="text-xs text-faint">
                Subir de nível libera acesso direto a amostras exclusivas, subsídios e convites
                prioritários.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {sortedLevels.map((lvl) => {
                const isCurrent = lvl.id === activeCreatorLevel.id;
                const isUnlocked = activeCreatorScore >= lvl.minScore;
                return (
                  <div
                    key={lvl.id}
                    className={`rounded-xl border p-4 transition ${
                      isCurrent
                        ? 'border-brand bg-brand-soft/40'
                        : 'border-line bg-subtle/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <CreatorScoreEmblem levelId={lvl.id} size="md" />
                      <div>
                        <p className="text-sm font-bold text-ink">{lvl.name}</p>
                        <p className="text-xs font-mono text-faint tabular-nums">
                          {lvl.minScore}–{lvl.maxScore} pts
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-muted leading-relaxed">
                      {lvl.benefitsSummary}
                    </p>
                    <p
                      className={`mt-2 text-xs font-semibold ${
                        isCurrent
                          ? 'text-brand-strong'
                          : isUnlocked
                          ? 'text-success'
                          : 'text-faint'
                      }`}
                    >
                      {isCurrent
                        ? 'Seu nível atual'
                        : isUnlocked
                        ? 'Nível já alcançado'
                        : `Faltam ${Math.max(0, lvl.minScore - activeCreatorScore)} pts`}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-faint">
                    <th className="py-2.5 pr-4 font-semibold">Benefício</th>
                    <th className="py-2.5 px-3 font-semibold">Bronze</th>
                    <th className="py-2.5 px-3 font-semibold">Prata</th>
                    <th className="py-2.5 px-3 font-semibold">Ouro</th>
                    <th className="py-2.5 pl-3 font-semibold">Diamante</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle text-muted">
                  {SCORE_BENEFIT_MATRIX.map((row) => (
                    <tr key={row.benefit}>
                      <td className="py-2.5 pr-4 font-medium text-ink">{row.benefit}</td>
                      <td className="py-2.5 px-3">{row.bronze}</td>
                      <td className="py-2.5 px-3">{row.prata}</td>
                      <td className="py-2.5 px-3">{row.ouro}</td>
                      <td className="py-2.5 pl-3 font-medium text-brand-strong">{row.diamante}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Suas Próximas Conquistas */}
          <div className="rounded-xl border border-line bg-white p-6">
            <h3 className="text-base font-semibold text-ink mb-4">
              Suas Próximas Conquistas
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {milestones.map((m) => (
                <div
                  key={m.title}
                  className="rounded-lg border border-line bg-subtle/70 p-4 flex flex-col justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">{m.title}</p>
                    <p className="mt-1 text-xs text-muted">{m.detail}</p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded bg-line">
                      <div
                        className="h-full bg-success"
                        style={{ width: `${m.progress}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab(m.targetTab)}
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:text-brand-strong"
                  >
                    {m.ctaLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Regras de Integridade + Histórico de Eventos & Contestação */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-line bg-white p-5 space-y-3">
              <div className="flex items-center gap-2 text-ink font-semibold text-sm">
                <ShieldCheck className="h-4 w-4 text-success" />
                Regras de Proteção e Integridade
              </div>
              <ul className="space-y-2 text-xs text-muted leading-relaxed">
                <li>
                  • Criadores iniciantes recebem pontuação base neutra sem penalização por baixa
                  audiência inicial.
                </li>
                <li>
                  • Moedas de Criador (CC) nunca alteram ou compram a Pontuação do Criador.
                </li>
                <li>
                  • Penalizações decorrentes de revisão humana ou avaliações podem ser contestadas
                  ao lado.
                </li>
                <li>
                  • Avaliações de lojistas são ponderadas conforme o histórico de entrega da
                  campanha.
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 rounded-xl border border-line bg-white p-5">
              <h3 className="text-sm font-semibold text-ink mb-3">
                Histórico de Eventos da Pontuação e Contestações
              </h3>
              <div className="space-y-3">
                {myEvents.map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-line p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            ev.delta >= 0 ? 'text-success' : 'text-danger'
                          }`}
                        >
                          {ev.delta >= 0 ? `+${ev.delta}` : ev.delta} pts
                        </span>
                        <span className="text-faint">·</span>
                        <span className="font-medium text-ink">{ev.reason}</span>
                      </div>
                      <span className="font-mono tabular-nums text-faint">
                        {formatDateTimeBR(ev.createdAt)}
                      </span>
                    </div>

                    {ev.delta < 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-2">
                        {ev.contestationStatus === 'none' ? (
                          contestingId === ev.id ? (
                            <div className="flex w-full items-center gap-2">
                              <input aria-label="Explique sua justificativa para revisão do administrador..."
                                type="text"
                                value={contestReason}
                                onChange={(e) => setContestReason(e.target.value)}
                                placeholder="Explique sua justificativa para revisão do administrador..."
                                className="flex-1 rounded-lg border border-line-strong px-2.5 py-1.5 text-xs text-ink"
                              />
                              <button
                                type="button"
                                onClick={() => handleSubmitContest(ev.id)}
                                className="rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-white hover:bg-ink whitespace-nowrap"
                              >
                                Enviar
                              </button>
                              <button
                                type="button"
                                onClick={() => setContestingId(null)}
                                className="rounded-lg border border-line-strong px-2.5 py-1.5 text-xs text-muted whitespace-nowrap"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setContestingId(ev.id)}
                              className="inline-flex items-center gap-1 font-medium text-warning hover:text-warning"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Contestar penalização
                            </button>
                          )
                        ) : (
                          <span className="font-medium text-brand-strong">
                            Situação da contestação: {ev.contestationStatus.toUpperCase()}
                            {ev.contestationReason ? ` · "${ev.contestationReason}"` : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: CLASSIFICAÇÃO GERAL TOP 10 + DIRETÓRIO DE NÍVEIS               */}
      {/* ===================================================================== */}
      {section === 'general' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-line bg-white p-6">
            <div className="flex items-center gap-2 mb-4">
              <Award className="h-5 w-5 text-brand" />
              <h2 className="text-lg font-bold text-ink">
                Classificação Geral — 10 Melhores da Rede
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-faint">
                    <th className="py-2 pr-3 font-semibold">#</th>
                    <th className="py-2 px-3 font-semibold">Criador</th>
                    <th className="py-2 px-3 font-semibold">Nível</th>
                    <th className="py-2 px-3 font-semibold">Pontuação</th>
                    <th className="py-2 px-3 font-semibold">Vídeos · Transmissões</th>
                    <th className="py-2 pl-3 font-semibold">Vendas Geradas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {generalRanking.map(({ creator, score, level }, index) => {
                    const isMe = creator.id === activeCreator.id;
                    return (
                      <tr key={creator.id} className={isMe ? 'bg-brand-soft/50' : ''}>
                        <td className="py-2.5 pr-3 font-mono font-bold tabular-nums text-ink">
                          #{index + 1}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-ink">
                          {creator.name}{' '}
                          <span className="text-faint">· {creator.tiktokHandle}</span>
                          {isMe && (
                            <span className="ml-1.5 text-brand-strong font-semibold">(Você)</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-brand-strong">{level.name}</td>
                        <td className="py-2.5 px-3 font-mono font-bold tabular-nums">{score} pts</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-muted">
                          {creator.validVideosTotal} vídeos · {creator.liveCount} transmissões
                        </td>
                        <td className="py-2.5 pl-3 font-mono font-semibold tabular-nums text-success">
                          {formatBRL(creator.gmvTotalBrl)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-white p-5">
            <h3 className="text-sm font-semibold text-ink mb-3">
              Diretório de Criadores e Níveis na Rede ({state.creators.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-faint">
                    <th className="py-2 pr-4 font-semibold">Criador</th>
                    <th className="py-2 px-3 font-semibold">Situação</th>
                    <th className="py-2 px-3 font-semibold">Pontuação</th>
                    <th className="py-2 px-3 font-semibold">Nível</th>
                    <th className="py-2 pl-3 font-semibold">Vídeos / Transmissões</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {state.creators.map((c) => {
                    const sc = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
                    const lv = getScoreLevel(sc, state.scoreLevels);
                    return (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-4 font-medium text-ink">
                          {c.name} <span className="text-faint">· {c.tiktokHandle}</span>
                        </td>
                        <td className="py-2.5 px-3 text-muted">{c.verificationStatus}</td>
                        <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-ink">
                          {sc}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-brand-strong">{lv.name}</td>
                        <td className="py-2.5 pl-3 font-mono tabular-nums text-muted">
                          {c.validVideosTotal} vídeos · {c.liveCount} transmissões
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
