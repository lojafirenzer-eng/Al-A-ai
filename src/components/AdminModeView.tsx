import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Brain,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FlaskConical,
  History,
  LayoutDashboard,
  Link2,
  Lock,
  MessageSquare,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { computeCreatorScore, getScoreLevel } from '../state/scoreEngine.ts';
import { CreatorRecord, CreatorTier, ScoreIndicators, ScoreWeights, VideoSubmission } from '../state/types.ts';
import { getProgressiveVideoTier, useCreatorRewardsStore } from '../state/useCreatorRewardsStore.tsx';
import { useAuth } from '../state/AuthContext.tsx';
import { adminSetCreatorLiveAccess, fetchCreatorPrivateContact } from '../lib/platformService.ts';
import { PostalAddress, formatAddress } from '../lib/address.ts';
import { formatBRL, formatDateTimeBR, safeHttpHref } from '../lib/format.ts';
import { AdminCommunityConfigPanel } from './admin/AdminCommunityConfigPanel.tsx';
import { AdminExternalOperationsTab } from './admin/AdminExternalOperationsTab.tsx';
import { AdminMansaryRevenueTab } from './admin/AdminMansaryRevenueTab.tsx';
import { AdminMarketplaceEconomyControls } from './admin/AdminMarketplaceEconomyControls.tsx';
import { AdminUsageMetricsPanel } from './admin/AdminUsageMetricsPanel.tsx';
import { AdminUsersTab } from './admin/AdminUsersTab.tsx';
import { AdminInsightsTab } from './admin/AdminInsightsTab.tsx';
import { AdminBrainTab } from './admin/AdminBrainTab.tsx';
import { consumePairingFromUrl } from '../lib/sellerAgent.ts';
import { AdminPasswordLogin, AdminPasswordSetupCard } from './admin/AdminPasswordLogin.tsx';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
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
  | 'users'
  | 'insights'
  | 'brain'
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
  const { user, authReady, authBusy, isAdmin, demoMode, setDemoMode, logout, refreshUser } =
    useAuth();

  const {
    state,
    isProductionLive,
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

  // Opened by the local agent with a pairing code → save it and go straight to the Brain tab.
  const [tab, setTab] = useState<AdminTab>(() => (consumePairingFromUrl() ? 'brain' : 'overview'));
  const [auditOpen, setAuditOpen] = useState(false);

  // Filters
  const [creatorFilter, setCreatorFilter] = useState('pendentes');
  const [videoFilter, setVideoFilter] = useState('pendentes');

  const [liveAccessBusy, setLiveAccessBusy] = useState(false);
  const [liveAccessError, setLiveAccessError] = useState('');

  async function handleToggleLiveAccess(enabled: boolean) {
    if (!selectedCreator) return;
    setLiveAccessBusy(true);
    setLiveAccessError('');
    try {
      await adminSetCreatorLiveAccess({ creatorId: selectedCreator.id, creatorName: selectedCreator.name, enabled });
      setSelectedCreator({ ...selectedCreator, liveAccess: enabled });
    } catch (err) {
      setLiveAccessError(err instanceof Error ? err.message : 'Não foi possível alterar a liberação.');
    } finally {
      setLiveAccessBusy(false);
    }
  }

  // Creator Inspection Drawer (fetches isolated PII in production)
  const [selectedCreator, setSelectedCreator] = useState<CreatorRecord | null>(null);
  const [selectedCreatorPii, setSelectedCreatorPii] = useState<{
    email: string;
    whatsapp: string;
    cpf: string;
    uf: string;
    pixType?: string;
    pixKey?: string;
    address?: PostalAddress | null;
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
      <div className="mx-auto max-w-md p-6 py-16 text-center text-sm text-faint">
        Verificando credenciais administrativas...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] bg-subtle flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-ink text-[#38BDF8] shrink-0">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-ink">Acesso Administrativo Restrito</h1>
              <p className="text-xs text-faint">
                Somente a conta autorizada pode acessar a gestão global.
              </p>
            </div>
          </div>

          {/* Admin access is e-mail + password only (no Google). Never reveal which e-mail is the admin. */}
          {user ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-line bg-subtle p-3.5 text-xs text-muted">
                {user.emailVerified ? (
                  <p>
                    A conta <span className="font-mono text-danger">{user.email}</span> não tem acesso administrativo.
                  </p>
                ) : (
                  <p>
                    Confirme o e-mail <span className="font-mono">{user.email}</span> pelo link que enviamos e depois clique em
                    "Já confirmei".
                  </p>
                )}
              </div>
              {!user.emailVerified && (
                <button
                  type="button"
                  onClick={() => void refreshUser()}
                  className="min-h-[48px] w-full rounded-full bg-ink px-5 text-sm font-semibold text-white"
                >
                  Já confirmei
                </button>
              )}
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void logout()}
                className="min-h-[48px] w-full rounded-full border border-ink px-5 text-sm font-semibold text-ink disabled:opacity-60"
              >
                Sair e entrar com outra conta
              </button>
            </div>
          ) : (
            <AdminPasswordLogin />
          )}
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

  const weightSum =
    weights.videoQuality +
    weights.consistency +
    weights.commercial +
    weights.compliance +
    weights.liveQuality;

  function exportDailyTop3Csv() {
    const rows = [
      ['Criador', 'Handle', 'UF', 'VideosValidosHoje', 'PontosHoje', 'ElegivelPodioDiario'],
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
          id: 'users',
          label: 'Usuários',
          shortLabel: 'Usuários',
          icon: Users,
        },
        {
          id: 'insights',
          label: 'Inteligência',
          shortLabel: 'Dados',
          icon: BarChart3,
        },
        {
          id: 'brain',
          label: 'Cérebro (Leitor do Seller)',
          shortLabel: 'Cérebro',
          icon: Brain,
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
          label: 'Painel ao Vivo',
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
        profileLabel="Painel Admin"
        profileSubtitle={isProductionLive ? 'Produção Real · Supabase' : 'Modo Teste Isolado'}
        navGroups={navGroups}
        activeTab={tab}
        onSelectTab={(id) => setTab(id as AdminTab)}
        headerRight={
          <button
            type="button"
            onClick={() => setAuditOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
          >
            <History className="h-4 w-4 text-ink" />
            <span className="hidden sm:inline">Auditoria</span>
            <span className="font-mono text-[11px] text-faint tabular-nums">
              ({state.auditLogs.length})
            </span>
          </button>
        }
        sidebarFooter={
          <div className="rounded-2xl border border-line bg-subtle p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-ink">
                {demoMode ? 'Modo Teste' : 'Produção Real'}
              </span>
              {demoMode ? (
                <FlaskConical className="h-4 w-4 text-warning" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-success" />
              )}
            </div>
            <p className="text-[11px] text-faint leading-snug">
              {demoMode
                ? 'Dados fictícios isolados do banco real.'
                : 'Conectado ao banco de produção (Supabase).'}
            </p>
            <button
              type="button"
              onClick={() => setDemoMode(!demoMode)}
              className="w-full min-h-[38px] rounded-full border border-line bg-white px-3 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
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
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-br from-ink to-ink px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink transition-all"
                >
                  <Eye className="h-4 w-4" />
                  Revisar vídeos ({reviewQueueVideos.length})
                </button>
              }
            />

            {!demoMode && <AdminUsageMetricsPanel />}

            {!demoMode && <AdminPasswordSetupCard />}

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
                hint={demoMode ? 'Simulado · assinaturas, taxas e gestão' : 'Ainda sem registro no banco'}
                tone={demoMode ? 'emerald' : 'default'}
                onClick={() => setTab('mansary_revenue')}
              />
            </div>

            {/* Compact secondary operational queues strip (replaces redundant 2nd KPI row) */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 text-xs">
              <span className="font-semibold text-faint mr-1">Demais filas:</span>
              <button
                type="button"
                onClick={() => setTab('live')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-line bg-subtle px-3 font-medium text-ink hover:bg-subtle"
              >
                Lives pendentes
                <span className="font-mono font-bold tabular-nums text-ink">
                  {pendingLives.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTab('score')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-line bg-subtle px-3 font-medium text-ink hover:bg-subtle"
              >
                Contestações de score
                <span className="font-mono font-bold tabular-nums text-ink">
                  {pendingContestations.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTab('appeals')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 font-medium ${
                  openAlerts > 0
                    ? 'border-danger/25 bg-danger-soft text-danger hover:bg-danger-soft'
                    : 'border-line bg-subtle text-ink hover:bg-subtle'
                }`}
              >
                Alertas antifraude
                <span className="font-mono font-bold tabular-nums">{openAlerts}</span>
              </button>
            </div>

            {/* Priority Pending Queues */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-line bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">
                    Vídeos aguardando aprovação ({reviewQueueVideos.length})
                  </h2>
                  {reviewQueueVideos.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setTab('videos')}
                      className="text-xs font-semibold text-ink hover:underline whitespace-nowrap"
                    >
                      Ver todos ({reviewQueueVideos.length})
                    </button>
                  )}
                </div>
                {reviewQueueVideos.length === 0 ? (
                  <p className="text-xs text-faint py-4">
                    Nenhum vídeo pendente no momento.
                  </p>
                ) : (
                  <div className="divide-y divide-line/70">
                    {reviewQueueVideos.slice(0, 4).map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">
                            {v.creatorName} · {v.productName}
                          </p>
                          <p className="truncate text-faint">{formatDateTimeBR(v.createdAt)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openVideoDrawer(v)}
                          className="min-h-[38px] rounded-full bg-ink px-4 font-semibold text-white hover:bg-brand-strong transition-colors shrink-0"
                        >
                          Revisar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-line bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">
                    Criadores em triagem ({pendingCreators.length})
                  </h2>
                  {pendingCreators.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setTab('triage')}
                      className="text-xs font-semibold text-ink hover:underline whitespace-nowrap"
                    >
                      Ver todos ({pendingCreators.length})
                    </button>
                  )}
                </div>
                {pendingCreators.length === 0 ? (
                  <p className="text-xs text-faint py-4">
                    Todos os cadastros atuais já foram revisados.
                  </p>
                ) : (
                  <div className="divide-y divide-line/70">
                    {pendingCreators.slice(0, 4).map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 py-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">
                            {c.name} <span className="font-normal text-faint">{c.tiktokHandle}</span>
                          </p>
                          <p className="truncate text-faint">
                            {c.followers.toLocaleString('pt-BR')} seguidores · {c.tier}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openCreatorDrawer(c)}
                          className="min-h-[38px] rounded-full border border-line bg-white px-4 font-semibold text-ink hover:bg-subtle shrink-0"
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
        {tab === 'users' && <AdminUsersTab />}

        {tab === 'insights' && <AdminInsightsTab />}

        {tab === 'brain' && <AdminBrainTab />}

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
                      <p className="font-semibold text-ink">{c.name}</p>
                      <p className="text-[11px] text-faint">{c.tiktokHandle}</p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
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
                  render: (c) => <span className="text-muted">{c.tier}</span>,
                },
                {
                  key: 'score',
                  header: 'Pontuação',
                  align: 'right',
                  render: (c) => (
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {computeCreatorScore(c.scoreIndicators, state.scoreWeights)} pts
                    </span>
                  ),
                },
                {
                  key: 'videos',
                  header: 'Vídeos',
                  align: 'right',
                  render: (c) => (
                    <span className="font-mono text-muted tabular-nums">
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
                      className="min-h-[36px] rounded-lg bg-ink px-3 text-xs font-semibold text-white hover:bg-ink"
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
                        <p className="text-sm font-bold text-ink truncate">{c.name}</p>
                        <p className="text-xs text-faint">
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
                    <div className="flex items-center justify-between text-xs text-muted border-t border-subtle pt-2.5">
                      <span className="font-mono tabular-nums">Pontuação: {sc} pts</span>
                      <span className="font-mono tabular-nums">
                        {c.validVideosTotal} vídeos válidos
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openCreatorDrawer(c)}
                      className="w-full min-h-[44px] rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-ink"
                    >
                      Ver ficha e decidir triagem
                    </button>
                  </div>
                );
              }}
            />

            {/* Preserved Referral Triage & Missions Panel */}
            {state.referrals.length > 0 && (
              <div className="rounded-xl border border-line bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-ink">
                  Elegibilidade do Programa Indique e Ganhe ({state.economyConfig.referralMinValidVideos || 30} vídeos)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-faint">
                        <th className="py-2 pr-3 font-semibold">Indicado</th>
                        <th className="py-2 px-3 font-semibold">Triagem</th>
                        <th className="py-2 px-3 font-semibold">Vídeos</th>
                        <th className="py-2 px-3 font-semibold">Bônus</th>
                        <th className="py-2 pl-3 font-semibold">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-subtle">
                      {state.referrals.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 font-medium text-ink">
                            {r.referredName} <span className="text-faint">· {r.referredHandle}</span>
                          </td>
                          <td className="py-2.5 px-3">{r.verificationStatus}</td>
                          <td className="py-2.5 px-3 font-mono font-semibold tabular-nums">
                            {r.validVideosCount}/{r.targetVideosCount}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-success tabular-nums">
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
                                  className="min-h-[34px] rounded-lg border border-line-strong bg-white px-2.5 font-semibold text-muted hover:bg-subtle"
                                >
                                  +5 vídeos
                                </button>
                                <button
                                  type="button"
                                  onClick={() => advanceReferralProgress(r.id, 10)}
                                  className="min-h-[34px] rounded-full bg-gradient-to-br from-ink to-ink px-3 font-semibold text-white hover:from-brand-strong hover:to-ink"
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
                  label: 'Reprovados / Strike',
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
                        <p className="font-semibold text-ink">
                          {v.creatorName}
                          {inTriage && (
                            <span className="ml-1.5 text-[11px] font-semibold text-warning">
                              · Em triagem
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-faint">{v.productName}</p>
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
                      className="inline-flex items-center gap-1 font-medium text-ink hover:underline max-w-[220px] truncate"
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
                          ? 'Strike'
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
                    <span className="font-mono text-ink tabular-nums">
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
                          ? 'bg-gradient-to-br from-ink to-ink text-white hover:from-brand-strong hover:to-ink'
                          : 'border border-line bg-white text-muted hover:bg-subtle'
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
                        <p className="text-sm font-bold text-ink truncate">{v.productName}</p>
                        <p className="text-xs text-faint">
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
                            ? 'Strike'
                            : 'Reprovado'
                        }
                      />
                    </div>

                    <a
                      href={safeHttpHref(v.tiktokUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-[42px] items-center justify-between rounded-xl border border-line bg-subtle px-3 text-xs font-medium text-ink"
                    >
                      <span className="truncate">{v.tiktokUrl}</span>
                      <ExternalLink className="h-4 w-4 shrink-0 ml-2" />
                    </a>

                    <div className="flex items-center justify-between text-[11px] text-faint">
                      <span>{formatDateTimeBR(v.createdAt)}</span>
                      <span className="font-mono font-semibold text-ink tabular-nums">
                        +{v.creditsAwarded} CC
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openVideoDrawer(v)}
                      className="w-full min-h-[46px] rounded-full bg-gradient-to-br from-ink to-ink px-4 text-xs font-semibold text-white hover:from-brand-strong hover:to-ink"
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
              description="Valide transmissões enviadas pelos criadores e aprove pedidos de co-patrocínio de Impulso ao Vivo."
            />

            <div className="rounded-xl border border-line bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-ink">
                Validação de Transmissões ao Vivo ({pendingLives.length} pendente(s))
              </h2>
              {state.liveBroadcasts.map((lb) => (
                <div
                  key={lb.id}
                  className="rounded-xl border border-line p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-bold text-ink">
                      {lb.creatorName} · {lb.campaignTitle}
                    </p>
                    <p className="text-muted">
                      {lb.durationMinutes} min · Pico {lb.peakViewers} espectadores · Vendas{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {formatBRL(lb.estimatedGmvBrl)}
                      </span>
                    </p>
                    <a
                      href={safeHttpHref(lb.liveUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-ink hover:underline break-all"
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
                        className="min-h-[42px] rounded-full bg-gradient-to-br from-ink to-ink px-4 font-semibold text-white hover:from-brand-strong hover:to-ink"
                      >
                        Validar (+{state.economyConfig.ccPerValidLive} CC)
                      </button>
                      <button
                        type="button"
                        onClick={() => validateLiveBroadcast(lb.id, false)}
                        className="min-h-[42px] rounded-xl border border-danger/25 px-3.5 font-semibold text-danger hover:bg-danger-soft"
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

            <div className="rounded-xl border border-line bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-ink">
                Impulsos ao Vivo (Governança Administrativa)
              </h2>
              {state.liveBoosts.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-line p-4 text-xs"
                >
                  <div>
                    <p className="font-bold text-ink">
                      {b.creatorName} · {b.format} ({b.plannedLives} transmissões)
                    </p>
                    <p className="text-faint mt-0.5">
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
                      className="min-h-[42px] rounded-xl bg-ink px-4 font-semibold text-white hover:bg-ink"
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
              <div className="rounded-xl border border-line bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink">
                    Pesos dos Indicadores (Soma = 100%)
                  </h2>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      weightSum === 100 ? 'text-success' : 'text-danger'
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
                      ['liveQuality', 'Lives (%)'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <div key={k}>
                      <label className="mb-1 block text-muted">{lbl}</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={weights[k]}
                        onChange={(e) =>
                          setWeights((prev) => ({ ...prev, [k]: Number(e.target.value) }))
                        }
                        className="w-full min-h-[42px] rounded-xl border border-line-strong px-3 font-mono tabular-nums"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => updateScoreWeights(weights)}
                  className="min-h-[44px] rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:bg-ink"
                >
                  Salvar Pesos Globais
                </button>
              </div>

              <div className="rounded-xl border border-line bg-white p-5 space-y-4">
                <h2 className="text-sm font-bold text-ink">Faixas de Níveis</h2>
                <div className="space-y-2.5 text-xs">
                  {levels.map((lvl, idx) => (
                    <div key={lvl.id} className="grid grid-cols-12 items-center gap-2">
                      <span className="col-span-4 font-semibold text-ink">{lvl.name}</span>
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
                        className="col-span-3 min-h-[40px] rounded-lg border border-line-strong px-2 font-mono tabular-nums"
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
                        className="col-span-3 min-h-[40px] rounded-lg border border-line-strong px-2 font-mono tabular-nums"
                      />
                      <span className="col-span-2 text-faint">pts</span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => updateScoreLevels(levels)}
                  className="min-h-[44px] rounded-full bg-gradient-to-br from-ink to-ink px-5 text-xs font-semibold text-white hover:from-brand-strong hover:to-ink"
                >
                  Salvar Faixas
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-ink">
                Ajuste Manual Auditável de Pontuação
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 text-xs">
                <select
                  value={manualCreatorId || state.creators[0]?.id || ''}
                  onChange={(e) => setManualCreatorId(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-line-strong bg-white px-3"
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
                  className="min-h-[44px] rounded-xl border border-line-strong bg-white px-3"
                >
                  <option value="videoQuality">Qualidade vídeos</option>
                  <option value="consistency">Consistência</option>
                  <option value="commercial">Comercial</option>
                  <option value="compliance">Cumprimento</option>
                  <option value="liveQuality">Transmissões ao vivo</option>
                </select>
                <input aria-label="+5 ou -5"
                  type="number"
                  inputMode="numeric"
                  value={manualDelta}
                  onChange={(e) => setManualDelta(e.target.value)}
                  placeholder="+5 ou -5"
                  className="min-h-[44px] rounded-xl border border-line-strong px-3 font-mono"
                />
                <input aria-label="Justificativa"
                  type="text"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="Justificativa"
                  className="min-h-[44px] rounded-xl border border-line-strong px-3"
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
                  className="min-h-[44px] rounded-xl bg-ink px-4 font-semibold text-white hover:bg-ink"
                >
                  Aplicar Ajuste
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-ink">
                Contestações Pendentes ({pendingContestations.length})
              </h2>
              {pendingContestations.length === 0 ? (
                <p className="text-xs text-faint">Nenhuma contestação de pontuação pendente.</p>
              ) : (
                pendingContestations.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-warning/25 bg-warning-soft/40 p-4 text-xs flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-bold text-ink">
                        {ev.creatorName} · {ev.delta} pts ({ev.reason})
                      </p>
                      <p className="text-muted mt-1">
                        Argumento: &ldquo;{ev.contestationReason}&rdquo;
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => resolveScoreContestation(ev.id, true)}
                        className="min-h-[42px] rounded-full bg-gradient-to-br from-ink to-ink px-4 font-semibold text-white hover:from-brand-strong hover:to-ink"
                      >
                        Deferir
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveScoreContestation(ev.id, false)}
                        className="min-h-[42px] rounded-xl border border-line-strong bg-white px-3.5 font-semibold text-muted"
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
              <div className="rounded-xl border border-line bg-white p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <h2 className="text-sm font-bold text-ink">Recursos de Estorno e Infrações</h2>
                </div>
                {state.clawbackAppeals.map((a) => (
                  <div key={a.id} className="rounded-xl border border-line p-4 text-xs space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-ink">
                        {a.creatorName} · {a.type === 'Clawback' ? 'Estorno' : 'Infração'} ({a.amountBrlOrPoints})
                      </span>
                      <span className="font-semibold uppercase text-muted">{a.status}</span>
                    </div>
                    <p className="text-muted">{a.reason}</p>
                    <p className="text-ink italic">&ldquo;{a.creatorArgument}&rdquo;</p>
                    {a.status === 'pendente' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => resolveClawbackAppeal(a.id, true)}
                          className="min-h-[40px] rounded-full bg-gradient-to-br from-ink to-ink px-4 font-semibold text-white hover:from-brand-strong hover:to-ink"
                        >
                          Deferir
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveClawbackAppeal(a.id, false)}
                          className="min-h-[40px] rounded-lg border border-danger/25 px-3.5 font-semibold text-danger"
                        >
                          Indeferir
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-line bg-white p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-danger" />
                  <h2 className="text-sm font-bold text-ink">Grupos de IP e Dispositivo</h2>
                </div>
                {state.ipClusters.map((cl) => (
                  <div key={cl.id} className="rounded-xl border border-line p-4 text-xs space-y-2">
                    <div className="flex justify-between gap-2 font-mono">
                      <span className="font-bold text-ink">
                        {cl.ipRange} · {cl.deviceHash}
                      </span>
                      <span className="font-sans font-semibold uppercase text-danger">
                        {cl.status}
                      </span>
                    </div>
                    <p className="text-muted">
                      Contas: {cl.accountsInvolved.join(', ')} — {cl.riskReason}
                    </p>
                    {cl.status === 'aberto' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => resolveIpCluster(cl.id, 'bloqueado')}
                          className="min-h-[40px] rounded-lg bg-danger px-3.5 font-semibold text-white hover:bg-danger"
                        >
                          Bloquear Grupo
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveIpCluster(cl.id, 'descartado')}
                          className="min-h-[40px] rounded-lg border border-line-strong px-3.5 font-semibold text-muted"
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
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line-strong bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle"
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
                    <span className="font-semibold text-ink">
                      {c.name} <span className="font-normal text-faint">· {c.tiktokHandle}</span>
                    </span>
                  ),
                },
                {
                  key: 'videos',
                  header: 'Vídeos Hoje',
                  align: 'right',
                  render: (c) => (
                    <span className="font-mono font-bold text-success tabular-nums">
                      {c.dailyVideosToday || 0}
                    </span>
                  ),
                },
                {
                  key: 'pts',
                  header: 'Pontos Hoje',
                  align: 'right',
                  render: (c) => (
                    <span className="font-mono text-ink tabular-nums">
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
                            ? 'bg-danger-soft text-danger'
                            : 'border border-line text-muted hover:bg-subtle'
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
                      <span className="font-bold text-ink">{c.name}</span>
                      <span className="font-mono font-bold text-success tabular-nums">
                        {c.dailyVideosToday || 0} vídeos · {c.dailyPointsToday} pts
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-faint">Pontuação: {sc} pts</span>
                      <button
                        type="button"
                        onClick={() => togglePayoutHold(c.id)}
                        className={`min-h-[38px] rounded-lg px-3 font-semibold ${
                          held ? 'bg-danger-soft text-danger' : 'border border-line-strong text-muted'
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
                className="flex-1 min-h-[48px] rounded-full bg-gradient-to-br from-ink to-ink px-4 text-sm font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink"
              >
                Aprovar criador
              </button>
              <button
                type="button"
                onClick={() => setConfirmCreatorAction('reject')}
                className="flex-1 min-h-[48px] rounded-full border border-danger/25 bg-white px-4 text-sm font-semibold text-danger hover:bg-danger-soft"
              >
                Recusar cadastro
              </button>
            </div>
          )
        }
      >
        {selectedCreator && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-subtle p-3.5">
              <div>
                <p className="text-faint">Pontuação atual</p>
                <p className="mt-0.5 font-mono text-base font-bold text-ink tabular-nums">
                  {computeCreatorScore(selectedCreator.scoreIndicators, state.scoreWeights)} pts
                </p>
              </div>
              <div>
                <p className="text-faint">Seguidores</p>
                <p className="mt-0.5 font-mono text-base font-bold text-ink tabular-nums">
                  {selectedCreator.followers.toLocaleString('pt-BR')}
                </p>
              </div>
              <div>
                <p className="text-faint">Vídeos aprovados</p>
                <p className="mt-0.5 font-mono font-semibold text-ink tabular-nums">
                  {selectedCreator.validVideosTotal}
                </p>
              </div>
              <div>
                <p className="text-faint">Código indicação</p>
                <p className="mt-0.5 font-mono font-semibold text-ink">
                  {selectedCreator.referralCode || '—'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-ink">Transmissões ao Vivo</p>
                  <p className="mt-0.5 text-faint">
                    {selectedCreator.liveAccess
                      ? 'Liberadas: o criador vê e usa a área de transmissões.'
                      : 'Bloqueadas: o criador não vê a área de transmissões.'}
                  </p>
                </div>
                {demoMode ? (
                  <span className="text-faint">Disponível só em Produção Real</span>
                ) : (
                  <button
                    type="button"
                    disabled={liveAccessBusy}
                    aria-pressed={selectedCreator.liveAccess === true}
                    onClick={() => void handleToggleLiveAccess(!selectedCreator.liveAccess)}
                    className={selectedCreator.liveAccess ? BTN_SECONDARY : BTN_PRIMARY}
                  >
                    {liveAccessBusy
                      ? 'Salvando…'
                      : selectedCreator.liveAccess
                      ? 'Bloquear transmissões'
                      : 'Liberar transmissões'}
                  </button>
                )}
              </div>
              {liveAccessError && <p role="alert" className="mt-2 text-danger">{liveAccessError}</p>}
            </div>

            <div className="rounded-xl border border-line p-4 space-y-2">
              <p className="font-bold text-ink">Dados Privados de Contato (PII Protegido)</p>
              {piiLoading ? (
                <p className="text-faint">Carregando dados protegidos...</p>
              ) : (
                <div className="space-y-1 text-muted">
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
                    Endereço:{' '}
                    <span>
                      {selectedCreatorPii?.address
                        ? formatAddress(selectedCreatorPii.address)
                        : selectedCreator.address
                        ? formatAddress(selectedCreator.address)
                        : `Não informado · UF ${selectedCreatorPii?.uf || selectedCreator.uf || 'SP'}`}
                    </span>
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
                <label className="mb-1 block font-semibold text-muted">
                  Categoria do criador
                </label>
                <select aria-label="Categoria do criador"
                  value={triageTier}
                  onChange={(e) => setTriageTier(e.target.value as CreatorTier)}
                  className="w-full min-h-[44px] rounded-xl border border-line-strong bg-white px-3 text-sm"
                >
                  <option value="Produtor IA">Produtor IA</option>
                  <option value="Creator Afiliado">Criador Afiliado</option>
                  <option value="Creator Verificado">Criador Verificado</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-muted">
                  Motivo (caso recuse)
                </label>
                <input aria-label="Motivo (caso recuse)"
                  type="text"
                  value={triageRejectReason}
                  onChange={(e) => setTriageRejectReason(e.target.value)}
                  placeholder="Ex.: Perfil privado ou link TikTok inconsistente"
                  className="w-full min-h-[44px] rounded-xl border border-line-strong px-3 text-sm"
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
                className="w-full min-h-[48px] rounded-full bg-gradient-to-br from-ink to-ink px-4 text-sm font-semibold text-white shadow-sm shadow-ink/20 hover:from-brand-strong hover:to-ink"
              >
                Aprovar vídeo (+{reviewCC} CC · +{reviewDailyPts} pts)
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmVideoDecision('reprovar')}
                  className="min-h-[46px] rounded-full border border-line bg-white px-3 text-xs font-semibold text-ink hover:bg-subtle"
                >
                  Reprovar sem strike
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmVideoDecision('strike')}
                  className="min-h-[46px] rounded-full bg-danger px-3 text-xs font-semibold text-white hover:bg-danger"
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
              className="flex min-h-[48px] items-center justify-between gap-2 rounded-2xl border border-ink/20 bg-ink/[0.06] px-4 text-sm font-semibold text-ink hover:bg-brand-strong/10"
            >
              <span className="truncate">Abrir vídeo original no TikTok</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>

            <div className="rounded-xl border border-line bg-subtle p-3.5 space-y-1">
              <p className="text-faint">URL registrada (com trava anti-duplicidade)</p>
              <p className="font-mono text-[11px] text-ink break-all">
                {selectedVideo.tiktokUrl}
              </p>
              <p className="text-faint pt-1">
                Enviado em: {formatDateTimeBR(selectedVideo.createdAt)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block font-semibold text-muted">Nota (0–100)</label>
                <input aria-label="Nota (0–100)"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={reviewScore}
                  onChange={(e) => setReviewScore(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-line-strong px-3 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-muted">Moedas (CC)</label>
                <input aria-label="Moedas (CC)"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={500}
                  value={reviewCC}
                  onChange={(e) => setReviewCC(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-line-strong px-3 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-muted">Pts Diários</label>
                <input aria-label="Pts Diários"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={500}
                  value={reviewDailyPts}
                  onChange={(e) => setReviewDailyPts(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-line-strong px-3 font-mono text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-muted">
                Retorno para o criador
              </label>
              <textarea aria-label="Retorno para o criador"
                rows={3}
                value={reviewFeedback}
                onChange={(e) => setReviewFeedback(e.target.value)}
                placeholder="Ex.: Excelente demonstração do produto e chamada clara para compra."
                className="w-full rounded-xl border border-line bg-subtle p-3 text-sm text-ink focus:border-ink focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/20"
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
            ? 'Logs imutáveis salvos no banco'
            : 'Logs locais com opção de desfazer'
        }
        onClose={() => setAuditOpen(false)}
      >
        <div className="divide-y divide-subtle text-xs">
          {state.auditLogs.length === 0 ? (
            <p className="py-6 text-center text-faint">Nenhuma ação registrada ainda.</p>
          ) : (
            state.auditLogs.map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    [{log.actor}] {log.action}
                  </p>
                  <p className="text-faint mt-0.5 break-words">
                    {log.details} · {formatDateTimeBR(log.createdAt)}
                  </p>
                </div>
                {log.undoPayload && !isProductionLive && (
                  <button
                    type="button"
                    onClick={() => undoAuditAction(log.id)}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-line-strong bg-subtle px-2.5 font-semibold text-ink hover:bg-subtle"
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
