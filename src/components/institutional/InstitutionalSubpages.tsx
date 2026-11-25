import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';
import { SellerPlanDefinition } from '../../state/types.ts';
import {
  BRAND_SOLUTIONS,
  CREATOR_BENEFITS,
  ECOSYSTEM_PILLARS,
  HOW_IT_WORKS_STEPS,
  InstitutionalLeadRecord,
  InstitutionalMetricItem,
  InstitutionalRoute,
  MANIFESTO_PARAGRAPHS,
  MANSORY_IMAGES,
  PLATFORM_MODULES,
} from './mansoryData.ts';
import { EditorialImage, MansoryGeometricMark } from './MansoryMark.tsx';
import { InstitutionalMetricsBand } from './InstitutionalMetricsBand.tsx';
import { InstitutionalContactForm } from './InstitutionalContactForm.tsx';

interface InstitutionalSubpagesProps {
  route: Exclude<InstitutionalRoute, 'inicio'>;
  metrics: InstitutionalMetricItem[];
  onSaveMetrics: (next: InstitutionalMetricItem[]) => void;
  sellerPlans: SellerPlanDefinition[];
  onNavigate: (route: InstitutionalRoute) => void;
  onRequestRegistration: (type: 'marca' | 'creator') => void;
  onOpenPlatform: (mode?: 'creator' | 'seller' | 'admin') => void;
  onSubmitLead: (lead: InstitutionalLeadRecord) => void;
  contactFormType: 'marca' | 'creator';
  onChangeContactFormType?: (type: 'marca' | 'creator') => void;
  scrollToCreatorsFormNonce?: number;
}

export function InstitutionalSubpages({
  route,
  metrics,
  onSaveMetrics,
  sellerPlans,
  onNavigate,
  onRequestRegistration,
  onOpenPlatform,
  onSubmitLead,
  contactFormType,
}: InstitutionalSubpagesProps) {
  const scrollToCreatorsRegistration = () => {
    onRequestRegistration('creator');
  };

  const goToBrandContact = () => {
    onRequestRegistration('marca');
  };

  if (route === 'fazer-parte') {
    return (
      <div className="bg-[#FFFFFF] text-[#111111]">
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                FAZER PARTE DA MANSORY
              </p>
              <h1 className="mt-4 font-display text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-[#111111] text-balance sm:text-[3.5rem]">
                Escolha como você quer{' '}
                <span className="inline-block rounded-2xl bg-[#F8F2FC] border border-[#EEDCFA] px-3 py-0.5 text-[#70219A]">
                  crescer com a gente.
                </span>
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#4A4B57] sm:text-lg">
                Selecione o seu perfil para começar: entre para a rede de criadores do TikTok Shop
                ou estruture a operação comercial da sua marca no Brasil.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Option 1: Quero ser Criador (Vibrant Purple Gradient Showcase) */}
              <article className="relative flex flex-col justify-between overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#70219A] via-[#A82BEF] to-[#C45BFA] text-white shadow-xl shadow-[#A82BEF]/20">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-16 h-60 w-60 rounded-full bg-white/15 blur-3xl"
                />
                <div className="relative z-10 p-8 sm:p-10">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#EEDCFA]">
                    01 — PARA CRIADORES DE CONTEÚDO
                  </p>
                  <h2 className="mt-4 font-display text-3xl font-bold tracking-[-0.03em] sm:text-[2.25rem]">
                    Quero ser Criador
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-white/85 sm:text-base">
                    Divulgue produtos de lojas parceiras, receba amostras grátis, produza vídeos e
                    lives no TikTok Shop, acumule Moedas de Criador e receba suas bonificações via
                    Pix.
                  </p>

                  <ul className="mt-6 space-y-2.5 border-t border-white/20 pt-5 text-sm text-white/95">
                    <li>+ Cadastro 100% gratuito para criadores</li>
                    <li>+ Campanhas de vídeos curtos e vendas ao vivo</li>
                    <li>+ Cupons, amostras grátis e premiações diárias</li>
                  </ul>

                  <div className="mt-8 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onRequestRegistration('creator')}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-[#70219A] shadow-lg hover:bg-[#F8F2FC] transition-colors whitespace-nowrap shrink-0"
                    >
                      Quero ser Criador
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPlatform('creator')}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/35 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
                    >
                      Entrar no Portal do Criador
                    </button>
                  </div>
                </div>
                <div className="h-56">
                  <EditorialImage
                    src={MANSORY_IMAGES.heroCreatorFilming}
                    alt="Criadora gravando vídeo de produto em luz natural dourada"
                    className="h-full w-full"
                    imgClassName="object-[50%_20%]"
                  />
                </div>
              </article>

              {/* Option 2: Quero crescer com a Mansory (Sleek Black Showcase) */}
              <article className="relative flex flex-col justify-between overflow-hidden rounded-[2rem] bg-[#111111] text-white shadow-xl">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-16 h-60 w-60 rounded-full bg-[#A82BEF]/25 blur-3xl"
                />
                <div className="relative z-10 p-8 sm:p-10">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#C45BFA]">
                    02 — PARA MARCAS E LOJISTAS
                  </p>
                  <h2 className="mt-4 font-display text-3xl font-bold tracking-[-0.03em] sm:text-[2.25rem]">
                    Quero crescer com a Mansory
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-white/75 sm:text-base">
                    Coloque sua loja para vender de forma recorrente no TikTok Shop com gestão
                    comercial, criadores qualificados, vídeos que convertem e vendas ao vivo.
                  </p>

                  <ul className="mt-6 space-y-2.5 border-t border-white/15 pt-5 text-sm text-white/90">
                    <li>+ Estruturação completa de catálogo e operação no TikTok Shop</li>
                    <li>+ Rede selecionada de criadores e gestão de campanhas</li>
                    <li>+ Planos Inicial, Padrão, Profissional e Empresarial</li>
                  </ul>

                  <div className="mt-8 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={goToBrandContact}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#A82BEF] px-6 py-3 text-sm font-bold text-white shadow-lg hover:bg-[#70219A] transition-colors whitespace-nowrap shrink-0"
                    >
                      Quero crescer com a Mansory
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPlatform('seller')}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
                    >
                      Acessar Portal do Lojista
                    </button>
                  </div>
                </div>
                <div className="h-56">
                  <EditorialImage
                    src={MANSORY_IMAGES.heroLiveStudio}
                    alt="Trio de criadoras em estúdio editorial de marca parceira"
                    className="h-full w-full"
                    imgClassName="object-[50%_20%]"
                  />
                </div>
              </article>
            </div>

            {/* Authenticated Platform Access Strip */}
            <div className="mt-10 rounded-[2rem] border border-[#EEDCFA] bg-white p-6 shadow-sm sm:p-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                  ACESSO RÁPIDO À PLATAFORMA
                </p>
                <p className="mt-1 font-display text-lg font-bold text-[#111111]">
                  Já tem conta cadastrada na Mansory?
                </p>
                <p className="text-sm text-[#4A4B57]">
                  Acesse diretamente o seu painel de Criador ou Lojista com sua conta Google.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenPlatform('creator')}
                  className="min-h-[42px] rounded-full border border-[#EEDCFA] bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:border-[#C45BFA] hover:bg-[#F8F2FC] transition-colors whitespace-nowrap"
                >
                  Portal do Criador
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlatform('seller')}
                  className="min-h-[42px] rounded-full border border-[#EEDCFA] bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:border-[#C45BFA] hover:bg-[#F8F2FC] transition-colors whitespace-nowrap"
                >
                  Portal do Lojista
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlatform('admin')}
                  className="min-h-[42px] rounded-full bg-[#A82BEF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#70219A] transition-colors whitespace-nowrap"
                >
                  Painel Administrativo
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (route === 'para-creators') {
    return (
      <div className="bg-[#FFFFFF] text-[#111111]">
        <section className="py-12 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                  PARA CRIADORES
                </p>
                <h1 className="mt-4 font-display text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-[#111111] text-balance sm:text-[3.4rem]">
                  Transforme seus vídeos em{' '}
                  <span className="inline-block rounded-2xl bg-[#F8F2FC] border border-[#EEDCFA] px-3 py-0.5 text-[#70219A]">
                    vendas reais no TikTok Shop.
                  </span>
                </h1>
                <p className="mt-5 text-base leading-relaxed text-[#4A4B57] sm:text-lg">
                  Participe de campanhas com marcas parceiras, receba amostras grátis, acumule
                  Moedas de Criador e aumente seus ganhos com vídeos curtos e lives — com entrada
                  gratuita e suporte da nossa equipe.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={scrollToCreatorsRegistration}
                    className="inline-flex min-h-[50px] items-center gap-2 rounded-full bg-[#A82BEF] px-7 py-3 text-sm font-bold text-white shadow-lg shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-all whitespace-nowrap shrink-0"
                  >
                    Quero me cadastrar como Criador
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPlatform('creator')}
                    className="inline-flex min-h-[50px] items-center gap-2 rounded-full border border-[#EEDCFA] bg-white px-6 py-3 text-sm font-semibold text-[#111111] hover:border-[#C45BFA] hover:bg-[#F8F2FC] transition-all whitespace-nowrap shrink-0"
                  >
                    Já tenho conta
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-2 gap-4 items-start">
                <div className="h-64 sm:h-80 overflow-hidden rounded-[2rem] border border-[#EEDCFA] bg-white shadow-lg shadow-[#A82BEF]/[0.06]">
                  <EditorialImage
                    src={MANSORY_IMAGES.heroCreatorFilming}
                    alt="Criadora produzindo vídeo para campanha"
                    className="h-full w-full"
                    imgClassName="object-[50%_20%]"
                    priority
                  />
                </div>
                <div className="mt-10 h-64 sm:h-80 overflow-hidden rounded-[2rem] border border-[#EEDCFA] bg-white shadow-lg shadow-[#A82BEF]/[0.06]">
                  <EditorialImage
                    src={MANSORY_IMAGES.creatorLeadPortrait}
                    alt="Retrato de criadora parceira Mansory"
                    className="h-full w-full"
                    imgClassName="object-[50%_20%]"
                    priority
                  />
                </div>
              </div>
            </div>

            {/* 10 Benefits */}
            <div className="mt-16 border-t border-[#EEDCFA] pt-14">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                  BENEFÍCIOS DA REDE
                </p>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.04em] text-[#111111]">
                  O que você encontra na Mansory
                </h2>
              </div>

              <div className="mt-8 rounded-[2rem] border border-[#EEDCFA] bg-white p-6 shadow-sm sm:p-9">
                <ul className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
                  {CREATOR_BENEFITS.map((benefit, idx) => (
                    <li
                      key={benefit}
                      className="flex items-start gap-4 border-b border-[#F8F2FC] py-4 text-base text-[#111111] last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0"
                    >
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F8F2FC] border border-[#EEDCFA] font-mono text-xs font-bold text-[#70219A] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="pt-0.5">{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Transparent Mechanics */}
            <div className="mt-16 grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-[2rem] border border-[#EEDCFA] bg-white p-7 shadow-sm">
                <p className="font-mono text-xs font-bold text-[#70219A]">01 · MOEDAS DE CRIADOR</p>
                <h3 className="mt-3 font-display text-xl font-bold text-[#111111]">
                  Ganhe créditos a cada entrega
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#4A4B57]">
                  Cada vídeo aprovado, live concluída e missão cumprida gera Moedas de Criador para
                  trocar por cupons, disputas e resgate de amostras grátis.
                </p>
              </div>
              <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#70219A] via-[#A82BEF] to-[#C45BFA] p-7 text-white shadow-lg shadow-[#A82BEF]/25">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-white/15 blur-2xl"
                />
                <p className="relative z-10 font-mono text-xs font-bold text-[#EEDCFA]">
                  02 · PONTUAÇÃO DO CRIADOR
                </p>
                <h3 className="relative z-10 mt-3 font-display text-xl font-bold">
                  Crescimento por desempenho real
                </h3>
                <p className="relative z-10 mt-2.5 text-sm leading-relaxed text-white/90">
                  Sua Pontuação do Criador reflete qualidade, constância e cumprimento das regras —
                  não pode ser comprada e destrava campanhas com comissões maiores.
                </p>
              </div>
              <div className="relative overflow-hidden rounded-[2rem] bg-[#111111] p-7 text-white shadow-lg">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-12 -right-12 h-36 w-36 rounded-full bg-[#A82BEF]/25 blur-2xl"
                />
                <p className="relative z-10 font-mono text-xs font-bold text-[#C45BFA]">
                  03 · VENDAS AO VIVO
                </p>
                <h3 className="relative z-10 mt-3 font-display text-xl font-bold">
                  Recompensas e Impulso ao Vivo
                </h3>
                <p className="relative z-10 mt-2.5 text-sm leading-relaxed text-white/75">
                  Campanhas dedicadas para transmissões ao vivo com metas claras, acompanhamento
                  próximo e apoio para escalar seus resultados.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* CADASTRO OFICIAL UNIFICADO NA MESMA PÁGINA PARA CRIADORES */}
        <section
          id="cadastro-oficial"
          aria-labelledby="creators-next-step-title"
          className="relative overflow-hidden border-t border-[#EEDCFA] bg-[#F8F2FC]/45 py-16 sm:py-24"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 h-96 w-96 rounded-full bg-[#A82BEF]/[0.06] blur-3xl"
          />
          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                  CADASTRO OFICIAL
                </p>
                <h2
                  id="creators-next-step-title"
                  className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-[#111111] text-balance sm:text-[2.65rem]"
                >
                  Vamos dar o{' '}
                  <span className="inline-block rounded-2xl bg-[#EEDCFA] px-2.5 py-0.5 text-[#70219A]">
                    próximo passo.
                  </span>
                </h2>
                <p className="mt-4 text-base leading-relaxed text-[#4A4B57]">
                  Preencha o formulário ao lado para entrar na triagem de criadores da Mansory ou
                  solicitar o diagnóstico comercial da sua marca no TikTok Shop.
                </p>
                <div className="mt-6 rounded-2xl border border-[#EEDCFA] bg-white p-5 space-y-2 text-sm text-[#4A4B57]">
                  <p className="font-semibold text-[#111111]">
                    Triagem transparente e retorno direto no WhatsApp.
                  </p>
                  <p>
                    Após concluir seu cadastro completo, nossa equipe analisa seu perfil e avisa
                    pelo número informado assim que o acesso for liberado.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-[2rem] border border-[#EEDCFA] bg-white p-7 sm:p-9 shadow-sm space-y-6">
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                      Página exclusiva de cadastro
                    </p>
                    <h3 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#111111]">
                      Comece seu cadastro em poucos minutos
                    </h3>
                    <p className="text-sm leading-relaxed text-[#4A4B57]">
                      Escolha o seu perfil para abrir nossa página dedicada de cadastro guiado em 3
                      passos simples.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => onRequestRegistration('creator')}
                      className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#70219A] via-[#A82BEF] to-[#C45BFA] p-5 text-left text-white shadow-md shadow-[#A82BEF]/20 hover:opacity-95 transition-all"
                    >
                      <div className="space-y-1.5">
                        <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold">
                          Para criadores
                        </span>
                        <p className="font-display text-lg font-bold">Quero ser Criador</p>
                        <p className="text-xs text-white/85 leading-relaxed">
                          Cadastre seu TikTok, informe seu nicho e entre na rede de campanhas.
                        </p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold">
                        Abrir cadastro
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRequestRegistration('marca')}
                      className="group flex flex-col justify-between rounded-2xl border border-[#EEDCFA] bg-[#F8F2FC]/60 p-5 text-left text-[#111111] hover:border-[#A82BEF] hover:bg-[#F8F2FC] transition-all"
                    >
                      <div className="space-y-1.5">
                        <span className="inline-block rounded-full border border-[#EEDCFA] bg-white px-3 py-1 text-[11px] font-semibold text-[#70219A]">
                          Para marcas e lojas
                        </span>
                        <p className="font-display text-lg font-bold">Cadastrar minha Marca</p>
                        <p className="text-xs text-[#4A4B57] leading-relaxed">
                          Conecte sua loja no TikTok Shop com criadores qualificados.
                        </p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#70219A]">
                        Abrir cadastro
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEDCFA] pt-4 text-xs text-[#6E7080]">
                    <span>Já possui cadastro aprovado na Mansory?</span>
                    <button
                      type="button"
                      onClick={() => onOpenPlatform('creator')}
                      className="font-bold text-[#70219A] hover:underline"
                    >
                      Acessar minha conta
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (route === 'para-marcas') {
    return (
      <div className="bg-[#FFFFFF] text-[#111111]">
        <section className="py-12 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                  PARA MARCAS E LOJISTAS
                </p>
                <h1 className="mt-4 font-display text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-[#111111] text-balance sm:text-[3.3rem]">
                  Sua marca precisa de mais do que alcance.{' '}
                  <span className="text-[#A82BEF]">Precisa de pedidos todos os dias.</span>
                </h1>
                <p className="mt-5 text-base leading-relaxed text-[#4A4B57] sm:text-lg">
                  Estruturamos sua loja no TikTok Shop, conectamos seus produtos a criadores
                  aprovados e gerenciamos campanhas de vídeo e lives focadas em conversão real.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={goToBrandContact}
                    className="inline-flex min-h-[50px] items-center gap-2 rounded-full bg-[#A82BEF] px-7 py-3 text-sm font-bold text-white shadow-lg shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-all whitespace-nowrap shrink-0"
                  >
                    Quero crescer com a Mansory
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPlatform('seller')}
                    className="inline-flex min-h-[50px] items-center gap-2 rounded-full border border-[#EEDCFA] bg-white px-6 py-3 text-sm font-semibold text-[#111111] hover:border-[#C45BFA] hover:bg-[#F8F2FC] transition-all whitespace-nowrap shrink-0"
                  >
                    Entrar no Portal do Lojista
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 overflow-hidden rounded-[2rem] border border-[#EEDCFA] bg-white shadow-lg shadow-[#A82BEF]/[0.06] h-72 sm:h-[380px]">
                <EditorialImage
                  src={MANSORY_IMAGES.brandBeautyShowcase}
                  alt="Produtos de marca preparados para campanhas no TikTok Shop"
                  className="h-full w-full"
                  priority
                />
              </div>
            </div>

            {/* 11 Brand Solutions */}
            <div className="mt-16 border-t border-[#EEDCFA] pt-14">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                  ESCOPO OPERACIONAL
                </p>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.04em] text-[#111111]">
                  Soluções completas para estruturar e escalar no TikTok Shop
                </h2>
              </div>

              <div className="mt-8 rounded-[2rem] border border-[#EEDCFA] bg-white p-6 shadow-sm sm:p-9">
                <ul className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
                  {BRAND_SOLUTIONS.map((sol, idx) => (
                    <li
                      key={sol}
                      className="flex items-start gap-4 border-b border-[#F8F2FC] py-4 text-base text-[#111111] last:border-b-0"
                    >
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F8F2FC] border border-[#EEDCFA] font-mono text-xs font-bold text-[#70219A] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="pt-0.5">{sol}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Commercial Plans */}
            <div className="mt-16 border-t border-[#EEDCFA] pt-14">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                    PLANOS COMERCIAIS
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em] text-[#111111]">
                    Planos sob medida para o momento da sua loja
                  </h2>
                </div>
                <p className="text-sm text-[#4A4B57] max-w-md">
                  Seu orçamento de campanhas fica totalmente separado da mensalidade da plataforma,
                  com transparência total em reais (R$).
                </p>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
                {sellerPlans.map((plan) => {
                  const isFeatured = plan.id === 'pro';
                  return (
                    <article
                      key={plan.id}
                      className={`relative overflow-hidden flex flex-col justify-between rounded-[2rem] p-6 ${
                        isFeatured
                          ? 'bg-gradient-to-br from-[#70219A] via-[#A82BEF] to-[#C45BFA] text-white shadow-xl shadow-[#A82BEF]/25'
                          : 'border border-[#EEDCFA] bg-white text-[#111111] shadow-sm'
                      }`}
                    >
                      <div>
                        <p
                          className={`text-xs font-bold uppercase tracking-[0.12em] ${
                            isFeatured ? 'text-[#EEDCFA]' : 'text-[#70219A]'
                          }`}
                        >
                          {plan.rankingExposure}
                        </p>
                        <h3 className="mt-2 font-display text-xl font-bold">{plan.name}</h3>
                        <p
                          className={`mt-2 text-xs leading-relaxed ${
                            isFeatured ? 'text-white/85' : 'text-[#4A4B57]'
                          }`}
                        >
                          {plan.tagline}
                        </p>

                        <p className="mt-5 font-mono text-2xl font-bold tabular-nums">
                          {plan.monthlyPriceBrl === null
                            ? 'Sob consulta'
                            : plan.monthlyPriceBrl === 0
                            ? 'Gratuito'
                            : `R$ ${plan.monthlyPriceBrl}/mês`}
                        </p>

                        <ul className="mt-5 space-y-2 border-t border-current/15 pt-4 text-xs">
                          {plan.highlights.map((h) => (
                            <li key={h} className="flex items-start gap-2">
                              <Check
                                className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${
                                  isFeatured ? 'text-[#EEDCFA]' : 'text-[#A82BEF]'
                                }`}
                                aria-hidden="true"
                              />
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={goToBrandContact}
                        className={`mt-6 min-h-[44px] w-full rounded-full px-4 py-2.5 text-xs font-bold transition-all whitespace-nowrap ${
                          isFeatured
                            ? 'bg-white text-[#70219A] hover:bg-[#F8F2FC]'
                            : 'bg-[#A82BEF] text-white hover:bg-[#70219A]'
                        }`}
                      >
                        Solicitar proposta
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (route === 'ecossistema') {
    return (
      <div className="bg-[#FFFFFF] text-[#111111]">
        <section className="py-12 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                NOSSO ECOSSISTEMA
              </p>
              <h1 className="mt-4 font-display text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-[#111111] text-balance sm:text-[3.5rem]">
                Mais do que uma agência.{' '}
                <span className="inline-block rounded-2xl bg-[#F8F2FC] border border-[#EEDCFA] px-3 py-0.5 text-[#70219A]">
                  Uma estrutura completa de vendas.
                </span>
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#4A4B57] sm:text-lg">
                Reunimos os quatro pilares para vender com consistência no TikTok Shop: rede
                ativa de criadores, marcas selecionadas, conteúdo que converte e gestão tecnológica.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
              {ECOSYSTEM_PILLARS.map((pillar) => (
                <article
                  key={pillar.index}
                  className={`rounded-[2rem] p-8 ${
                    pillar.tone === 'ink'
                      ? 'bg-[#111111] text-white shadow-lg'
                      : pillar.tone === 'teal-soft'
                      ? 'bg-gradient-to-br from-[#70219A] via-[#A82BEF] to-[#C45BFA] text-white shadow-lg shadow-[#A82BEF]/25'
                      : 'border border-[#EEDCFA] bg-white text-[#111111] shadow-sm'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-bold tracking-[0.08em] tabular-nums ${
                      pillar.tone === 'ink'
                        ? 'text-[#C45BFA]'
                        : pillar.tone === 'teal-soft'
                        ? 'text-[#EEDCFA]'
                        : 'text-[#70219A]'
                    }`}
                  >
                    {pillar.index} — {pillar.tag}
                  </span>
                  <h2 className="mt-3 font-display text-2xl font-bold tracking-[-0.03em]">
                    {pillar.title}
                  </h2>
                  <p
                    className={`mt-3 text-sm leading-relaxed sm:text-base ${
                      pillar.tone === 'ink' || pillar.tone === 'teal-soft'
                        ? 'text-white/85'
                        : 'text-[#4A4B57]'
                    }`}
                  >
                    {pillar.description}
                  </p>
                </article>
              ))}
            </div>

            {/* Workflow */}
            <div className="mt-16 border-t border-[#EEDCFA] pt-14">
              <h2 className="font-display text-3xl font-bold tracking-[-0.04em] text-[#111111]">
                Da conexão ao resultado.
              </h2>
              <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {HOW_IT_WORKS_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-3xl border border-[#EEDCFA] bg-white p-6 space-y-3 shadow-sm"
                  >
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F8F2FC] border border-[#EEDCFA] font-mono text-xs font-bold text-[#70219A] tabular-nums">
                      {item.step}
                    </span>
                    <h3 className="font-display text-xl font-bold text-[#111111]">{item.title}</h3>
                    <p className="text-sm text-[#4A4B57] leading-relaxed">{item.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Platform Modules */}
            <div className="mt-16 rounded-[2rem] border border-[#EEDCFA] bg-gradient-to-br from-[#F8F2FC] via-white to-white p-8 shadow-sm sm:p-10">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-xl">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                    AMBIENTE DIGITAL MANSORY
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-bold text-[#111111] sm:text-3xl">
                    Tecnologia para conectar oportunidades.
                  </h2>
                  <p className="mt-2 text-sm text-[#4A4B57]">
                    Explore os portais internos de Criador, Lojista e Central Administrativa em
                    ambiente separado do site institucional.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPlatform('creator')}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#A82BEF] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#A82BEF]/25 hover:bg-[#70219A] transition-all whitespace-nowrap shrink-0"
                >
                  Conheça a plataforma
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <ul className="mt-8 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-5 border-t border-[#EEDCFA] pt-6 text-sm">
                {PLATFORM_MODULES.map((m) => (
                  <li key={m} className="py-1.5 text-[#111111]">
                    <span className="font-mono font-bold text-[#A82BEF] mr-2">+</span>
                    {m}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (route === 'sobre') {
    return (
      <div className="bg-[#FFFFFF] text-[#111111]">
        <section className="py-12 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                  SOBRE A MANSORY CO
                </p>
                <h1 className="mt-4 font-display text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-[#111111] text-balance sm:text-[3.5rem]">
                  Acreditamos no poder de{' '}
                  <span className="inline-block rounded-2xl bg-[#F8F2FC] border border-[#EEDCFA] px-3 py-0.5 text-[#70219A]">
                    quem cria.
                  </span>
                </h1>
                <p className="mt-5 text-lg font-semibold text-[#111111]">
                  Conectamos marcas e criadores para transformar conteúdo em vendas.
                </p>
                <div className="mt-6 space-y-4 text-base leading-relaxed text-[#4A4B57]">
                  {MANIFESTO_PARAGRAPHS.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
                <p className="mt-6 inline-flex items-center gap-2.5 text-sm font-semibold text-[#111111]">
                  <MansoryGeometricMark
                    className="h-5 w-5"
                    strokeColor="#111111"
                    accentColor="#A82BEF"
                  />
                  Você cria. Sua marca cresce. A operação acompanha.
                </p>
              </div>

              <div className="lg:col-span-5 overflow-hidden rounded-[2rem] border border-[#EEDCFA] bg-white shadow-lg shadow-[#A82BEF]/[0.06] h-80 sm:h-[420px]">
                <EditorialImage
                  src={MANSORY_IMAGES.editorialCollab}
                  alt="Criadora em estúdio minimalista apresentando linha de cuidados da pele"
                  className="h-full w-full"
                  imgClassName="object-[50%_20%]"
                  priority
                />
              </div>
            </div>

            <div className="mt-14">
              <InstitutionalMetricsBand metrics={metrics} onSaveMetrics={onSaveMetrics} />
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (route === 'contato') {
    return (
      <div className="bg-[#FFFFFF] text-[#111111]">
        <section className="py-12 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
                  ATENDIMENTO MANSORY
                </p>
                <h1 className="mt-4 font-display text-4xl font-bold leading-[1.06] tracking-[-0.04em] text-[#111111] text-balance sm:text-[3.1rem]">
                  Fale direto com a{' '}
                  <span className="inline-block rounded-2xl bg-[#F8F2FC] border border-[#EEDCFA] px-3 py-0.5 text-[#70219A]">
                    nossa equipe.
                  </span>
                </h1>
                <p className="mt-5 text-base leading-relaxed text-[#4A4B57]">
                  Preencha o formulário para estruturar a operação da sua loja no TikTok Shop ou
                  enviar seu cadastro completo para entrar na rede de criadores.
                </p>

                <div className="mt-8 space-y-4 rounded-3xl border border-[#EEDCFA] bg-white p-6 text-sm shadow-sm">
                  <div>
                    <p className="font-semibold text-[#111111]">Para Marcas e Lojistas</p>
                    <p className="mt-1 text-[#4A4B57]">
                      Diagnóstico de catálogo, conexão com criadores aprovados, vídeos que vendem e
                      estratégia de lives.
                    </p>
                  </div>
                  <div className="border-t border-[#EEDCFA] pt-4">
                    <p className="font-semibold text-[#111111]">Para Criadores</p>
                    <p className="mt-1 text-[#4A4B57]">
                      Cadastro gratuito com triagem dedicada, amostras grátis, Moedas de Criador e
                      recompensas via Pix.
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <InstitutionalContactForm
                  initialType={contactFormType}
                  onSubmitLead={onSubmitLead}
                  onOpenRegistration={onRequestRegistration}
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Privacidade & Termos de Uso
  return (
    <div className="bg-[#FFFFFF] text-[#111111]">
      <section className="py-12 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-[2rem] border border-[#EEDCFA] bg-white p-7 shadow-sm sm:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#70219A]">
              GOVERNANÇA E CONFORMIDADE
            </p>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-[-0.04em] text-[#111111] sm:text-[2.75rem]">
              {route === 'privacidade'
                ? 'Política de Privacidade (LGPD)'
                : 'Termos de Uso MANSORY CO'}
            </h1>
            <div className="mt-8 space-y-6 border-t border-[#EEDCFA] pt-8 text-sm leading-relaxed text-[#4A4B57] sm:text-base">
              {route === 'privacidade' ? (
                <>
                  <p>
                    A MANSORY CO coleta exclusivamente os dados necessários para contato comercial,
                    verificação cadastral de criadores (prevenção antifraude e validação de
                    identidade) e logística de envio de amostras, mediante consentimento do
                    titular.
                  </p>
                  <p>
                    Nenhum dado pessoal é comercializado com terceiros. Registros de campanhas,
                    créditos internos e indicações operam com trilha auditável e acesso restrito
                    por perfil dentro dos ambientes autenticados.
                  </p>
                  <p>
                    Titulares podem solicitar revisão, atualização ou exclusão de seus registros de
                    contato diretamente pelo canal de atendimento da página Contato.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    A plataforma MANSORY CO conecta marcas e criadores para produção de conteúdo e
                    operações comerciais no TikTok Shop. Criadores participam gratuitamente; marcas
                    operam sob planos comerciais e orçamentos de campanha segregados.
                  </p>
                  <p>
                    Conteúdos comerciais — inclusive vídeos produzidos com inteligência artificial —
                    devem respeitar as diretrizes publicitárias aplicáveis e apresentar com
                    fidelidade os produtos anunciados.
                  </p>
                  <p>
                    Indicadores de desempenho, Moedas de Criador, recompensas por indicação e
                    métricas de campanha seguem regras transparentes de validação e prevenção contra
                    fraude.
                  </p>
                </>
              )}
            </div>
            <div className="mt-10">
              <button
                type="button"
                onClick={() => onNavigate('para-creators')}
                className="min-h-[44px] rounded-full border border-[#EEDCFA] bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] hover:border-[#C45BFA] hover:bg-[#F8F2FC] transition-colors"
              >
                Voltar para Para Criadores
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
