import { useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Download,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall.ts';
import { NotificationCategory, useAppNotifications } from '../../hooks/useAppNotifications.tsx';

const CATEGORY_ITEMS: Array<{
  id: NotificationCategory;
  title: string;
  description: string;
}> = [
  {
    id: 'registrationApproval',
    title: 'Aprovação de cadastro',
    description: 'Receba um aviso assim que a equipe concluir a análise da sua conta.',
  },
  {
    id: 'videoReviews',
    title: 'Vídeos revisados',
    description: 'Saiba na hora quando seus vídeos enviados forem aprovados ou receberem retorno.',
  },
  {
    id: 'newCampaigns',
    title: 'Novas campanhas',
    description: 'Fique por dentro de novos produtos, comissões e amostras grátis liberadas.',
  },
];

interface AppUtilityControlsProps {
  variant: 'header-desktop' | 'header-mobile' | 'sidebar' | 'sidebar-collapsed' | 'triage-card';
}

export function AppUtilityControls({ variant }: AppUtilityControlsProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const {
    permission,
    prefs,
    isActive,
    requestAndEnable,
    disableNotifications,
    toggleCategory,
    sendTestNotification,
  } = useAppNotifications();

  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  async function handleInstallClick() {
    if (isInstallable) {
      await install();
      return;
    }
    setInstallGuideOpen(true);
  }

  async function handleEnableNotifications() {
    setFeedbackMsg(null);
    const res = await requestAndEnable();
    if (res.ok) {
      setFeedbackMsg('Notificações ativadas com sucesso neste aparelho.');
    } else if (res.status === 'denied') {
      setFeedbackMsg(
        'As notificações estão bloqueadas no navegador. Libere nas configurações do site na barra de endereço.'
      );
    } else if (res.status === 'unsupported') {
      setFeedbackMsg(
        'Este navegador não suporta notificações diretas. No iPhone, adicione o site à Tela de Início primeiro.'
      );
    }
  }

  async function handleTestNotification() {
    const ok = await sendTestNotification();
    setFeedbackMsg(
      ok
        ? 'Notificação de teste enviada!'
        : 'Não foi possível enviar o teste. Verifique se a permissão está liberada.'
    );
  }

  const modals = (
    <>
      {/* NOTIFICATIONS PREFERENCES MODAL */}
      {notifModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setNotifModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0B1530] text-[#38BDF8]">
                  <BellRing className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F1016]">
                    Notificações da Mansory
                  </h3>
                  <p className="text-xs text-[#6E7080]">
                    {isActive
                      ? 'Ativadas neste dispositivo'
                      : permission === 'denied'
                      ? 'Bloqueadas nas configurações do navegador'
                      : 'Desativadas no momento'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotifModalOpen(false)}
                aria-label="Fechar"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6E7080] hover:bg-[#F1F5FA] hover:text-[#0F1016]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedbackMsg && (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F1F5FA] px-3.5 py-2.5 text-xs font-medium text-[#0B1530]">
                {feedbackMsg}
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6E7080]">
                Escolha o que deseja receber
              </p>
              {CATEGORY_ITEMS.map((item) => {
                const checked = prefs[item.id];
                return (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5 hover:border-[#0B1530]/25 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#0F1016]">{item.title}</p>
                      <p className="text-[11px] leading-relaxed text-[#4A4B57]">
                        {item.description}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(item.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD5E1] accent-[#0B1530]"
                    />
                  </label>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 pt-1">
              {!isActive ? (
                <button
                  type="button"
                  onClick={() => void handleEnableNotifications()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#0B1530] to-[#060C1E] px-5 text-xs font-bold text-white shadow-md shadow-[#0B1530]/20 hover:from-[#132652] hover:to-[#0B1530] transition-all"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  Ativar notificações neste aparelho
                </button>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => void handleTestNotification()}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0B1530] px-4 text-xs font-semibold text-white hover:bg-[#132652] transition-colors"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Enviar teste
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      disableNotifications();
                      setFeedbackMsg('Notificações pausadas neste aparelho.');
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#4A4B57] hover:bg-[#F1F5FA] transition-colors"
                  >
                    <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Pausar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* INSTALL APP GUIDE MODAL (iOS SAFARI + FALLBACK ANDROID/DESKTOP) */}
      {installGuideOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setInstallGuideOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0B1530] text-[#38BDF8]">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F1016]">
                    Adicionar Mansory na tela inicial
                  </h3>
                  <p className="text-xs text-[#6E7080]">
                    Acesse como um aplicativo direto na área de apps do celular
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInstallGuideOpen(false)}
                aria-label="Fechar"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6E7080] hover:bg-[#F1F5FA] hover:text-[#0F1016]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-xs leading-relaxed text-[#4A4B57]">
                <li className="flex items-start gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B1530] font-mono text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>
                    No Safari, toque no botão{' '}
                    <strong className="inline-flex items-center gap-1 text-[#0F1016]">
                      Compartilhar <Share className="inline h-3.5 w-3.5" />
                    </strong>{' '}
                    na barra inferior da tela.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B1530] font-mono text-[11px] font-bold text-white">
                    2
                  </span>
                  <span>
                    Role o menu para baixo e toque em{' '}
                    <strong className="text-[#0F1016]">Adicionar à Tela de Início</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B1530] font-mono text-[11px] font-bold text-white">
                    3
                  </span>
                  <span>
                    Confirme em <strong className="text-[#0F1016]">Adicionar</strong> no canto
                    superior direito. O ícone da Mansory aparecerá junto aos seus aplicativos.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-xs leading-relaxed text-[#4A4B57]">
                <li className="flex items-start gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B1530] font-mono text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>
                    No menu do navegador (ícone <strong className="text-[#0F1016]">⋮</strong> no
                    Chrome ou Edge), toque em{' '}
                    <strong className="text-[#0F1016]">Instalar aplicativo</strong> ou{' '}
                    <strong className="text-[#0F1016]">Adicionar à tela inicial</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#FAFAFA] p-3.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B1530] font-mono text-[11px] font-bold text-white">
                    2
                  </span>
                  <span>
                    Confirme em <strong className="text-[#0F1016]">Instalar</strong> para salvar o
                    atalho da Mansory diretamente na área de aplicativos do celular.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setInstallGuideOpen(false)}
              className="min-h-[42px] w-full rounded-full bg-[#0F1016] px-5 text-xs font-semibold text-white hover:bg-[#132652] transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );

  if (variant === 'header-desktop') {
    return (
      <>
        <div className="hidden md:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setNotifModalOpen(true)}
            title={isActive ? 'Notificações ativadas' : 'Ativar notificações'}
            aria-label={isActive ? 'Gerenciar notificações' : 'Ativar notificações'}
            className={`relative inline-flex h-[38px] w-[38px] items-center justify-center rounded-full border transition-colors shrink-0 ${
              isActive
                ? 'border-[#0B1530]/25 bg-[#0B1530]/10 text-[#0B1530]'
                : 'border-[#E2E8F0] bg-white text-[#4A4B57] hover:bg-[#F1F5FA] hover:text-[#0F1016]'
            }`}
          >
            {isActive ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            {isActive && (
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
            )}
          </button>

          {!isInstalled && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F1016] hover:border-[#0B1530]/35 hover:bg-[#F1F5FA] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#0B1530]" aria-hidden="true" />
              <span>Instalar App</span>
            </button>
          )}
        </div>
        {modals}
      </>
    );
  }

  if (variant === 'header-mobile') {
    return (
      <>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setNotifModalOpen(true)}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
              isActive
                ? 'border-[#0B1530]/25 bg-[#0B1530]/10 text-[#0B1530]'
                : 'border-[#E2E8F0] bg-white text-[#0F1016] hover:bg-[#F1F5FA]'
            }`}
          >
            {isActive ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
            <span>{isActive ? 'Alertas ativos' : 'Notificações'}</span>
          </button>
          {!isInstalled && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors"
            >
              <Smartphone className="h-3.5 w-3.5 text-[#0B1530]" aria-hidden="true" />
              <span>Salvar no celular</span>
            </button>
          )}
        </div>
        {modals}
      </>
    );
  }

  if (variant === 'sidebar-collapsed') {
    return (
      <>
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setNotifModalOpen(true)}
            title={isActive ? 'Notificações ativadas' : 'Ativar notificações'}
            aria-label="Notificações"
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
              isActive
                ? 'bg-[#0B1530]/10 text-[#0B1530]'
                : 'text-[#6E7080] hover:bg-[#F1F5FA] hover:text-[#0F1016]'
            }`}
          >
            {isActive ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
          </button>
          {!isInstalled && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              title="Adicionar à tela inicial"
              aria-label="Instalar aplicativo"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#6E7080] hover:bg-[#F1F5FA] hover:text-[#0F1016] transition-colors"
            >
              <Download className="h-4 w-4" />
            </button>
          )}
        </div>
        {modals}
      </>
    );
  }

  if (variant === 'triage-card') {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setNotifModalOpen(true)}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isActive
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-[#E2E8F0] bg-white text-[#0F1016] hover:bg-[#F1F5FA]'
            }`}
          >
            {isActive ? (
              <BellRing className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Bell className="h-3.5 w-3.5 text-[#0B1530]" aria-hidden="true" />
            )}
            <span>{isActive ? 'Notificações ativadas' : 'Ativar notificações da aprovação'}</span>
          </button>
          {!isInstalled && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F1016] hover:bg-[#F1F5FA] transition-colors whitespace-nowrap shrink-0"
            >
              <Smartphone className="h-3.5 w-3.5 text-[#0B1530]" aria-hidden="true" />
              <span>Adicionar na tela inicial</span>
            </button>
          )}
        </div>
        {modals}
      </>
    );
  }

  // Default: 'sidebar' (expanded desktop sidebar + mobile "Mais" sheet)
  return (
    <>
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => setNotifModalOpen(true)}
          className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
            isActive
              ? 'bg-[#0B1530]/10 font-semibold text-[#0B1530]'
              : 'text-[#4A4B57] hover:bg-[#F1F5FA] hover:text-[#0F1016]'
          }`}
        >
          {isActive ? (
            <BellRing className="h-4 w-4 shrink-0 text-[#0B1530]" aria-hidden="true" />
          ) : (
            <Bell className="h-4 w-4 shrink-0 text-[#6E7080]" aria-hidden="true" />
          )}
          <span className="flex-1 truncate">
            {isActive ? 'Notificações ativadas' : 'Ativar notificações'}
          </span>
          {isActive && <span className="h-2 w-2 shrink-0 rounded-full bg-[#16A34A]" />}
        </button>

        {!isInstalled && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[#4A4B57] hover:bg-[#F1F5FA] hover:text-[#0F1016] transition-colors"
          >
            <Smartphone className="h-4 w-4 shrink-0 text-[#6E7080]" aria-hidden="true" />
            <span className="flex-1 truncate">Adicionar à tela inicial</span>
          </button>
        )}
      </div>
      {modals}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-[65] lg:bottom-4 flex items-center gap-2 rounded-full bg-[#0B1530] px-4 py-2 text-xs font-semibold text-white shadow-xl"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
      <span>Sem conexão — exibindo dados salvos no aparelho</span>
    </div>
  );
}
