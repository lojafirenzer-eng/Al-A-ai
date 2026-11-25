import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Copy,
  ExternalLink,
  Gift,
  LayoutDashboard,
  LogIn,
  LogOut,
  MessageSquare,
  Radio,
  ShieldCheck,
  Store,
  Trophy,
  UserCircle,
  Users,
} from 'lucide-react';
import { getProgressiveVideoTier, useCreatorRewardsStore } from '../state/useCreatorRewardsStore.tsx';
import { useFirebaseAuth } from '../state/FirebaseAuthContext.tsx';
import { VideoSubmission } from '../state/types.ts';
import { formatBRL, formatDateTimeBR, safeHttpHref } from '../lib/format.ts';
import { CreatorScoreEmblem } from './CreatorScoreEmblem.tsx';
import { RewardsHubSection, RewardsMarketplaceTab } from './creator/RewardsMarketplaceTab.tsx';
import { LiveRewardsTab } from './creator/LiveRewardsTab.tsx';
import { RankingChallengesTab, RankingHubSection } from './creator/RankingChallengesTab.tsx';
import { StoreRankingTab, StoresHubSection } from './creator/StoreRankingTab.tsx';
import { LegalModal } from './LegalModal.tsx';
import { CompleteCreatorOnboardingModal } from './CompleteOnboardingModals.tsx';
import {
  ConsolidatedStatusNotice,
  DataTable,
  DetailDrawer,
  KpiCard,
  MansoryAppShell,
  NavGroup,
  PageHeader,
  StatusText,
} from './ui/MansoryUI.tsx';

type CreatorTabId =
  | 'dashboard'
  | 'stores'
  | 'ranking'
  | 'marketplace'
  | 'live'
  | 'referrals'
  | 'community'
  | 'profile';

function videoStatusMeta(status: VideoSubmission['status']): {
  label: string;
  tone: 'success' | 'warning' | 'danger';
} {
  if (status === 'aprovado') return { label: 'Aprovado', tone: 'success' };
  if (status === 'reprovado') return { label: 'Reprovado', tone: 'danger' };
  return { label: 'Aguardando Admin', tone: 'warning' };
}

interface CreatorModeViewProps {
  onGoToOfficialRegistration?: () => void;
  onReturnToSite?: () => void;
}

export function CreatorModeView({
  onGoToOfficialRegistration,
  onReturnToSite,
}: CreatorModeViewProps = {}) {
  const {
    state,
    activeCreator,
    activeCreatorScore,
    activeCreatorLevel,
    hasRealCreatorProfile,
    toggleWhatsappGroup,
    updateActiveCreatorProfile,
  } = useCreatorRewardsStore();

  const { user, isAdmin, demoMode, signInWithGoogle, logout } = useFirebaseAuth();

  const [tab, setTab] = useState<CreatorTabId>('dashboard');
  const [storesHubNav, setStoresHubNav] = useState<{
    section: StoresHubSection;
    productId?: string;
    nonce: number;
  }>({ section: 'ranking', nonce: 0 });
  const [rankingHubNav, setRankingHubNav] = useState<{
    section: RankingHubSection;
    nonce: number;
  }>({ section: 'podium', nonce: 0 });
  const [rewardsHubNav, setRewardsHubNav] = useState<{
    section: RewardsHubSection;
    nonce: number;
  }>({ section: 'coupons', nonce: 0 });

  const [legalOpen, setLegalOpen] = useState(false);
  const [completeOnboardingOpen, setCompleteOnboardingOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<VideoSubmission | null>(null);
  const [videoStatusFilter, setVideoStatusFilter] = useState<string>('all');

  const [copiedRef, setCopiedRef] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState(false);

  // Profile form state
  const [editEmail, setEditEmail] = useState(activeCreator.email);
  const [editWhatsapp, setEditWhatsapp] = useState(activeCreator.whatsapp);

  useEffect(() => {
    setEditEmail(activeCreator.email);
    setEditWhatsapp(activeCreator.whatsapp);
  }, [activeCreator.id, activeCreator.email, activeCreator.whatsapp]);

  const myVideos = useMemo(
    () => state.videos.filter((v) => v.creatorId === activeCreator.id),
    [state.videos, activeCreator.id]
  );

  const pendingVideosCount = myVideos.filter((v) => v.status === 'revisao_humana').length;
  const approvedVideosCount = myVideos.filter((v) => v.status === 'aprovado').length;
  const rejectedVideosCount = myVideos.filter((v) => v.status === 'reprovado').length;

  const filteredMyVideos = useMemo(() => {
    if (videoStatusFilter === 'pending') return myVideos.filter((v) => v.status === 'revisao_humana');
    if (videoStatusFilter === 'approved') return myVideos.filter((v) => v.status === 'aprovado');
    if (videoStatusFilter === 'rejected') return myVideos.filter((v) => v.status === 'reprovado');
    return myVideos;
  }, [myVideos, videoStatusFilter]);

  const currentVideoTier = getProgressiveVideoTier(
    activeCreator.validVideosTotal,
    state.economyConfig
  );

  const dailyLeaderRank =
    [...state.creators]
      .filter((c) => c.verificationStatus === 'Aprovado')
      .sort(
        (a, b) =>
          (b.dailyVideosToday || 0) - (a.dailyVideosToday || 0) ||
          b.dailyPointsToday - a.dailyPointsToday ||
          b.validVideosTotal - a.validVideosTotal
      )
      .findIndex((c) => c.id === activeCreator.id) + 1;

  function navigateTo(nextTab: string, productId?: string) {
    if (nextTab === 'products' || nextTab === 'submit' || nextTab === 'stores') {
      const section: StoresHubSection =
        nextTab === 'products' ? 'products' : nextTab === 'submit' ? 'submit' : 'ranking';
      setStoresHubNav((prev) => ({ section, productId, nonce: prev.nonce + 1 }));
      setTab('stores');
      return;
    }
    if (nextTab === 'score' || nextTab === 'ranking') {
      const section: RankingHubSection = nextTab === 'score' ? 'score' : 'podium';
      setRankingHubNav((prev) => ({ section, nonce: prev.nonce + 1 }));
      setTab('ranking');
      return;
    }
    if (nextTab === 'wallet' || nextTab === 'marketplace') {
      const section: RewardsHubSection = nextTab === 'wallet' ? 'wallet' : 'coupons';
      setRewardsHubNav((prev) => ({ section, nonce: prev.nonce + 1 }));
      setTab('marketplace');
      return;
    }
    setTab(nextTab as CreatorTabId);
  }

  function handleCopyReferral() {
    const link = `${window.location.origin}/?ref=${activeCreator.referralCode}`;
    navigator.clipboard?.writeText(link);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  }

  const navGroups: NavGroup[] = [
    {
      label: 'Produção & Lojas',
      items: [
        {
          id: 'dashboard',
          label: 'Painel Geral',
          shortLabel: 'Início',
          icon: LayoutDashboard,
          mobilePrimary: true,
        },
        {
          id: 'stores',
          label: 'Lojas & Enviar Vídeos',
          shortLabel: 'Lojas',
          icon: Store,
          mobilePrimary: true,
        },
        { id: 'live', label: 'Transmissões ao Vivo', shortLabel: 'Lives', icon: Radio },
      ],
    },
    {
      label: 'Desempenho & Ganhos',
      items: [
        {
          id: 'ranking',
          label: 'Score, Ranking e Desafios',
          shortLabel: 'Score',
          icon: Trophy,
          mobilePrimary: true,
        },
        {
          id: 'marketplace',
          label: 'Recompensas e Carteira',
          shortLabel: 'Carteira',
          icon: Gift,
          badge: state.creditBalanceCC > 0 ? state.creditBalanceCC : undefined,
          mobilePrimary: true,
        },
        { id: 'referrals', label: 'Indique e Ganhe', shortLabel: 'Indicar', icon: Users },
      ],
    },
    {
      label: 'Conta',
      items: [
        { id: 'community', label: 'Comunidade e Regras', shortLabel: 'Regras', icon: MessageSquare },
        { id: 'profile', label: 'Meu Perfil', shortLabel: 'Perfil', icon: UserCircle },
      ],
    },
  ];

  const totalCashWallet = state.walletVideosBrl + state.walletReferralsLivesBrl;

  // Mandatory full-registration gate before accessing the Creator Dashboard (non-admin)
  if (!isAdmin && !demoMode) {
    if (!user) {
      return (
        <div className="min-h-screen bg-[#FAFAFA] px-4 py-12 flex items-center justify-center">
          <div className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-7 shadow-xl shadow-black/[0.04] space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B1530] text-[#38BDF8]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#0B1530]">Portal do Criador</p>
              <h1 className="font-display text-xl font-bold text-[#0F1016]">
                Conecte sua conta para acessar
              </h1>
              <p className="text-xs leading-relaxed text-[#4A4B57]">
                Entre com sua conta Google ou conclua seu cadastro oficial de Criador Mansory para
                liberar o painel.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 text-xs font-semibold text-white shadow-md shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
              >
                <LogIn className="h-4 w-4" />
                Entrar com Google
              </button>
              {onGoToOfficialRegistration && (
                <button
                  type="button"
                  onClick={onGoToOfficialRegistration}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full border border-[#E2E8F0] bg-white px-5 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
                >
                  Fazer cadastro oficial de Criador
                </button>
              )}
              {onReturnToSite && (
                <button
                  type="button"
                  onClick={onReturnToSite}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 text-xs font-medium text-[#6E7080] hover:text-[#0F1016]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Voltar ao site institucional
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (!hasRealCreatorProfile) {
      return (
        <div className="min-h-screen bg-[#FAFAFA] px-4 py-12 flex items-center justify-center">
          <div className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-7 shadow-xl shadow-black/[0.04] space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B1530] text-[#38BDF8]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#0B1530]">Cadastro obrigatório</p>
              <h1 className="font-display text-xl font-bold text-[#0F1016]">
                Finalize seu cadastro completo de Criador
              </h1>
              <p className="text-xs leading-relaxed text-[#4A4B57]">
                Sua conta Google (<strong className="text-[#0F1016]">{user.email}</strong>) ainda
                não possui um cadastro completo de Criador. Conclua o formulário oficial para
                entrar na dashboard e iniciar a triagem.
              </p>
            </div>
            <div className="space-y-2.5">
              {onGoToOfficialRegistration && (
                <button
                  type="button"
                  onClick={onGoToOfficialRegistration}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 text-xs font-semibold text-white shadow-md shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                >
                  Ir para o cadastro completo
                </button>
              )}
              <div className="flex items-center justify-center gap-3 pt-1">
                {onReturnToSite && (
                  <button
                    type="button"
                    onClick={onReturnToSite}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2E8F0] px-4 text-xs font-semibold text-[#4A4B57] hover:bg-[#F1F5FA]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Site
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2E8F0] px-4 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (activeCreator.onboardingPending) {
      return (
        <CompleteCreatorOnboardingModal
          open={true}
          mode="mandatory_page"
          creator={activeCreator}
          onClose={() => {}}
          onBackToSite={onReturnToSite}
          onLogout={() => void logout()}
        />
      );
    }
  }

  return (
    <>
      <MansoryAppShell
        profileLabel="Portal do Criador"
        profileSubtitle={`${activeCreator.name} · ${activeCreatorScore} pts`}
        navGroups={navGroups}
        activeTab={tab}
        onSelectTab={(id) => setTab(id as CreatorTabId)}
        hasTopBar={isAdmin}
        hideSubHeader={true}
        accountMenu={
          !isAdmin && onReturnToSite
            ? {
                displayName: activeCreator.name || user?.displayName || 'Criador Mansory',
                email: user?.email || activeCreator.email || undefined,
                isAuthenticated: Boolean(user),
                onBackToSite: onReturnToSite,
                onSignIn: () => void signInWithGoogle(),
                onLogout: () => void logout(),
              }
            : undefined
        }
        sidebarFooter={
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <CreatorScoreEmblem levelId={activeCreatorLevel.id} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#0F1016]">{activeCreator.name}</p>
                <p className="truncate text-[11px] text-[#6E7080]">
                  {activeCreatorLevel.name} ·{' '}
                  <span className="font-mono font-semibold text-[#0B1530] tabular-nums">
                    {activeCreatorScore} pts
                  </span>
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3">
              <div className="flex items-center justify-between text-[11px] text-[#6E7080]">
                <span>Moedas de Criador</span>
                <Coins className="h-3.5 w-3.5 text-[#0B1530]" />
              </div>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#0F1016]">
                {state.creditBalanceCC.toLocaleString('pt-BR')} CC
              </p>
              {tab !== 'marketplace' && (
                <button
                  type="button"
                  onClick={() => navigateTo('marketplace')}
                  className="mt-2 w-full min-h-[36px] rounded-full border border-[#E2E8F0] bg-white py-1.5 text-center text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
                >
                  Abrir Central
                </button>
              )}
            </div>
          </div>
        }
      >
        {/* SINGLE CONSOLIDATED ONBOARDING / STATUS NOTICE PER SCREEN */}
        {(() => {
          if (!user && !demoMode) {
            return (
              <ConsolidatedStatusNotice
                tone="neutral"
                statusLabel="Acesso de Visitante · Conta não conectada"
                title="Conecte sua conta Google para salvar cadastro, vídeos e pontuação reais"
                pendingItems={['Login Google', 'Cadastro de Criador', 'Envio de vídeos']}
                actionLabel="Entrar com Google"
                onAction={() => void signInWithGoogle()}
              />
            );
          }

          if (user && !hasRealCreatorProfile && !demoMode) {
            return (
              <ConsolidatedStatusNotice
                tone="emerald"
                statusLabel="Etapa 1 de 2 · Cadastro de Criador"
                title="Finalize seu perfil de Criador Mansory para começar a enviar vídeos"
                completedItems={[`Conta Google conectada (${user.email})`]}
                pendingItems={['Dados do perfil TikTok', 'WhatsApp e nichos']}
                actionLabel="Fazer cadastro oficial"
                onAction={() => onGoToOfficialRegistration?.()}
              />
            );
          }

          if (activeCreator.onboardingPending) {
            return (
              <ConsolidatedStatusNotice
                tone="warning"
                statusLabel="Pendência de Cadastro · Etapa 2 de 2"
                title={`Conclua os dados complementares de ${activeCreator.tiktokHandle}`}
                completedItems={['Acesso ao painel liberado', 'Envio de vídeos ativo']}
                pendingItems={['CPF e UF', 'Vídeos de exemplo', 'Ferramentas IA e LGPD']}
                actionLabel="Concluir cadastro"
                onAction={() => setCompleteOnboardingOpen(true)}
              />
            );
          }

          if (
            hasRealCreatorProfile &&
            activeCreator.verificationStatus === 'Em verificação pela equipe' &&
            !demoMode
          ) {
            return (
              <ConsolidatedStatusNotice
                tone="warning"
                statusLabel="Triagem em andamento · Acesso liberado"
                title="Você já pode explorar lojas e enviar links de vídeos enquanto revisamos seu cadastro"
                completedItems={['Conta Google conectada', 'Cadastro enviado']}
                pendingItems={['Aprovação da triagem pelo Admin']}
              />
            );
          }

          return null;
        })()}

        {/* TAB 1 — DASHBOARD */}
        {tab === 'dashboard' && (
          <div className="space-y-6">
            <PageHeader
              title={`Olá, ${activeCreator.name.split(' ')[0]}`}
              description={`${activeCreator.tiktokHandle} · ${activeCreator.verificationStatus} · Faixa ${currentVideoTier.tierLabel}`}
              secondaryAction={
                <button
                  type="button"
                  onClick={() => navigateTo('stores')}
                  className="min-h-[42px] rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
                >
                  Explorar Lojas
                </button>
              }
            />

            {/* Primary KPI Grid (Lean, non-redundant metrics — Comissões Estimadas removed) */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <KpiCard
                label="Moedas de Criador"
                value={`${state.creditBalanceCC.toLocaleString('pt-BR')} CC`}
                hint={`+${currentVideoTier.baseCC} CC por vídeo aprovado`}
                tone="emerald"
                onClick={() => navigateTo('marketplace')}
              />
              <KpiCard
                label="Score do Criador"
                value={`${activeCreatorScore} pts`}
                hint={`${activeCreatorLevel.name} · ${dailyLeaderRank > 0 ? `#${dailyLeaderRank} hoje` : 'Em classificação'}`}
                onClick={() => navigateTo('score')}
              />
              <KpiCard
                label="Vídeos Enviados"
                value={myVideos.length}
                hint={
                  pendingVideosCount > 0
                    ? `${pendingVideosCount} em revisão · ${approvedVideosCount} aprovados`
                    : `${approvedVideosCount} aprovado(s) · ${activeCreator.dailyVideosToday || 0} hoje`
                }
                tone={pendingVideosCount > 0 ? 'amber' : 'default'}
                onClick={() => navigateTo('submit')}
              />
              <KpiCard
                label="Carteira & Prêmios"
                value={formatBRL(totalCashWallet)}
                hint={`Pódio ${formatBRL(state.walletVideosBrl)} · Lives ${formatBRL(state.walletReferralsLivesBrl)}`}
                onClick={() => navigateTo('wallet')}
              />
            </div>

            {/* Paginated DataTable of My Submitted Videos */}
            <div className="space-y-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  Meus Vídeos Enviados ({myVideos.length})
                </h2>
                <p className="text-xs text-gray-500">
                  Toque em qualquer vídeo para abrir nota, feedback da revisão manual e link salvo.
                </p>
              </div>

              <DataTable<VideoSubmission>
                rows={filteredMyVideos}
                rowKey={(v) => v.id}
                pageSize={8}
                searchPlaceholder="Buscar por produto ou link do TikTok..."
                searchPredicate={(v, q) =>
                  v.productName.toLowerCase().includes(q) ||
                  v.tiktokUrl.toLowerCase().includes(q)
                }
                filters={[
                  { id: 'all', label: 'Todos', count: myVideos.length },
                  { id: 'pending', label: 'Aguardando', count: pendingVideosCount },
                  { id: 'approved', label: 'Aprovados', count: approvedVideosCount },
                  { id: 'rejected', label: 'Reprovados', count: rejectedVideosCount },
                ]}
                activeFilter={videoStatusFilter}
                onFilterChange={setVideoStatusFilter}
                onRowClick={(v) => setSelectedVideo(v)}
                emptyTitle="Nenhum vídeo enviado ainda"
                emptyDescription="Escolha um produto em Lojas & Enviar Vídeos e cole o link do seu vídeo do TikTok para começar a pontuar."
                emptyAction={
                  <button
                    type="button"
                    onClick={() => navigateTo('submit')}
                    className="min-h-[42px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                  >
                    Enviar primeiro vídeo
                  </button>
                }
                columns={[
                  {
                    key: 'product',
                    header: 'Produto & Link',
                    render: (v) => (
                      <div className="min-w-0 max-w-[260px]">
                        <p className="font-semibold text-[#0F1016] truncate">{v.productName}</p>
                        <p className="text-[11px] text-[#0B1530] truncate">{v.tiktokUrl}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'quality',
                    header: 'Nota',
                    render: (v) => (
                      <span className="font-mono font-bold text-gray-900">
                        {v.status === 'revisao_humana' ? 'Em análise' : `${v.qualityScore}/100`}
                      </span>
                    ),
                  },
                  {
                    key: 'reward',
                    header: 'Recompensa',
                    render: (v) => (
                      <span className="font-mono font-semibold text-emerald-700">
                        {v.creditsAwarded > 0
                          ? `+${v.creditsAwarded} CC · +${v.dailyPointsAwarded} pts`
                          : '—'}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Situação',
                    render: (v) => {
                      const meta = videoStatusMeta(v.status);
                      return <StatusText tone={meta.tone} label={meta.label} />;
                    },
                  },
                  {
                    key: 'date',
                    header: 'Enviado em',
                    align: 'right',
                    render: (v) => (
                      <span className="font-mono text-gray-500">
                        {formatDateTimeBR(v.createdAt)}
                      </span>
                    ),
                  },
                ]}
                renderMobileCard={(v) => {
                  const meta = videoStatusMeta(v.status);
                  return (
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-gray-900 truncate">{v.productName}</p>
                          <p className="text-[11px] text-gray-500">
                            {formatDateTimeBR(v.createdAt)}
                          </p>
                        </div>
                        <StatusText tone={meta.tone} label={meta.label} />
                      </div>
                      <p className="text-xs text-[#0B1530] truncate">{v.tiktokUrl}</p>
                      <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                        <span className="font-mono text-gray-700">
                          Nota:{' '}
                          <strong>
                            {v.status === 'revisao_humana' ? 'Pendente' : `${v.qualityScore}/100`}
                          </strong>
                        </span>
                        <span className="font-mono font-semibold text-emerald-700">
                          {v.creditsAwarded > 0 ? `+${v.creditsAwarded} CC` : 'Aguardando'}
                        </span>
                      </div>
                    </div>
                  );
                }}
              />
            </div>
          </div>
        )}

        {tab === 'stores' && (
          <StoreRankingTab
            initialSection={storesHubNav.section}
            initialProductId={storesHubNav.productId}
            navigationNonce={storesHubNav.nonce}
          />
        )}
        {tab === 'ranking' && (
          <RankingChallengesTab
            onNavigateTab={navigateTo}
            initialSection={rankingHubNav.section}
            navigationNonce={rankingHubNav.nonce}
          />
        )}
        {tab === 'marketplace' && (
          <RewardsMarketplaceTab
            initialSection={rewardsHubNav.section}
            navigationNonce={rewardsHubNav.nonce}
            onNavigateTab={navigateTo}
          />
        )}
        {tab === 'live' && <LiveRewardsTab />}

        {/* TAB — INDICAÇÕES */}
        {tab === 'referrals' && (
          <div className="space-y-6">
            <PageHeader
              title="Indique e Ganhe"
              description={`Indicação direta (sem multinível): após triagem cadastral, missões de ativação e mínimo de ${state.economyConfig.referralMinValidVideos || 30} vídeos válidos, ambos ganham +${state.economyConfig.ccPerReferralCompleted} CC.`}
            />

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#6E7080]">Seu código e link de convite</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#0F1016]">
                  {activeCreator.referralCode}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyReferral}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#0F1016] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132652] transition-colors"
              >
                {copiedRef ? <Check className="h-4 w-4 text-[#38BDF8]" /> : <Copy className="h-4 w-4" />}
                {copiedRef ? 'Link copiado!' : 'Copiar link de indicação'}
              </button>
            </div>

            <div className="rounded-2xl border border-[#0B1530]/20 bg-[#0B1530]/[0.04] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F1016]">
                  Critérios para ambos ganharem +{state.economyConfig.ccPerReferralCompleted} CC
                </h2>
                <span className="font-mono text-xs font-bold text-[#0B1530]">
                  +{state.economyConfig.ccPerReferralCompleted} CC Indicador · +
                  {state.economyConfig.ccPerReferralInvitedBonus ?? 30} CC Indicado
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                  <p className="font-bold text-[#0F1016]">1. Aprovação na Triagem</p>
                  <p className="mt-1 text-[#4A4B57]">
                    O indicado precisa enviar dados válidos e ser aprovado pela equipe Mansory.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                  <p className="font-bold text-[#0F1016]">2. Missões de Ativação</p>
                  <p className="mt-1 text-[#4A4B57]">
                    Conta ativa no TikTok Shop dentro das diretrizes, sem infrações impeditivas.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                  <p className="font-bold text-[#0F1016]">
                    3. Mínimo de {state.economyConfig.referralMinValidVideos || 30} Vídeos Aprovados
                  </p>
                  <p className="mt-1 text-[#4A4B57]">
                    O indicado deve ter pelo menos{' '}
                    <strong className="font-mono">
                      {state.economyConfig.referralMinValidVideos || 30} vídeos aprovados
                    </strong>{' '}
                    pela revisão do Admin para liberar os créditos.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <KpiCard label="Total indicados" value={state.referrals.length} />
              <KpiCard
                label="Elegíveis e liberados"
                value={state.referrals.filter((r) => r.released).length}
                tone="emerald"
              />
              <KpiCard
                label="CC ganhos"
                value={`${state.referrals.filter((r) => r.released).reduce((s, r) => s + r.rewardCC, 0)} CC`}
              />
              <KpiCard
                label="Em triagem / missões"
                value={state.referrals.filter((r) => !r.released).length}
                tone="amber"
              />
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
              <h3 className="text-sm font-bold text-gray-900">Acompanhamento dos Indicados</h3>
              <div className="space-y-3">
                {state.referrals.map((r) => {
                  const targetVids =
                    r.targetVideosCount || state.economyConfig.referralMinValidVideos || 30;
                  const cappedVids = Math.min(r.validVideosCount, targetVids);
                  const pct = Math.min(100, Math.round((cappedVids / Math.max(1, targetVids)) * 100));
                  const missions = r.missions || [];
                  const completedMissionsCount = missions.filter((m) => m.completed).length;

                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-gray-900">
                            {r.referredName}{' '}
                            <span className="font-normal text-gray-500">· {r.referredHandle}</span>
                          </p>
                          <p className="mt-0.5 text-xs text-gray-600">
                            Triagem:{' '}
                            <strong
                              className={
                                r.triagePassed
                                  ? 'text-emerald-700'
                                  : r.verificationStatus === 'Recusado'
                                  ? 'text-red-600'
                                  : 'text-amber-700'
                              }
                            >
                              {r.verificationStatus}
                            </strong>{' '}
                            · Missões:{' '}
                            <span className="font-mono font-semibold">
                              {completedMissionsCount}/{missions.length || 3}
                            </span>
                          </p>
                        </div>

                        <div className="text-left sm:text-right text-xs">
                          <p className="font-mono font-bold text-emerald-700">
                            +{r.rewardCC} CC você · +{r.invitedRewardCC ?? 30} CC indicado
                          </p>
                          <p className="mt-0.5 font-semibold text-gray-700">
                            {r.released
                              ? 'Elegível · Créditos liberados'
                              : !r.triagePassed
                              ? 'Aguardando aprovação na triagem'
                              : `Faltam ${Math.max(0, targetVids - r.validVideosCount)} vídeos válidos`}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-600">Vídeos válidos (mínimo {targetVids})</span>
                          <span className="font-mono font-bold text-gray-900">
                            {cappedVids}/{targetVids} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded bg-gray-200">
                          <div
                            className={`h-full transition-all ${
                              r.released ? 'bg-emerald-600' : 'bg-gray-900'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB — COMUNIDADE E REGRAS */}
        {tab === 'community' && (
          <div className="space-y-6">
            <PageHeader
              title="Comunidade e Regras"
              description="Gerencie sua participação nos canais oficiais de WhatsApp e consulte as diretrizes de revisão manual e proteção do Score."
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[
                {
                  id: 'avisos',
                  title: 'Avisos Gerais e Pódio Diário',
                  desc: 'Fechamentos diários, atualizações das Moedas de Criador e novos desafios.',
                },
                {
                  id: 'briefings',
                  title: 'Diretrizes e Produtos em Alta',
                  desc: 'Alertas imediatos de produtos próximos da meta 15% e novos ângulos de roteiro.',
                },
                {
                  id: 'lives',
                  title: 'Clube ao Vivo e Impulso ao Vivo',
                  desc: 'Convites de transmissões patrocinadas e mentorias de conversão ao vivo.',
                },
              ].map((grp) => {
                const joined = state.whatsappGroupsJoined.includes(grp.id);
                return (
                  <div
                    key={grp.id}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-[#0F1016]">{grp.title}</h3>
                      <p className="mt-1 text-xs text-[#4A4B57]">{grp.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleWhatsappGroup(grp.id)}
                      className={`mt-4 min-h-[42px] w-full rounded-full px-4 py-2 text-xs font-semibold transition ${
                        joined
                          ? 'border border-[#0B1530]/30 bg-[#0B1530]/10 text-[#0B1530]'
                          : 'bg-[#0F1016] text-white hover:bg-[#132652]'
                      }`}
                    >
                      {joined ? 'Participando (Clique para sair)' : 'Entrar no grupo'}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#0F1016]">
                  Regulamento de Revisão Manual e Antifraude
                </h3>
                <button
                  type="button"
                  onClick={() => setLegalOpen(true)}
                  className="text-xs font-semibold text-[#0B1530] hover:underline"
                >
                  Ler termos completos (LGPD)
                </button>
              </div>
              <ul className="space-y-2 text-xs text-gray-600 leading-relaxed">
                <li>
                  • <strong>Revisão manual obrigatória:</strong> Todos os vídeos enviados entram na fila de análise do Admin Mansory. Moedas (CC) e pontos no ranking são creditados somente após aprovação.
                </li>
                <li>
                  • <strong>Proteção contra links duplicados:</strong> Cada link do TikTok é normalizado e bloqueado globalmente contra reenvio repetido.
                </li>
                <li>
                  • <strong>Sistema de 3 Infrações:</strong> Penalizações de cumprimento podem ser contestadas na aba Score com análise em até 5 dias úteis.
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* TAB — PERFIL */}
        {tab === 'profile' && (
          <div className="space-y-6 max-w-3xl">
            <PageHeader
              title="Meu Perfil e Dados Cadastrais"
              description="Mantenha seus contatos atualizados para recebimento de amostras, notificações de campanhas e validação de premiações."
            />

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div className="flex items-center gap-3">
                  <CreatorScoreEmblem levelId={activeCreatorLevel.id} size="md" />
                  <div>
                    <p className="text-base font-bold text-[#0F1016]">{activeCreator.name}</p>
                    <p className="text-xs text-[#6E7080]">
                      {activeCreator.tiktokHandle} · {activeCreator.tier} ·{' '}
                      {activeCreator.verificationStatus}
                    </p>
                  </div>
                </div>
                <div className="text-right text-xs">
                  <p className="text-[#6E7080]">Infrações ativas</p>
                  <p className="font-mono text-base font-bold text-[#0F1016]">
                    {activeCreator.strikes} / 3
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A4B57]">E-mail</label>
                  <input
                    type="email"
                    inputMode="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A4B57]">WhatsApp</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FAFAFA] px-3.5 py-2 text-sm text-[#0F1016] focus:border-[#0B1530] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A4B57]">
                    CPF (Protegido em coleção privada)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={activeCreator.cpf || 'Pendente — conclua cadastro'}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F1F5FA] px-3.5 py-2 font-mono text-sm text-[#6E7080]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A4B57]">Estado (UF)</label>
                  <input
                    type="text"
                    disabled
                    value={activeCreator.uf}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F1F5FA] px-3.5 py-2 text-sm text-[#6E7080]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    updateActiveCreatorProfile({
                      email: editEmail,
                      whatsapp: editWhatsapp,
                    });
                    setProfileSavedMsg(true);
                    setTimeout(() => setProfileSavedMsg(false), 2500);
                  }}
                  className="min-h-[44px] rounded-full bg-[#0F1016] px-5 py-2 text-sm font-semibold text-white hover:bg-[#132652] transition-colors"
                >
                  Salvar Alterações
                </button>
                {profileSavedMsg && (
                  <span className="text-xs font-semibold text-emerald-700">
                    Dados atualizados!
                  </span>
                )}
                {activeCreator.onboardingPending && (
                  <button
                    type="button"
                    onClick={() => setCompleteOnboardingOpen(true)}
                    className="min-h-[44px] rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                  >
                    Concluir restante do cadastro
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </MansoryAppShell>

      {/* Video Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedVideo)}
        onClose={() => setSelectedVideo(null)}
        title={selectedVideo ? selectedVideo.productName : 'Detalhes do Vídeo'}
        subtitle={
          selectedVideo ? `Enviado em ${formatDateTimeBR(selectedVideo.createdAt)}` : undefined
        }
      >
        {selectedVideo && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div>
                <p className="text-xs text-gray-500">Situação da Revisão</p>
                <div className="mt-1">
                  <StatusText
                    tone={videoStatusMeta(selectedVideo.status).tone}
                    label={videoStatusMeta(selectedVideo.status).label}
                  />
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500">Nota de Qualidade</p>
                <p className="font-mono text-xl font-bold text-gray-900">
                  {selectedVideo.status === 'revisao_humana'
                    ? 'Em análise'
                    : `${selectedVideo.qualityScore}/100`}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#4A4B57]">Link original salvo</p>
              <a
                href={safeHttpHref(selectedVideo.tiktokUrl)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#0B1530] hover:underline break-all"
              >
                {selectedVideo.tiktokUrl}
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-gray-200 p-3.5">
                <p className="text-gray-500">Moedas liberadas</p>
                <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
                  {selectedVideo.creditsAwarded > 0 ? `+${selectedVideo.creditsAwarded} CC` : '0 CC'}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 p-3.5">
                <p className="text-gray-500">Pontos no Ranking</p>
                <p className="mt-1 font-mono text-lg font-bold text-gray-900">
                  {selectedVideo.dailyPointsAwarded > 0
                    ? `+${selectedVideo.dailyPointsAwarded} pts`
                    : '0 pts'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-1.5 text-xs">
              <p className="font-semibold text-gray-900">Retorno da Revisão</p>
              <p className="text-gray-700 leading-relaxed">{selectedVideo.feedback}</p>
            </div>
          </div>
        )}
      </DetailDrawer>

      <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />
      <CompleteCreatorOnboardingModal
        open={completeOnboardingOpen}
        creator={activeCreator}
        onClose={() => setCompleteOnboardingOpen(false)}
      />
    </>
  );
}
