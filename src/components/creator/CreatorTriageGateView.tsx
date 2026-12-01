import {
  ArrowLeft,
  Clock,
  ExternalLink,
  LogOut,
  MessageCircle,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { CommunityConfig, CreatorRecord } from '../../state/types.ts';
import { safeHttpHref } from '../../lib/format.ts';
import { AppUtilityControls } from '../pwa/PWAAndNotificationsControls.tsx';

interface CommunityGroupsGridProps {
  communityConfig: CommunityConfig;
  compact?: boolean;
  emptyHint?: string;
}

export function CommunityGroupsGrid({
  communityConfig,
  compact = false,
  emptyHint = 'Os links dos grupos oficiais estão sendo atualizados pela equipe Mansory. Enquanto isso, utilize o canal de suporte abaixo se precisar falar conosco.',
}: CommunityGroupsGridProps) {
  const activeGroups = communityConfig.groups.filter((g) => g.active);

  if (activeGroups.length === 0) {
    return (
      <div className="rounded-2xl border border-[#EEDCFA] bg-[#F8F2FC]/50 p-5 text-xs leading-relaxed text-[#4A4B57]">
        {emptyHint}
      </div>
    );
  }

  return (
    <div
      className={`grid grid-cols-1 gap-3 ${
        compact ? 'sm:grid-cols-2' : 'md:grid-cols-3'
      }`}
    >
      {activeGroups.map((grp) => {
        const href = safeHttpHref(grp.url);
        return (
          <div
            key={grp.id}
            className="flex flex-col justify-between rounded-2xl border border-[#EEDCFA] bg-white p-5"
          >
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-[#111111]">{grp.title}</h3>
              {grp.description && (
                <p className="text-xs leading-relaxed text-[#4A4B57]">{grp.description}</p>
              )}
            </div>

            <div className="mt-4">
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Entrar no grupo</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <div className="inline-flex min-h-[42px] w-full items-center justify-center rounded-full border border-[#EEDCFA] bg-[#F8F2FC]/50 px-4 py-2 text-xs font-medium text-[#6E7080]">
                  Link em atualização pela equipe
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface CreatorTriageGateViewProps {
  creator: CreatorRecord;
  communityConfig: CommunityConfig;
  onReturnToSite?: () => void;
  onLogout?: () => void;
}

export function CreatorTriageGateView({
  creator,
  communityConfig,
  onReturnToSite,
  onLogout,
}: CreatorTriageGateViewProps) {
  const isRejected = creator.verificationStatus === 'Recusado';
  const supportHref = safeHttpHref(communityConfig.supportWhatsappUrl);
  const supportLabel = communityConfig.supportLabel || 'Falar com o Suporte no WhatsApp';
  const firstName = (creator.name || 'Criador').trim().split(/\s+/)[0];
  const whatsappDisplay = creator.whatsapp?.trim() || 'número informado no cadastro';

  return (
    <div className="min-h-screen bg-[#F8F2FC]/35 text-[#111111]">
      {/* Discreet account header — no operational tabs unlocked */}
      <header className="border-b border-[#EEDCFA] bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-[#111111]">
              Mansory · Portal do Criador
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onReturnToSite && (
              <button
                type="button"
                onClick={onReturnToSite}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#EEDCFA] bg-white px-3.5 text-xs font-semibold text-[#4A4B57] hover:bg-[#F8F2FC] hover:text-[#111111] transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Site institucional</span>
              </button>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#EEDCFA] bg-white px-3.5 text-xs font-semibold text-[#70219A] hover:bg-[#F8F2FC] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Sair</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 space-y-8">
        {isRejected ? (
          /* REJECTED CREATOR SCREEN */
          <section className="mx-auto max-w-2xl rounded-3xl border border-[#EEDCFA] bg-white p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F8F2FC] text-[#70219A] border border-[#C45BFA]">
                <ShieldAlert className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#70219A]">
                  Triagem encerrada · Cadastro não aprovado
                </p>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#111111] [text-wrap:balance]">
                  Olá, {firstName}. Seu cadastro não foi aprovado nesta análise.
                </h1>
                <p className="text-sm leading-relaxed text-[#4A4B57]">
                  O acesso às lojas, campanhas e envios de vídeo da Mansory permanece bloqueado
                  para a conta <strong className="text-[#111111]">{creator.tiktokHandle}</strong>.
                </p>
              </div>
            </div>

            {creator.rejectionReason && (
              <div className="rounded-2xl border border-[#C45BFA] bg-[#F8F2FC] p-4 space-y-1">
                <p className="text-xs font-semibold text-[#70219A]">Motivo registrado pela equipe</p>
                <p className="text-sm leading-relaxed text-[#111111]">{creator.rejectionReason}</p>
              </div>
            )}

            <div className="border-t border-[#EEDCFA] pt-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#111111]">
                  Acredita que houve algum equívoco ou quer reavaliar seu perfil?
                </p>
                <p className="text-xs text-[#6E7080]">
                  Fale diretamente com o atendimento da Mansory pelo WhatsApp.
                </p>
              </div>

              {supportHref ? (
                <a
                  href={supportHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{supportLabel}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                onReturnToSite && (
                  <button
                    type="button"
                    onClick={onReturnToSite}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Falar pela página de Contato</span>
                  </button>
                )
              )}
            </div>
          </section>
        ) : (
          /* AWAITING ADMIN APPROVAL — DASHBOARD START PAGE */
          <>
            <section className="rounded-3xl border border-[#EEDCFA] bg-white p-6 sm:p-8 space-y-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F8F2FC] text-[#A82BEF] border border-[#EEDCFA]">
                    <Clock className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#70219A]">
                      Aguardando aprovação do Admin · Acesso ao painel bloqueado até a liberação
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] [text-wrap:balance]">
                      Olá, {firstName}. Seu cadastro está em análise.
                    </h1>
                    <p className="text-sm leading-relaxed text-[#4A4B57] max-w-2xl">
                      Recebemos o seu cadastro completo e a equipe Mansory está revisando seu perfil.
                      Assim que o Admin aprovar sua conta, todas as áreas do painel serão liberadas
                      automaticamente.
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#EEDCFA] pt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#111111]">
                    Notificação de aprovação via WhatsApp
                  </p>
                  <p className="text-sm text-[#4A4B57] leading-relaxed">
                    Você será avisado diretamente pelo número{' '}
                    <strong className="font-mono font-semibold text-[#111111] tabular-nums">
                      {whatsappDisplay}
                    </strong>{' '}
                    assim que a análise do seu cadastro for concluída.
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#111111]">Resumo da conta em triagem</p>
                  <p className="text-xs text-[#4A4B57] leading-relaxed">
                    <span className="font-semibold text-[#111111]">{creator.tiktokHandle}</span>
                    {' · '}
                    <span>{creator.email || 'Conta Google conectada'}</span>
                    {' · '}
                    <span>Situação: Em análise pela equipe</span>
                  </p>
                </div>
              </div>

              <div className="border-t border-[#EEDCFA] pt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[#111111]">
                    Receba o aviso direto no celular e salve a Mansory como aplicativo
                  </p>
                  <p className="text-xs text-[#6E7080]">
                    Ative as notificações para ser avisado assim que seu cadastro for aprovado.
                  </p>
                </div>
                <AppUtilityControls variant="triage-card" />
              </div>
            </section>

            {/* COMMUNITY GROUPS WHILE WAITING */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#70219A]">
                    <Users className="h-4 w-4 shrink-0 text-[#A82BEF]" aria-hidden="true" />
                    <span>Comunidade Mansory</span>
                  </div>
                  <h2 className="font-display text-xl font-bold tracking-tight text-[#111111]">
                    Entre nos grupos da comunidade enquanto aguarda
                  </h2>
                  <p className="text-sm text-[#4A4B57]">
                    Participe dos nossos grupos oficiais para receber avisos, acompanhar novidades e
                    entrar em contato com a equipe durante a análise do seu perfil.
                  </p>
                </div>
              </div>

              <CommunityGroupsGrid communityConfig={communityConfig} />
            </section>

            {/* DIRECT WHATSAPP SUPPORT / CONTACT BAR */}
            {supportHref && (
              <section className="rounded-2xl border border-[#EEDCFA] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-[#111111]">
                    Precisa tirar alguma dúvida sobre a aprovação?
                  </h3>
                  <p className="text-xs text-[#4A4B57]">
                    Nosso atendimento está disponível pelo WhatsApp oficial da Mansory para ajudar você.
                  </p>
                </div>
                <a
                  href={supportHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#A82BEF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{supportLabel}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
