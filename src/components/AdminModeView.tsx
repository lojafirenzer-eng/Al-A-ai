import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  History,
  LayoutDashboard,
  Link2,
  Lock,
  LogIn,
  MessageSquare,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { computeCreatorScore, getScoreLevel } from '../state/scoreEngine.ts';
import { CreatorRecord, CreatorTier, ScoreIndicators, ScoreWeights, VideoSubmission } from '../state/types.ts';
import { getProgressiveVideoTier, useCreatorRewardsStore } from '../state/useCreatorRewardsStore.tsx';
import { useFirebaseAuth } from '../state/FirebaseAuthContext.tsx';
import { fetchCreatorPrivateContact } from '../lib/firebaseProductionService.ts';
import { formatBRL, formatDateTimeBR, safeHttpHref } from '../lib/format.ts';
import { formatCreatorTierPtBr } from '../lib/tiktokExternal.ts';
import { AdminCommunityConfigPanel } from './admin/AdminCommunityConfigPanel.tsx';
import { AdminExternalOperationsTab } from './admin/AdminExternalOperationsTab.tsx';
import { AdminMansaryRevenueTab } from './admin/AdminMansaryRevenueTab.tsx';
import { AdminMarketplaceEconomyControls } from './admin/AdminMarketplaceEconomyControls.tsx';
import {
  ConfirmDialog,
  DataTable,
  DetailDrawer,
  KpiCard,
  MansoryAppShell,
  NavGroup,
  PageHeader,
  StatusText,
} from './ui/MansoryUI.tsx';

type AdminTab =
  | 'overview'
  | 'external_ops'
  | 'triage'
  | 'community'
  | 'videos'
  | 'live'
  | 'score'
  | 'appeals'
  | 'mansary_revenue'
  | 'economy';

export function AdminModeView() {
  const { user, authReady, authBusy, isAdmin, adminEmail, demoMode, setDemoMode, signInWithGoogle, logout } =
    useFirebaseAuth();

  const {
    state,
    isProductionLive,
    showLiveArea,
    setShowLiveArea,
    triageCreator,
    reviewVideoDetailed,
    validateLiveBroadcast,
    respondLiveBoost,
    updateScoreWeights,
    updateScoreLevels,
    addAdminScoreEvent,
    resolveScoreContestation,
    resolveClawbackAppeal,
    resolveIpCluster,
    advanceReferralProgress,
    togglePayoutHold,
    undoAuditAction,
  } = useCreatorRewardsStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [auditOpen, setAuditOpen] = useState(false);
  const [liveToggleBusy, setLiveToggleBusy] = useState(false);

  // Filters
  const [creatorFilter, setCreatorFilter] = useState('pendentes');
  const [videoFilter, setVideoFilter] = useState('pendentes');

  // Creator Inspection Drawer (fetches isolated PII in production)
  const [selectedCreator, setSelectedCreator] = useState<CreatorRecord | null>(null);
  const [selectedCreatorPii, setSelectedCreatorPii] = useState<{
    email: string;
    whatsapp: string;
    cpf: string;
    uf: string;
    pixType?: string;
    pixKey?: string;
  } | null>(null);
  const [piiLoading, setPiiLoading] = useState(false);
  const [triageTier, setTriageTier] = useState<CreatorTier>('Produtor IA');
  const [triageRejectReason, setTriageRejectReason] = useState('');
  const [confirmCreatorAction, setConfirmCreatorAction] = useState<'approve' | 'reject' | null>(null);

  // Video Manual Review Drawer
  const [selectedVideo, setSelectedVideo] = useState<VideoSubmission | null>(null);
  const [reviewScore, setReviewScore] = useState('86');
  const [reviewCC, setReviewCC] = useState('3');
  const [reviewDailyPts, setReviewDailyPts] = useState('15');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [confirmVideoDecision, setConfirmVideoDecision] = useState<'aprovar' | 'reprovar' | 'strike' | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  // Score Weights & Levels local editing
  const [weights, setWeights] = useState<ScoreWeights>(state.scoreWeights);
  const [levels, setLevels] = useState(state.scoreLevels);
  const [manualCreatorId, setManualCreatorId] = useState(state.creators[0]?.id || '');
  const [manualInd, setManualInd] = useState<keyof ScoreIndicators>('compliance');
  const [manualDelta, setManualDelta] = useState('5');
  const [manualReason, setManualReason] = useState('Bônus editorial por cumprimento exemplar.');

  const pendingCreators = useMemo(
    () => state.creators.filter((c) => c.verificationStatus === 'Em verificação pela equipe'),
    [state.creators]
  );
  const approvedCreators = useMemo(
    () => state.creators.filter((c) => c.verificationStatus === 'Aprovado'),
    [state.creators]
  );
  const reviewQueueVideos = useMemo(
    () => state.videos.filter((v) => v.status === 'revisao_humana'),
    [state.videos]
  );
  const pendingLives = useMemo(
    () => state.liveBroadcasts.filter((b) => b.status === 'pendente'),
    [state.liveBroadcasts]
  );
  const pendingContestations = useMemo(
    () => state.scoreEvents.filter((e) => e.contestationStatus === 'pendente'),
    [state.scoreEvents]
  );
  const openAlerts = useMemo(
    () =>
      state.ipClusters.filter((c) => c.status === 'aberto').length +
      state.clawbackAppeals.filter((a) => a.status === 'pendente').length,
    [state.ipClusters, state.clawbackAppeals]
  );

  const externalOpsAttention = useMemo(
    () =>
      state.externalOperations.filter(
        (op) =>
          op.divergenceFlag ||
          op.internalStatus.toLowerCase().includes('aguardando configuração')
      ).length,
    [state.externalOperations]
  );

  const totalAgencyRevenueBrl = useMemo(
    () => state.agencyRevenueLedger.reduce((sum, item) => sum + item.amountBrl, 0),
    [state.agencyRevenueLedger]
  );

  const filteredCreators = useMemo(() => {
    if (creatorFilter === 'pendentes') return pendingCreators;
    if (creatorFilter === 'aprovados') return approvedCreators;
    if (creatorFilter === 'recusados') {
      return state.creators.filter((c) => c.verificationStatus === 'Recusado');
    }
    return state.creators;
  }, [state.creators, pendingCreators, approvedCreators, creatorFilter]);

  const filteredVideos = useMemo(() => {
    if (videoFilter === 'pendentes') return reviewQueueVideos;
    if (videoFilter === 'aprovados') return state.videos.filter((v) => v.status === 'aprovado');
    if (videoFilter === 'reprovados') {
      return state.videos.filter((v) => v.status === 'reprovado' || v.status === 'strike');
    }
    return state.videos;
  }, [state.videos, reviewQueueVideos, videoFilter]);

  // STRICT ADMIN RBAC GATE
  if (!authReady) {
    return (
      <div className="mx-auto max-w-md p-6 py-16 text-center text-sm text-gray-500">
        Verificando credenciais administrativas...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-[#FAFAFA] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#060C1E] text-[#38BDF8] shrink-0">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#0F1016]">Acesso Administrativo Restrito</h1>
              <p className="text-xs text-[#6E7080]">
                Somente a conta autorizada pode acessar a gestão global.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5 text-xs text-[#4A4B57] space-y-1.5">
            <p>
              Conta administradora autorizada:{' '}
              <span className="font-mono font-semibold text-[#0F1016]">{adminEmail}</span>
            </p>
            {user && (
              <p>
                Conta conectada no momento:{' '}
                <span className="font-mono text-red-700">{user.email}</span>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {!user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                {authBusy ? 'Conectando...' : 'Entrar com Google (Administrador)'}
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  await logout();
                  await signInWithGoogle();
                }}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#0F1016] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#132652] transition-colors disabled:opacity-60"
              >
                <LogIn className="h-4 w-4 text-[#38BDF8]" />
                Trocar para conta administradora
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  async function openCreatorDrawer(creator: CreatorRecord) {
    setSelectedCreator(creator);
    setTriageTier(creator.tier);
    setTriageRejectReason(creator.rejectionReason || '');
    setSelectedCreatorPii(null);

    if (isProductionLive) {
      setPiiLoading(true);
      try {
        const pii = await fetchCreatorPrivateContact(creator.id);
        setSelectedCreatorPii(pii);
      } catch {
        setSelectedCreatorPii(null);
      } finally {
        setPiiLoading(false);
      }
    }
  }

  function openVideoDrawer(video: VideoSubmission) {
    const owner = state.creators.find((c) => c.id === video.creatorId);
    const tierInfo = getProgressiveVideoTier(
      owner?.validVideosTotal ?? 0,
      state.economyConfig
    );
    setSelectedVideo(video);
    setReviewScore(String(video.qualityScore > 0 ? video.qualityScore : 86));
    setReviewCC(String(video.creditsAwarded > 0 ? video.creditsAwarded : tierInfo.baseCC));
    setReviewDailyPts(
      String(
        video.dailyPointsAwarded > 0
          ? video.dailyPointsAwarded
          : state.dailyTop3Config.pointsVideoApproved
      )
    );
    setReviewFeedback(
      video.status === 'revisao_humana'
        ? ''
        : video.feedback
    );
  }

  async function executeVideoDecision() {
    if (!selectedVideo || !confirmVideoDecision) return;
    setReviewBusy(true);
    try {
      await reviewVideoDetailed({
        videoId: selectedVideo.id,
        decision: confirmVideoDecision,
        qualityScore: Number(reviewScore || 0),
        creditsAwarded: Number(reviewCC || 0),
        dailyPointsAwarded: Number(reviewDailyPts || 0),
        feedback: reviewFeedback,
      });
      setConfirmVideoDecision(null);
      setSelectedVideo(null);
    } finally {
      setReviewBusy(false);
    }
  }

  function executeCreatorTriage() {
    if (!selectedCreator || !confirmCreatorAction) return;
    triageCreator(
      selectedCreator.id,
      confirmCreatorAction === 'approve',
      triageTier,
      confirmCreatorAction === 'reject'
        ? triageRejectReason.trim() || 'Ajuste cadastral necessário.'
        : undefined
    );
    setConfirmCreatorAction(null);
    setSelectedCreator(null);
  }

  async function handleToggleLiveVisibility() {
    if (liveToggleBusy) return;
    setLiveToggleBusy(true);
    try {
      await setShowLiveArea(!showLiveArea);
    } finally {
      setLiveToggleBusy(false);
    }
  }

  const weightSum =
    weights.videoQuality +
    weights.consistency +
    weights.commercial +
    weights.compliance +
    weights.liveQuality;

  function exportDailyTop3Csv() {
    const rows = [
      ['Criador', 'Usuario', 'UF', 'VideosValidosHoje', 'PontosHoje', 'ElegivelPodioDiario'],
      ...state.creators.map((c) => [
        c.name,
        c.tiktokHandle,
        c.uf,
        String(c.dailyVideosToday || 0),
        String(c.dailyPointsToday),
        state.payoutHoldCreatorIds.includes(c.id) ? 'Retido' : 'Elegível',
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `podio-diario-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const navGroups: NavGroup[] = [
    {
      label: 'Operação',
      items: [
        {
          id: 'overview',
          label: 'Visão Geral',
          shortLabel: 'Início',
          icon: LayoutDashboard,
          mobilePrimary: true,
        },
        {
          id: 'triage',
          label: 'Triagem de Criadores',
          shortLabel: 'Triagem',
          icon: UserCheck,
          badge: pendingCreators.length,
          mobilePrimary: true,
        },
        {
          id: 'community',
          label: 'Comunidade e Grupos',
          shortLabel: 'Grupos',
          icon: MessageSquare,
        },
        {
          id: 'videos',
          label: 'Aprovação de Vídeos',
          shortLabel: 'Vídeos',
          icon: Eye,
          badge: reviewQueueVideos.length,
          mobilePrimary: true,
        },
        {
          id: 'external_ops',
          label: 'Operações TikTok Shop',
          shortLabel: 'TikTok',
          icon: Link2,
          badge: externalOpsAttention,
        },
        {
          id: 'live',
          label: showLiveArea ? 'Painel ao Vivo' : 'Painel ao Vivo (Oculta)',
          icon: Radio,
          badge: pendingLives.length,
        },
      ],
    },
    {
      label: 'Qualidade & Risco',
      items: [
        {
          id: 'score',
          label: 'Pontuação e Contestações',
          icon: Sliders,
          badge: pendingContestations.length,
        },
        {
          id: 'appeals',
          label: 'Antifraude e Recursos',
          icon: ShieldAlert,
          badge: openAlerts,
        },
      ],
    },
    {
      label: 'Comercial & Finanças',
      items: [
        {
          id: 'mansary_revenue',
          label: 'Receita e Planos',
          shortLabel: 'Receita',
          icon: Crown,
          mobilePrimary: true,
        },
        {
          id: 'economy',
          label: 'Economia e Auditoria',
          icon: Wallet,
        },
      ],
    },
  ];

  return (
    <>
      <MansoryAppShell
        profileLabel="Painel Administrativo"
        profileSubtitle={isProductionLive ? 'Produção Real · Banco de Dados' : 'Modo Teste Isolado'}
        navGroups={navGroups}
        activeTab={tab}
        onSelectTab={(id) => setTab(id as AdminTab)}
        headerRight={
          <button
            type="button"
            onClick={() => setAuditOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
          >
            <History className="h-4 w-4 text-[#0B1530]" />
            <span className="hidden sm:inline">Auditoria</span>
            <span className="font-mono text-[11px] text-[#6E7080] tabular-nums">
              ({state.auditLogs.length})
            </span>
          </button>
        }
        sidebarFooter={
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#0F1016]">
                {demoMode ? 'Modo Teste' : 'Produção Real'}
              </span>
              {demoMode ? (
                <FlaskConical className="h-4 w-4 text-amber-600" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              )}
            </div>
            <p className="text-[11px] text-[#6E7080] leading-snug">
              {demoMode
                ? 'Dados fictícios isolados do banco real.'
                : 'Conectado ao Firestore em tempo real.'}
            </p>
            <button
              type="button"
              onClick={() => setDemoMode(!demoMode)}
              className="w-full min-h-[38px] rounded-full border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
            >
              {demoMode ? 'Ir para Produção Real' : 'Ativar Modo Teste'}
            </button>
          </div>
        }
      >
        {/* TAB 0: VISÃO GERAL DINÂMICA */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <PageHeader
              title="Visão Geral da Operação"
              description="Acompanhe os indicadores principais de lojistas, criadores, pendências de aprovação e resultados comerciais."
              primaryAction={
                <button
                  type="button"
                  onClick={() => setTab('videos')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                >
                  <Eye className="h-4 w-4" />
                  Revisar vídeos ({reviewQueueVideos.length})
                </button>
              }
            />

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard
                label="Vídeos pendentes"
                value={reviewQueueVideos.length}
                hint="Aguardando revisão manual"
                tone={reviewQueueVideos.length > 0 ? 'amber' : 'emerald'}
                onClick={() => setTab('videos')}
              />
              <KpiCard
                label="Criadores em triagem"
                value={pendingCreators.length}
                hint={`${approvedCreators.length} aprovados · ${state.creators.length} total`}
                tone={pendingCreators.length > 0 ? 'amber' : 'default'}
                onClick={() => setTab('triage')}
              />
              <KpiCard
                label="Lojas & Campanhas"
                value={state.stores.length}
                hint={`${state.products.filter((p) => p.active).length} campanhas ativas`}
                onClick={() => setTab('mansary_revenue')}
              />
              <KpiCard
                label="Receita registrada"
                value={formatBRL(totalAgencyRevenueBrl)}
                hint="Assinaturas, taxas e gestão"
                tone="emerald"
                onClick={() => setTab('mansary_revenue')}
              />
            </div>

            {/* Controle de Visibilidade da Área de Transmissões ao Vivo */}
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    showLiveArea
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {showLiveArea ? <Radio className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#0F1016]">
                      Área de Transmissões ao Vivo
                    </h2>
                    <StatusText
                      tone={showLiveArea ? 'success' : 'warning'}
                      label={
                        showLiveArea
                          ? 'Visível para Criadores e Lojistas'
                          : 'Oculta para Criadores e Lojistas'
                      }
                    />
                  </div>
                  <p className="text-xs text-[#6E7080]">
                    {showLiveArea
                      ? 'Os menus e cartões de Transmissões ao Vivo estão liberados nos portais de Criadores e Lojistas.'
                      : 'A aba de Transmissões ao Vivo está oculta no Portal do Criador e no Portal do Lojista até você revelá-la.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={liveToggleBusy}
                  onClick={() => void handleToggleLiveVisibility()}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full px-5 text-xs font-semibold transition-all disabled:opacity-60 whitespace-nowrap ${
                    showLiveArea
                      ? 'border border-[#E2E8F0] bg-white text-[#0F1016] hover:bg-[#F1F5FA]'
                      : 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530]'
                  }`}
                >
                  {showLiveArea ? (
                    <>
                      <EyeOff className="h-4 w-4" />
                      {liveToggleBusy ? 'Salvando...' : 'Ocultar área de Transmissões'}
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" />
                      {liveToggleBusy ? 'Salvando...' : 'Revelar área de Transmissões'}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Compact secondary operational queues strip (replaces redundant 2nd KPI row) */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-xs">
              <span className="font-semibold text-gray-500 mr-1">Demais filas:</span>
              <button
                type="button"
                onClick={() => setTab('live')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 font-medium text-gray-800 hover:bg-gray-100"
              >
                Transmissões pendentes{!showLiveArea ? ' (oculta)' : ''}
                <span className="font-mono font-bold tabular-nums text-gray-900">
                  {pendingLives.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTab('score')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 font-medium text-gray-800 hover:bg-gray-100"
              >
                Contestações de pontuação
                <span className="font-mono font-bold tabular-nums text-gray-900">
                  {pendingContestations.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTab('appeals')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 font-medium ${
                  openAlerts > 0
                    ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                    : 'border-gray-200 bg-gray-50 text-gray-800 hover:bg-gray-100'
                }`}
              >
                Alertas antifraude
                <span className="font-mono font-bold tabular-nums">{openAlerts}</span>
              </button>
            </div>

            {/* Priority Pending Queues */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F1016]">
                    Vídeos aguardando aprovação ({reviewQueueVideos.length})
                  </h2>
                  {reviewQueueVideos.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setTab('videos')}
                      className="text-xs font-semibold text-[#0B1530] hover:underline whitespace-nowrap"
                    >
                      Ver todos ({reviewQueueVideos.length})
                    </button>
                  )}
                </div>
                {reviewQueueVideos.length === 0 ? (
                  <p className="text-xs text-[#6E7080] py-4">
                    Nenhum vídeo pendente no momento.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]/70">
                    {reviewQueueVideos.slice(0, 4).map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0F1016]">
                            {v.creatorName} · {v.productName}
                          </p>
                          <p className="truncate text-[#6E7080]">{formatDateTimeBR(v.createdAt)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openVideoDrawer(v)}
                          className="min-h-[38px] rounded-full bg-[#0F1016] px-4 font-semibold text-white hover:bg-[#132652] transition-colors shrink-0"
                        >
                          Revisar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F1016]">
                    Criadores em triagem ({pendingCreators.length})
                  </h2>
                  {pendingCreators.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setTab('triage')}
                      className="text-xs font-semibold text-[#0B1530] hover:underline whitespace-nowrap"
                    >
                      Ver todos ({pendingCreators.length})
                    </button>
                  )}
                </div>
                {pendingCreators.length === 0 ? (
                  <p className="text-xs text-[#6E7080] py-4">
                    Todos os cadastros atuais já foram revisados.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E2E8F0]/70">
                    {pendingCreators.slice(0, 4).map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0F1016]">
                            {c.name} <span className="font-normal text-[#6E7080]">{c.tiktokHandle}</span>
                          </p>
                          <p className="truncate text-[#6E7080]">
                            {c.followers.toLocaleString('pt-BR')} seguidores · {c.tier}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openCreatorDrawer(c)}
                          className="min-h-[38px] rounded-full border border-[#E2E8F0] bg-white px-4 font-semibold text-[#0F1016] hover:bg-[#F1F5FA] shrink-0"
                        >
                          Inspecionar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 0B: CENTRAL DE OPERAÇÕES EXTERNAS TIKTOK SHOP & AUDITORIA */}
        {tab === 'external_ops' && <AdminExternalOperationsTab />}

        {/* TAB 0C: GRUPOS DA COMUNIDADE E SUPORTE WHATSAPP */}
        {tab === 'community' && <AdminCommunityConfigPanel />}

        {/* TAB 1: TRIAGEM DE CRIADORES (PAGINATED TABLE + MOBILE CARDS + PII DRAWER) */}
        {tab === 'triage' && (
          <div className="space-y-6">
            <PageHeader
              title="Triagem e Gestão de Criadores"
              description="Novos criadores permanecem na tela inicial de aguardo com acesso aos grupos da comunidade até que você aprove o cadastro aqui."
            />

            <DataTable
              rows={filteredCreators}
              rowKey={(c) => c.id}
              searchPlaceholder="Buscar por nome ou @handle..."
              searchPredicate={(c, q) =>
                c.name.toLowerCase().includes(q) || c.tiktokHandle.toLowerCase().includes(q)
              }
              filters={[
                { id: 'pendentes', label: 'Em triagem', count: pendingCreators.length },
                { id: 'aprovados', label: 'Aprovados', count: approvedCreators.length },
                {
                  id: 'recusados',
                  label: 'Recusados',
                  count: state.creators.filter((c) => c.verificationStatus === 'Recusado').length,
                },
                { id: 'todos', label: 'Todos', count: state.creators.length },
              ]}
              activeFilter={creatorFilter}
              onFilterChange={setCreatorFilter}
              emptyTitle="Nenhum criador neste filtro"
              emptyDescription="Novos cadastros realizados com conta Google aparecerão aqui em tempo real."
              columns={[
                {
                  key: 'creator',
                  header: 'Criador',
                  render: (c) => (
                    <div>
                      <p className="font-semibold text-gray-900">{c.name}</p>
                      <p className="text-[11px] text-gray-500">{c.tiktokHandle}</p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Situação',
                  render: (c) => (
                    <StatusText
                      tone={
                        c.verificationStatus === 'Aprovado'
                          ? 'success'
                          : c.verificationStatus === 'Recusado'
                          ? 'danger'
                          : 'warning'
                      }
                      label={
                        c.verificationStatus === 'Em verificação pela equipe'
                          ? 'Em triagem'
                          : c.verificationStatus
                      }
                    />
                  ),
                },
                {
                  key: 'tier',
                  header: 'Categoria',
                  render: (c) => (
                    <span className="text-gray-700">{formatCreatorTierPtBr(c.tier)}</span>
                  ),
                },
                {
                  key: 'score',
                  header: 'Pontuação',
                  align: 'right',
                  render: (c) => (
                    <span className="font-mono font-semibold text-gray-900 tabular-nums">
                      {computeCreatorScore(c.scoreIndicators, state.scoreWeights)} pts
                    </span>
                  ),
                },
                {
                  key: 'videos',
                  header: 'Vídeos',
                  align: 'right',
                  render: (c) => (
                    <span className="font-mono text-gray-700 tabular-nums">
                      {c.validVideosTotal}
                    </span>
                  ),
                },
                {
                  key: 'action',
                  header: 'Ação',
                  align: 'right',
                  render: (c) => (
                    <button
                      type="button"
                      onClick={() => void openCreatorDrawer(c)}
                      className="min-h-[36px] rounded-lg bg-[#111827] px-3 text-xs font-semibold text-white hover:bg-gray-800"
                    >
                      Inspecionar
                    </button>
                  ),
                },
              ]}
              renderMobileCard={(c) => {
                const sc = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
                return (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-900 truncate">{c.name}</p>
                        <p className="text-xs text-gray-500">
                          {c.tiktokHandle} · {c.tier}
                        </p>
                      </div>
                      <StatusText
                        tone={
                          c.verificationStatus === 'Aprovado'
                            ? 'success'
                            : c.verificationStatus === 'Recusado'
                            ? 'danger'
                            : 'warning'
                        }
                        label={
                          c.verificationStatus === 'Em verificação pela equipe'
                            ? 'Em triagem'
                            : c.verificationStatus
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-600 border-t border-gray-100 pt-2.5">
                      <span className="font-mono tabular-nums">Pontuação: {sc} pts</span>
                      <span className="font-mono tabular-nums">
                        {c.validVideosTotal} vídeos válidos
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openCreatorDrawer(c)}
                      className="w-full min-h-[44px] rounded-xl bg-[#111827] px-4 text-xs font-semibold text-white hover:bg-gray-800"
                    >
                      Ver ficha e decidir triagem
                    </button>
                  </div>
                );
              }}
            />

            {/* Preserved Referral Triage & Missions Panel */}
            {state.referrals.length > 0 && (
              <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-gray-900">
                  Elegibilidade do Programa Indique e Ganhe ({state.economyConfig.referralMinValidVideos || 30} vídeos)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 text-gray-500">
                        <th className="py-2 pr-3 font-semibold">Indicado</th>
                        <th className="py-2 px-3 font-semibold">Triagem</th>
                        <th className="py-2 px-3 font-semibold">Vídeos</th>
                        <th className="py-2 px-3 font-semibold">Bônus</th>
                        <th className="py-2 pl-3 font-semibold">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {state.referrals.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 font-medium text-gray-900">
                            {r.referredName} <span className="text-gray-400">· {r.referredHandle}</span>
                          </td>
                          <td className="py-2.5 px-3">{r.verificationStatus}</td>
                          <td className="py-2.5 px-3 font-mono font-semibold tabular-nums">
                            {r.validVideosCount}/{r.targetVideosCount}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-emerald-700 tabular-nums">
                            +{r.rewardCC} CC
                          </td>
                          <td className="py-2.5 pl-3">
                            {r.released ? (
                              <StatusText tone="success" label="Liberado" />
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => advanceReferralProgress(r.id, 5)}
                                  className="min-h-[34px] rounded-lg border border-gray-300 bg-white px-2.5 font-semibold text-gray-700 hover:bg-gray-50"
                                >
                                  +5 vídeos
                                </button>
                                <button
                                  type="button"
                                  onClick={() => advanceReferralProgress(r.id, 10)}
                                  className="min-h-[34px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-3 font-semibold text-white hover:from-[#132652] hover:to-[#0B1530]"
                                >
                                  +10 vídeos
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: APROVAÇÃO MANUAL DE VÍDEOS (LINKS REAIS + FILA PAGINADA) */}
        {tab === 'videos' && (
          <div className="space-y-6">
            <PageHeader
              title="Aprovação Manual de Vídeos"
              description="Todos os vídeos enviados entram nesta fila com trava anti-duplicidade. Moedas e pontuação só são liberados após sua aprovação."
            />

            <DataTable
              rows={filteredVideos}
              rowKey={(v) => v.id}
              searchPlaceholder="Buscar por criador, produto ou link..."
              searchPredicate={(v, q) =>
                v.creatorName.toLowerCase().includes(q) ||
                v.productName.toLowerCase().includes(q) ||
                v.tiktokUrl.toLowerCase().includes(q)
              }
              filters={[
                { id: 'pendentes', label: 'Aguardando revisão', count: reviewQueueVideos.length },
                {
                  id: 'aprovados',
                  label: 'Aprovados',
                  count: state.videos.filter((v) => v.status === 'aprovado').length,
                },
                {
                  id: 'reprovados',
                  label: 'Reprovados / Infração',
                  count: state.videos.filter(
                    (v) => v.status === 'reprovado' || v.status === 'strike'
                  ).length,
                },
                { id: 'todos', label: 'Todos', count: state.videos.length },
              ]}
              activeFilter={videoFilter}
              onFilterChange={setVideoFilter}
              emptyTitle="Nenhum vídeo neste filtro"
              emptyDescription="Quando criadores enviarem novos links do TikTok, eles aparecerão aqui instantaneamente."
              columns={[
                {
                  key: 'creator',
                  header: 'Criador / Produto',
                  render: (v) => {
                    const owner = state.creators.find((c) => c.id === v.creatorId);
                    const inTriage =
                      owner?.verificationStatus === 'Em verificação pela equipe';
                    return (
                      <div>
                        <p className="font-semibold text-gray-900">
                          {v.creatorName}
                          {inTriage && (
                            <span className="ml-1.5 text-[11px] font-semibold text-amber-700">
                              · Em triagem
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-gray-500">{v.productName}</p>
                      </div>
                    );
                  },
                },
                {
                  key: 'link',
                  header: 'Link do TikTok',
                  render: (v) => (
                    <a
                      href={safeHttpHref(v.tiktokUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#0B1530] hover:underline max-w-[220px] truncate"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{v.tiktokUrl}</span>
                    </a>
                  ),
                },
                {
                  key: 'status',
                  header: 'Situação',
                  render: (v) => (
                    <StatusText
                      tone={
                        v.status === 'aprovado'
                          ? 'success'
                          : v.status === 'revisao_humana'
                          ? 'warning'
                          : 'danger'
                      }
                      label={
                        v.status === 'aprovado'
                          ? 'Aprovado'
                          : v.status === 'revisao_humana'
                          ? 'Pendente'
                          : v.status === 'strike'
                          ? 'Infração'
                          : 'Reprovado'
                      }
                    />
                  ),
                },
                {
                  key: 'reward',
                  header: 'Nota / CC',
                  align: 'right',
                  render: (v) => (
                    <span className="font-mono text-[#0F1016] tabular-nums">
                      {v.qualityScore > 0 ? `${v.qualityScore}/100` : '—'} · +{v.creditsAwarded} CC
                    </span>
                  ),
                },
                {
                  key: 'action',
                  header: 'Ação',
                  align: 'right',
                  render: (v) => (
                    <button
                      type="button"
                      onClick={() => openVideoDrawer(v)}
                      className={`min-h-[36px] rounded-full px-4 text-xs font-semibold transition-all ${
                        v.status === 'revisao_humana'
                          ? 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] text-white hover:from-[#132652] hover:to-[#0B1530]'
                          : 'border border-[#E2E8F0] bg-white text-[#4A4B57] hover:bg-[#F1F5FA]'
                      }`}
                    >
                      {v.status === 'revisao_humana' ? 'Revisar' : 'Detalhes'}
                    </button>
                  ),
                },
              ]}
              renderMobileCard={(v) => {
                const owner = state.creators.find((c) => c.id === v.creatorId);
                const inTriage = owner?.verificationStatus === 'Em verificação pela equipe';
                return (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F1016] truncate">{v.productName}</p>
                        <p className="text-xs text-[#6E7080]">
                          {v.creatorName}
                          {inTriage ? ' · Criador em triagem' : ''}
                        </p>
                      </div>
                      <StatusText
                        tone={
                          v.status === 'aprovado'
                            ? 'success'
                            : v.status === 'revisao_humana'
                            ? 'warning'
                            : 'danger'
                        }
                        label={
                          v.status === 'aprovado'
                            ? 'Aprovado'
                            : v.status === 'revisao_humana'
                            ? 'Pendente'
                            : v.status === 'strike'
                            ? 'Infração'
                            : 'Reprovado'
                        }
                      />
                    </div>

                    <a
                      href={safeHttpHref(v.tiktokUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[42px] items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3 text-xs font-medium text-[#0B1530]"
                    >
                      <span className="truncate">{v.tiktokUrl}</span>
                      <ExternalLink className="h-4 w-4 shrink-0 ml-2" />
                    </a>

                    <div className="flex items-center justify-between text-[11px] text-[#6E7080]">
                      <span>{formatDateTimeBR(v.createdAt)}</span>
                      <span className="font-mono font-semibold text-[#0F1016] tabular-nums">
                        +{v.creditsAwarded} CC
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openVideoDrawer(v)}
                      className="w-full min-h-[46px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 text-xs font-semibold text-white hover:from-[#132652] hover:to-[#0B1530]"
                    >
                      {v.status === 'revisao_humana' ? 'Abrir revisão manual' : 'Ver decisão registrada'}
                    </button>
                  </div>
                );
              }}
            />
          </div>
        )}

        {/* TAB 3: PAINEL AO VIVO (PRESERVED) */}
        {tab === 'live' && (
          <div className="space-y-6">
            <PageHeader
              title="Painel ao Vivo"
              description="Controle a visibilidade pública da área de Transmissões ao Vivo, valide envios dos criadores e aprove pedidos de Impulso ao Vivo."
              primaryAction={
                <button
                  type="button"
                  disabled={liveToggleBusy}
                  onClick={() => void handleToggleLiveVisibility()}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-xs font-semibold transition-all disabled:opacity-60 whitespace-nowrap ${
                    showLiveArea
                      ? 'border border-[#E2E8F0] bg-white text-[#0F1016] hover:bg-[#F1F5FA]'
                      : 'bg-gradient-to-br from-[#0B1530] to-[#060C1E] text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530]'
                  }`}
                >
                  {showLiveArea ? (
                    <>
                      <EyeOff className="h-4 w-4" />
                      {liveToggleBusy ? 'Salvando...' : 'Ocultar para Criadores e Lojistas'}
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" />
                      {liveToggleBusy ? 'Salvando...' : 'Revelar para Criadores e Lojistas'}
                    </>
                  )}
                </button>
              }
            />

            <div
              className={`rounded-2xl border p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs ${
                showLiveArea
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-amber-200 bg-amber-50/80 text-amber-950'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {showLiveArea ? (
                  <Radio className="h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <EyeOff className="h-4 w-4 shrink-0 text-amber-700" />
                )}
                <p className="font-medium">
                  {showLiveArea
                    ? 'A área de Transmissões ao Vivo está VISÍVEL para Criadores e Lojistas.'
                    : 'A área de Transmissões ao Vivo está OCULTA por enquanto. Apenas o Administrador visualiza este painel até você revelá-la.'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-gray-900">
                Validação de Transmissões ao Vivo ({pendingLives.length} pendente(s))
              </h2>
              {state.liveBroadcasts.map((lb) => (
                <div
                  key={lb.id}
                  className="rounded-xl border border-gray-200 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-bold text-gray-900">
                      {lb.creatorName} · {lb.campaignTitle}
                    </p>
                    <p className="text-gray-600">
                      {lb.durationMinutes} min · Pico {lb.peakViewers} espectadores · Vendas{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {formatBRL(lb.estimatedGmvBrl)}
                      </span>
                    </p>
                    <a
                      href={safeHttpHref(lb.liveUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#0B1530] hover:underline break-all"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      {lb.liveUrl}
                    </a>
                  </div>
                  {lb.status === 'pendente' ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => validateLiveBroadcast(lb.id, true)}
                        className="min-h-[42px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 font-semibold text-white hover:from-[#132652] hover:to-[#0B1530]"
                      >
                        Validar (+{state.economyConfig.ccPerValidLive} CC)
                      </button>
                      <button
                        type="button"
                        onClick={() => validateLiveBroadcast(lb.id, false)}
                        className="min-h-[42px] rounded-xl border border-red-300 px-3.5 font-semibold text-red-700 hover:bg-red-50"
                      >
                        Recusar
                      </button>
                    </div>
                  ) : (
                    <StatusText
                      tone={lb.status === 'validada' ? 'success' : 'danger'}
                      label={lb.status}
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-gray-900">
                Impulsos ao Vivo (Governança Administrativa)
              </h2>
              {state.liveBoosts.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-gray-200 p-4 text-xs"
                >
                  <div>
                    <p className="font-bold text-gray-900">
                      {b.creatorName} · {b.format} ({b.plannedLives} transmissões)
                    </p>
                    <p className="text-gray-500 mt-0.5">
                      Patrocínio:{' '}
                      {b.sponsor === 'Seller + Plataforma'
                        ? 'Lojista + Plataforma'
                        : b.sponsor === 'Seller'
                        ? 'Lojista'
                        : b.sponsor}{' '}
                      · Orçamento {formatBRL(b.allocatedBudgetBrl)} · Situação:{' '}
                      <strong className="uppercase">{b.status}</strong>
                    </p>
                  </div>
                  {b.status === 'pendente' && (
                    <button
                      type="button"
                      onClick={() =>
                        respondLiveBoost(
                          b.id,
                          'aprovada',
                          'Seller + Plataforma',
                          b.allocatedBudgetBrl,
                          'Aprovado com patrocínio co-financiado pela Administração.'
                        )
                      }
                      className="min-h-[42px] rounded-xl bg-[#111827] px-4 font-semibold text-white hover:bg-gray-800"
                    >
                      Aprovar co-patrocínio
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: PONTUAÇÃO E CONTESTAÇÕES (PRESERVED + REAL FIRESTORE) */}
        {tab === 'score' && (
          <div className="space-y-6">
            <PageHeader
              title="Pontuação do Criador e Contestações"
              description="Calibre pesos dos 5 indicadores, aplique ajustes manuais auditados e julgue contestações."
            />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-gray-900">
                    Pesos dos Indicadores (Soma = 100%)
                  </h2>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      weightSum === 100 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    Soma: {weightSum}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      ['videoQuality', 'Qualidade vídeos (%)'],
                      ['consistency', 'Consistência (%)'],
                      ['commercial', 'Comercial (%)'],
                      ['compliance', 'Cumprimento (%)'],
                      ['liveQuality', 'Transmissões ao Vivo (%)'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <div key={k}>
                      <label className="mb-1 block text-gray-600">{lbl}</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={weights[k]}
                        onChange={(e) =>
                          setWeights((prev) => ({ ...prev, [k]: Number(e.target.value) }))
                        }
                        className="w-full min-h-[42px] rounded-xl border border-gray-300 px-3 font-mono tabular-nums"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => updateScoreWeights(weights)}
                  className="min-h-[44px] rounded-xl bg-[#111827] px-4 text-xs font-semibold text-white hover:bg-gray-800"
                >
                  Salvar Pesos Globais
                </button>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
                <h2 className="text-sm font-bold text-gray-900">Faixas de Níveis</h2>
                <div className="space-y-2.5 text-xs">
                  {levels.map((lvl, idx) => (
                    <div key={lvl.id} className="grid grid-cols-12 items-center gap-2">
                      <span className="col-span-4 font-semibold text-gray-900">{lvl.name}</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={lvl.minScore}
                        onChange={(e) =>
                          setLevels((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, minScore: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="col-span-3 min-h-[40px] rounded-lg border border-gray-300 px-2 font-mono tabular-nums"
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        value={lvl.maxScore}
                        onChange={(e) =>
                          setLevels((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, maxScore: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="col-span-3 min-h-[40px] rounded-lg border border-gray-300 px-2 font-mono tabular-nums"
                      />
                      <span className="col-span-2 text-gray-500">pts</span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => updateScoreLevels(levels)}
                  className="min-h-[44px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 text-xs font-semibold text-white hover:from-[#132652] hover:to-[#0B1530]"
                >
                  Salvar Faixas
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-gray-900">
                Ajuste Manual Auditável de Pontuação
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 text-xs">
                <select
                  value={manualCreatorId || state.creators[0]?.id || ''}
                  onChange={(e) => setManualCreatorId(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-gray-300 bg-white px-3"
                >
                  {state.creators.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({computeCreatorScore(c.scoreIndicators, state.scoreWeights)})
                    </option>
                  ))}
                </select>
                <select
                  value={manualInd}
                  onChange={(e) => setManualInd(e.target.value as keyof ScoreIndicators)}
                  className="min-h-[44px] rounded-xl border border-gray-300 bg-white px-3"
                >
                  <option value="videoQuality">Qualidade vídeos</option>
                  <option value="consistency">Consistência</option>
                  <option value="commercial">Comercial</option>
                  <option value="compliance">Cumprimento</option>
                  <option value="liveQuality">Transmissões ao vivo</option>
                </select>
                <input
                  type="number"
                  inputMode="numeric"
                  value={manualDelta}
                  onChange={(e) => setManualDelta(e.target.value)}
                  placeholder="+5 ou -5"
                  className="min-h-[44px] rounded-xl border border-gray-300 px-3 font-mono"
                />
                <input
                  type="text"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="Justificativa"
                  className="min-h-[44px] rounded-xl border border-gray-300 px-3"
                />
                <button
                  type="button"
                  onClick={() =>
                    addAdminScoreEvent({
                      creatorId: manualCreatorId || state.creators[0]?.id || '',
                      indicatorKey: manualInd,
                      delta: Number(manualDelta),
                      reason: manualReason,
                    })
                  }
                  className="min-h-[44px] rounded-xl bg-[#111827] px-4 font-semibold text-white hover:bg-gray-800"
                >
                  Aplicar Ajuste
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-gray-900">
                Contestações Pendentes ({pendingContestations.length})
              </h2>
              {pendingContestations.length === 0 ? (
                <p className="text-xs text-gray-500">Nenhuma contestação de pontuação pendente.</p>
              ) : (
                pendingContestations.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-xs flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-bold text-gray-900">
                        {ev.creatorName} · {ev.delta} pts ({ev.reason})
                      </p>
                      <p className="text-gray-700 mt-1">
                        Argumento: &ldquo;{ev.contestationReason}&rdquo;
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => resolveScoreContestation(ev.id, true)}
                        className="min-h-[42px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 font-semibold text-white hover:from-[#132652] hover:to-[#0B1530]"
                      >
                        Deferir
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveScoreContestation(ev.id, false)}
                        className="min-h-[42px] rounded-xl border border-gray-300 bg-white px-3.5 font-semibold text-gray-700"
                      >
                        Manter
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 5: ANTIFRAUDE E RECURSOS (PRESERVED) */}
        {tab === 'appeals' && (
          <div className="space-y-6">
            <PageHeader
              title="Antifraude, IP e Recursos"
              description="Analise recursos de estorno/infração e bloqueie grupos de IP ou dispositivos suspeitos."
            />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <h2 className="text-sm font-bold text-gray-900">Recursos de Estorno e Infrações</h2>
                </div>
                {state.clawbackAppeals.map((a) => (
                  <div key={a.id} className="rounded-xl border border-gray-200 p-4 text-xs space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-gray-900">
                        {a.creatorName} · {a.type === 'Clawback' ? 'Estorno' : 'Infração'} ({a.amountBrlOrPoints})
                      </span>
                      <span className="font-semibold uppercase text-gray-600">{a.status}</span>
                    </div>
                    <p className="text-gray-600">{a.reason}</p>
                    <p className="text-gray-800 italic">&ldquo;{a.creatorArgument}&rdquo;</p>
                    {a.status === 'pendente' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => resolveClawbackAppeal(a.id, true)}
                          className="min-h-[40px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 font-semibold text-white hover:from-[#132652] hover:to-[#0B1530]"
                        >
                          Deferir
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveClawbackAppeal(a.id, false)}
                          className="min-h-[40px] rounded-lg border border-red-300 px-3.5 font-semibold text-red-700"
                        >
                          Indeferir
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-red-600" />
                  <h2 className="text-sm font-bold text-gray-900">Grupos de IP e Dispositivo</h2>
                </div>
                {state.ipClusters.map((cl) => (
                  <div key={cl.id} className="rounded-xl border border-gray-200 p-4 text-xs space-y-2">
                    <div className="flex justify-between gap-2 font-mono">
                      <span className="font-bold text-gray-900">
                        {cl.ipRange} · {cl.deviceHash}
                      </span>
                      <span className="font-sans font-semibold uppercase text-red-600">
                        {cl.status}
                      </span>
                    </div>
                    <p className="text-gray-600">
                      Contas: {cl.accountsInvolved.join(', ')} — {cl.riskReason}
                    </p>
                    {cl.status === 'aberto' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => resolveIpCluster(cl.id, 'bloqueado')}
                          className="min-h-[40px] rounded-lg bg-red-600 px-3.5 font-semibold text-white hover:bg-red-700"
                        >
                          Bloquear Grupo
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveIpCluster(cl.id, 'descartado')}
                          className="min-h-[40px] rounded-lg border border-gray-300 px-3.5 font-semibold text-gray-700"
                        >
                          Descartar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: RECEITA E PLANOS MANSORY (PRESERVED) */}
        {tab === 'mansary_revenue' && <AdminMansaryRevenueTab />}

        {/* TAB 7: ECONOMIA, PÓDIO DIÁRIO E AUDITORIA (PRESERVED) */}
        {tab === 'economy' && (
          <div className="space-y-6">
            <PageHeader
              title="Economia, Pódio Diário e Auditoria"
              description="Configure regras de Moedas de Criador, orçamentos de campanhas e elegibilidade diária (Horário de Brasília)."
              primaryAction={
                <button
                  type="button"
                  onClick={exportDailyTop3Csv}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                >
                  <Download className="h-4 w-4" /> Exportar CSV Pódio Diário
                </button>
              }
            />

            <AdminMarketplaceEconomyControls />

            <DataTable
              rows={state.creators}
              rowKey={(c) => c.id}
              searchPlaceholder="Buscar criador no Pódio Diário..."
              searchPredicate={(c, q) =>
                c.name.toLowerCase().includes(q) || c.tiktokHandle.toLowerCase().includes(q)
              }
              columns={[
                {
                  key: 'creator',
                  header: 'Criador',
                  render: (c) => (
                    <span className="font-semibold text-gray-900">
                      {c.name} <span className="font-normal text-gray-500">· {c.tiktokHandle}</span>
                    </span>
                  ),
                },
                {
                  key: 'videos',
                  header: 'Vídeos Hoje',
                  align: 'right',
                  render: (c) => (
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      {c.dailyVideosToday || 0}
                    </span>
                  ),
                },
                {
                  key: 'pts',
                  header: 'Pontos Hoje',
                  align: 'right',
                  render: (c) => (
                    <span className="font-mono text-gray-800 tabular-nums">
                      {c.dailyPointsToday} pts
                    </span>
                  ),
                },
                {
                  key: 'score',
                  header: 'Pontuação / Nível',
                  align: 'right',
                  render: (c) => {
                    const sc = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
                    const lvl = getScoreLevel(sc, state.scoreLevels);
                    return (
                      <span className="font-mono tabular-nums">
                        {sc} ({lvl.name})
                      </span>
                    );
                  },
                },
                {
                  key: 'hold',
                  header: 'Elegibilidade',
                  align: 'right',
                  render: (c) => {
                    const held = state.payoutHoldCreatorIds.includes(c.id);
                    return (
                      <button
                        type="button"
                        onClick={() => togglePayoutHold(c.id)}
                        className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-xs font-semibold ${
                          held
                            ? 'bg-red-100 text-red-800'
                            : 'border border-gray-200 text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        {held ? 'Bloqueado' : 'Elegível'}
                      </button>
                    );
                  },
                },
              ]}
              renderMobileCard={(c) => {
                const held = state.payoutHoldCreatorIds.includes(c.id);
                const sc = computeCreatorScore(c.scoreIndicators, state.scoreWeights);
                return (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-900">{c.name}</span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {c.dailyVideosToday || 0} vídeos · {c.dailyPointsToday} pts
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Pontuação: {sc} pts</span>
                      <button
                        type="button"
                        onClick={() => togglePayoutHold(c.id)}
                        className={`min-h-[38px] rounded-lg px-3 font-semibold ${
                          held ? 'bg-red-100 text-red-800' : 'border border-gray-300 text-gray-700'
                        }`}
                      >
                        {held ? 'Bloqueado (Liberar)' : 'Elegível (Reter)'}
                      </button>
                    </div>
                  </div>
                );
              }}
            />
          </div>
        )}
      </MansoryAppShell>

      {/* DETAIL DRAWER: CREATOR TRIAGE + ISOLATED PII */}
      <DetailDrawer
        open={Boolean(selectedCreator)}
        title={selectedCreator?.name || 'Ficha do Criador'}
        subtitle={
          selectedCreator
            ? `${selectedCreator.tiktokHandle} · ${selectedCreator.verificationStatus}`
            : undefined
        }
        onClose={() => setSelectedCreator(null)}
        footer={
          selectedCreator && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => setConfirmCreatorAction('approve')}
                className="flex-1 min-h-[48px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 text-sm font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530]"
              >
                Aprovar criador
              </button>
              <button
                type="button"
                onClick={() => setConfirmCreatorAction('reject')}
                className="flex-1 min-h-[48px] rounded-full border border-red-300 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                Recusar cadastro
              </button>
            </div>
          )
        }
      >
        {selectedCreator && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5">
              <div>
                <p className="text-gray-500">Pontuação atual</p>
                <p className="mt-0.5 font-mono text-base font-bold text-gray-900 tabular-nums">
                  {computeCreatorScore(selectedCreator.scoreIndicators, state.scoreWeights)} pts
                </p>
              </div>
              <div>
                <p className="text-gray-500">Seguidores</p>
                <p className="mt-0.5 font-mono text-base font-bold text-gray-900 tabular-nums">
                  {selectedCreator.followers.toLocaleString('pt-BR')}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Vídeos aprovados</p>
                <p className="mt-0.5 font-mono font-semibold text-gray-900 tabular-nums">
                  {selectedCreator.validVideosTotal}
                </p>
              </div>
              <div>
                <p className="text-gray-500">Código indicação</p>
                <p className="mt-0.5 font-mono font-semibold text-gray-900">
                  {selectedCreator.referralCode || '—'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 p-4 space-y-2">
              <p className="font-bold text-gray-900">Dados Privados de Contato (PII Protegido)</p>
              {piiLoading ? (
                <p className="text-gray-500">Carregando dados protegidos...</p>
              ) : (
                <div className="space-y-1 text-gray-700">
                  <p>
                    E-mail:{' '}
                    <span className="font-mono">
                      {selectedCreatorPii?.email || selectedCreator.email || '—'}
                    </span>
                  </p>
                  <p>
                    WhatsApp:{' '}
                    <span className="font-mono">
                      {selectedCreatorPii?.whatsapp || selectedCreator.whatsapp || '—'}
                    </span>
                  </p>
                  <p>
                    CPF:{' '}
                    <span className="font-mono">
                      {selectedCreatorPii?.cpf || selectedCreator.cpf || 'Não informado'}
                    </span>
                  </p>
                  <p>
                    UF: <span>{selectedCreatorPii?.uf || selectedCreator.uf || 'SP'}</span>
                  </p>
                  <p>
                    Chave Pix:{' '}
                    <span className="font-mono">
                      {selectedCreatorPii?.pixKey || selectedCreator.pixKey || 'Não cadastrada'}
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block font-semibold text-gray-700">
                  Categoria do criador
                </label>
                <select
                  value={triageTier}
                  onChange={(e) => setTriageTier(e.target.value as CreatorTier)}
                  className="w-full min-h-[44px] rounded-xl border border-gray-300 bg-white px-3 text-sm"
                >
                  <option value="Produtor IA">Produtor IA</option>
                  <option value="Creator Afiliado">Criador Afiliado</option>
                  <option value="Creator Verificado">Criador Verificado</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-gray-700">
                  Motivo (caso recuse)
                </label>
                <input
                  type="text"
                  value={triageRejectReason}
                  onChange={(e) => setTriageRejectReason(e.target.value)}
                  placeholder="Ex.: Perfil privado ou link TikTok inconsistente"
                  className="w-full min-h-[44px] rounded-xl border border-gray-300 px-3 text-sm"
                />
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* DETAIL DRAWER: MANUAL VIDEO REVIEW */}
      <DetailDrawer
        open={Boolean(selectedVideo)}
        title="Revisão Manual de Vídeo"
        subtitle={
          selectedVideo ? `${selectedVideo.creatorName} · ${selectedVideo.productName}` : undefined
        }
        onClose={() => setSelectedVideo(null)}
        footer={
          selectedVideo && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setConfirmVideoDecision('aprovar')}
                className="w-full min-h-[48px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-4 text-sm font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530]"
              >
                Aprovar vídeo (+{reviewCC} CC · +{reviewDailyPts} pts)
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmVideoDecision('reprovar')}
                  className="min-h-[46px] rounded-full border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA]"
                >
                  Reprovar sem strike
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmVideoDecision('strike')}
                  className="min-h-[46px] rounded-full bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Aplicar strike (-12 pts)
                </button>
              </div>
            </div>
          )
        }
      >
        {selectedVideo && (
          <div className="space-y-4 text-xs">
            <a
              href={safeHttpHref(selectedVideo.tiktokUrl)}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-[48px] items-center justify-between gap-2 rounded-2xl border border-[#0B1530]/20 bg-[#0B1530]/[0.06] px-4 text-sm font-semibold text-[#0B1530] hover:bg-[#132652]/10"
            >
              <span className="truncate">Abrir vídeo original no TikTok</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>

            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-1">
              <p className="text-gray-500">URL registrada (com trava anti-duplicidade)</p>
              <p className="font-mono text-[11px] text-gray-900 break-all">
                {selectedVideo.tiktokUrl}
              </p>
              <p className="text-gray-500 pt-1">
                Enviado em: {formatDateTimeBR(selectedVideo.createdAt)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block font-semibold text-gray-700">Nota (0–100)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={reviewScore}
                  onChange={(e) => setReviewScore(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-gray-300 px-3 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-gray-700">Moedas (CC)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={500}
                  value={reviewCC}
                  onChange={(e) => setReviewCC(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-gray-300 px-3 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-gray-700">Pts Diários</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={500}
                  value={reviewDailyPts}
                  onChange={(e) => setReviewDailyPts(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-gray-300 px-3 font-mono text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-gray-700">
                Retorno para o criador
              </label>
              <textarea
                rows={3}
                value={reviewFeedback}
                onChange={(e) => setReviewFeedback(e.target.value)}
                placeholder="Ex.: Excelente demonstração do produto e chamada clara para compra."
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] p-3 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        )}
      </DetailDrawer>

      {/* DETAIL DRAWER: AUDIT LOGS */}
      <DetailDrawer
        open={auditOpen}
        title="Histórico de Auditoria"
        subtitle={
          isProductionLive
            ? 'Logs imutáveis salvos no Firestore'
            : 'Logs locais com opção de desfazer'
        }
        onClose={() => setAuditOpen(false)}
      >
        <div className="divide-y divide-gray-100 text-xs">
          {state.auditLogs.length === 0 ? (
            <p className="py-6 text-center text-gray-500">Nenhuma ação registrada ainda.</p>
          ) : (
            state.auditLogs.map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900">
                    [{log.actor}] {log.action}
                  </p>
                  <p className="text-gray-500 mt-0.5 break-words">
                    {log.details} · {formatDateTimeBR(log.createdAt)}
                  </p>
                </div>
                {log.undoPayload && !isProductionLive && (
                  <button
                    type="button"
                    onClick={() => undoAuditAction(log.id)}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-gray-300 bg-gray-50 px-2.5 font-semibold text-gray-800 hover:bg-gray-100"
                  >
                    <RotateCcw className="h-3 w-3" /> Desfazer
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </DetailDrawer>

      {/* CONFIRMATION DIALOGS */}
      <ConfirmDialog
        open={Boolean(confirmCreatorAction)}
        title={
          confirmCreatorAction === 'approve'
            ? 'Confirmar aprovação do criador?'
            : 'Confirmar recusa cadastral?'
        }
        description={
          confirmCreatorAction === 'approve'
            ? `O criador ${selectedCreator?.name} passará para o status Aprovado na categoria ${triageTier}.`
            : `O cadastro de ${selectedCreator?.name} será marcado como Recusado com o motivo informado.`
        }
        confirmLabel={confirmCreatorAction === 'approve' ? 'Aprovar agora' : 'Confirmar recusa'}
        tone={confirmCreatorAction === 'approve' ? 'emerald' : 'danger'}
        onConfirm={executeCreatorTriage}
        onCancel={() => setConfirmCreatorAction(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmVideoDecision)}
        title={
          confirmVideoDecision === 'aprovar'
            ? 'Confirmar aprovação do vídeo?'
            : confirmVideoDecision === 'strike'
            ? 'Confirmar aplicação de strike?'
            : 'Confirmar reprovação do vídeo?'
        }
        description={
          confirmVideoDecision === 'aprovar'
            ? `Esta ação creditará +${reviewCC} CC, +${reviewDailyPts} pts diários e atualizará a pontuação individual de ${selectedVideo?.creatorName}.`
            : confirmVideoDecision === 'strike'
            ? `Um strike (-12 pts em Cumprimento) será registrado no histórico de ${selectedVideo?.creatorName}.`
            : `O vídeo de ${selectedVideo?.creatorName} será reprovado sem creditar moedas.`
        }
        confirmLabel="Confirmar decisão"
        tone={confirmVideoDecision === 'aprovar' ? 'emerald' : 'danger'}
        loading={reviewBusy}
        onConfirm={() => void executeVideoDecision()}
        onCancel={() => setConfirmVideoDecision(null)}
      />
    </>
  );
}
