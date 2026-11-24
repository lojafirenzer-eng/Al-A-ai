import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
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
  onChangeContactFormType,
  scrollToCreatorsFormNonce = 0,
}: InstitutionalSubpagesProps) {
  const prefersReducedMotion = useReducedMotion();
  const creatorsRegistrationRef = useRef<HTMLElement | null>(null);

  const scrollToCreatorsRegistration = () => {
    onChangeContactFormType?.('creator');
    creatorsRegistrationRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  useEffect(() => {
    if (route !== 'para-creators' || !scrollToCreatorsFormNonce) return;
    const timer = window.setTimeout(() => {
      creatorsRegistrationRef.current?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [route, scrollToCreatorsFormNonce, prefersReducedMotion]);

  const goToBrandContact = () => {
    onRequestRegistration('marca');
  };

  if (route === 'fazer-parte') {
    return (
      <div className="bg-[#F6F5F0] text-[#18191C]">
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                FAZER PARTE DA MANSORY CO
              </p>
              <h1 className="mt-4 font-display text-4xl font-bold leading-[1.04] tracking-[-0.045em] text-[#18191C] text-balance sm:text-[3.5rem]">
                Escolha seu caminho no <span className="text-[#0B4F9F]">nosso ecossistema.</span>
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#585A60] sm:text-lg">
                Conectamos marcas e criadores para transformar conteúdo em vendas. Selecione como
                você deseja iniciar sua jornada com a Mansory.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Option 1: Quero ser Criador (Azul Digital) */}
              <article className="flex flex-col justify-between overflow-hidden rounded-2xl bg-[#0B4F9F] text-white">
                <div className="p-8 sm:p-10">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.1em] text-[#F6F5F0]/85">
                    01 — PARA CRIADORES DE CONTEÚDO
                  </p>
                  <h2 className="mt-4 font-display text-3xl font-bold tracking-[-0.03em] sm:text-[2.25rem]">
                    Quero ser Criador
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-[#F6F5F0]/85 sm:text-base">
                    Participe de campanhas com marcas parceiras, receba amostras, produza vídeos e
                    transmissões ao vivo para o TikTok Shop, acumule Moedas de Criador e evolua sua
                    Pontuação do Criador.
                  </p>

                  <ul className="mt-6 space-y-2.5 border-t border-white/20 pt-5 text-sm text-white">
                    <li>+ Entrada gratuita para criadores</li>
                    <li>+ Campanhas de vídeos curtos com IA e vendas ao vivo</li>
                    <li>+ Recompensas em cupons, amostras e premiações diárias</li>
                  </ul>

                  <div className="mt-8 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onRequestRegistration('creator')}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#EC1C79] px-6 py-3 text-sm font-bold text-white hover:bg-[#C81464] transition-colors whitespace-nowrap shrink-0"
                    >
                      Quero ser Criador
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPlatform('creator')}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border-[1.5px] border-[#F6F5F0]/60 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                    >
                      Acessar Portal do Criador
                    </button>
                  </div>
                </div>
                <div className="h-56">
                  <EditorialImage
                    src={MANSORY_IMAGES.heroCreatorFilming}
                    alt="Criador gravando conteúdo de produto no estúdio Mansory"
                    className="h-full w-full"
                  />
                </div>
              </article>

              {/* Option 2: Quero crescer com a Mansory (Preto Grafite) */}
              <article className="flex flex-col justify-between overflow-hidden rounded-2xl bg-[#18191C] text-white">
                <div className="p-8 sm:p-10">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.1em] text-[#F6F5F0]/75">
                    02 — PARA MARCAS E LOJISTAS
                  </p>
                  <h2 className="mt-4 font-display text-3xl font-bold tracking-[-0.03em] sm:text-[2.25rem]">
                    Quero crescer com a Mansory
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-[#F6F5F0]/80 sm:text-base">
                    Estruture sua loja no TikTok Shop com gestão operacional, recrutamento de
                    criadores, campanhas de vídeo autêntico, afiliados, vendas ao vivo e análise de
                    conversão.
                  </p>

                  <ul className="mt-6 space-y-2.5 border-t border-white/15 pt-5 text-sm text-[#F6F5F0]/90">
                    <li>+ Estruturação completa de catálogo e operação TikTok Shop</li>
                    <li>+ Rede ativa de criadores e gestão de campanhas</li>
                    <li>+ Planos Inicial, Padrão, Profissional e Empresarial</li>
                  </ul>

                  <div className="mt-8 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={goToBrandContact}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#EC1C79] px-6 py-3 text-sm font-bold text-white hover:bg-[#C81464] transition-colors whitespace-nowrap shrink-0"
                    >
                      Quero crescer com a Mansory
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPlatform('seller')}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border-[1.5px] border-[#F6F5F0]/45 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                    >
                      Acessar Portal do Lojista
                    </button>
                  </div>
                </div>
                <div className="h-56">
                  <EditorialImage
                    src={MANSORY_IMAGES.heroLiveStudio}
                    alt="Estrutura de vendas ao vivo e operação comercial de marca parceira"
                    className="h-full w-full"
                  />
                </div>
              </article>
            </div>

            {/* Authenticated Platform Access Strip */}
            <div className="mt-10 rounded-xl border border-[#E5E4DF] bg-white p-6 sm:p-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                  AMBIENTES AUTENTICADOS DA PLATAFORMA
                </p>
                <p className="mt-1 font-display text-lg font-bold text-[#18191C]">
                  Já possui operação ou conta ativa na Mansory?
                </p>
                <p className="text-sm text-[#585A60]">
                  Os ambientes de trabalho de Criador, Lojista e Administração operam de forma
                  separada do site institucional.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenPlatform('creator')}
                  className="min-h-[42px] rounded-lg border-[1.5px] border-[#18191C]/25 bg-white px-4 py-2 text-xs font-semibold text-[#18191C] hover:border-[#0B4F9F] hover:text-[#0B4F9F] transition-colors whitespace-nowrap"
                >
                  Portal do Criador
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlatform('seller')}
                  className="min-h-[42px] rounded-lg border-[1.5px] border-[#18191C]/25 bg-white px-4 py-2 text-xs font-semibold text-[#18191C] hover:border-[#0B4F9F] hover:text-[#0B4F9F] transition-colors whitespace-nowrap"
                >
                  Portal do Lojista
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlatform('admin')}
                  className="min-h-[42px] rounded-lg bg-[#18191C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B4F9F] transition-colors whitespace-nowrap"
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
      <div className="bg-[#F6F5F0] text-[#18191C]">
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                  PARA CRIADORES
                </p>
                <h1 className="mt-4 font-display text-4xl font-bold leading-[1.04] tracking-[-0.045em] text-[#18191C] text-balance sm:text-[3.5rem]">
                  Seu conteúdo pode abrir{' '}
                  <span className="text-[#0B4F9F]">novas oportunidades.</span>
                </h1>
                <p className="mt-5 text-base leading-relaxed text-[#585A60] sm:text-lg">
                  Na Mansory, criadores encontram oportunidades para desenvolver suas habilidades,
                  participar de campanhas, conectar-se com marcas e construir uma jornada de
                  crescimento no TikTok Shop.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={scrollToCreatorsRegistration}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#EC1C79] px-6 py-3 text-sm font-bold text-white hover:bg-[#C81464] transition-colors whitespace-nowrap shrink-0"
                  >
                    Quero ser um Criador Mansory
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPlatform('creator')}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border-[1.5px] border-[#18191C] px-5 py-3 text-sm font-semibold text-[#18191C] hover:border-[#0B4F9F] hover:text-[#0B4F9F] transition-colors whitespace-nowrap shrink-0"
                  >
                    Acessar Portal do Criador
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-2 gap-4 items-start">
                <div className="h-64 sm:h-80 overflow-hidden rounded-2xl border border-[#E5E4DF] bg-white">
                  <EditorialImage
                    src={MANSORY_IMAGES.heroCreatorFilming}
                    alt="Criador produzindo vídeo para campanha"
                    className="h-full w-full"
                    priority
                  />
                </div>
                <div className="mt-10 h-64 sm:h-80 overflow-hidden rounded-2xl border border-[#E5E4DF] bg-white">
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
            <div className="mt-16 border-t border-[#E5E4DF] pt-14">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                  BENEFÍCIOS DA REDE
                </p>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.04em] text-[#18191C]">
                  O que você encontra na Mansory
                </h2>
              </div>

              <div className="mt-8 rounded-2xl border border-[#E5E4DF] bg-white p-6 sm:p-8">
                <ul className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
                  {CREATOR_BENEFITS.map((benefit, idx) => (
                    <li
                      key={benefit}
                      className="flex items-start gap-4 border-b border-[#E5E4DF] py-4 text-base text-[#18191C] last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0"
                    >
                      <span className="font-mono text-xs font-bold text-[#0B4F9F] tabular-nums mt-1">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Transparent Mechanics */}
            <div className="mt-16 grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-xl border border-[#E5E4DF] bg-white p-7">
                <p className="font-mono text-xs font-bold text-[#0B4F9F]">01 · MOEDAS DE CRIADOR</p>
                <h3 className="mt-2 font-display text-xl font-bold text-[#18191C]">
                  Economia de créditos
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#585A60]">
                  Vídeos validados, transmissões ao vivo e missões geram Moedas de Criador para uso
                  em cupons, leilão e resgate de amostras.
                </p>
              </div>
              <div className="rounded-xl bg-[#0B4F9F] p-7 text-white">
                <p className="font-mono text-xs font-bold text-[#F6F5F0]/85">
                  02 · PONTUAÇÃO DO CRIADOR
                </p>
                <h3 className="mt-2 font-display text-xl font-bold">Reputação meritocrática</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#F6F5F0]/85">
                  A Pontuação do Criador mede consistência, qualidade e conformidade sem poder ser
                  comprada, liberando benefícios e acesso prioritário.
                </p>
              </div>
              <div className="rounded-xl bg-[#18191C] p-7 text-white">
                <p className="font-mono text-xs font-bold text-[#F6F5F0]/75">
                  03 · AO VIVO E IMPULSIONAMENTO
                </p>
                <h3 className="mt-2 font-display text-xl font-bold">Recompensas ao Vivo</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#F6F5F0]/80">
                  Oportunidades dedicadas de vendas ao vivo com métricas claras e apoio de
                  crescimento para criadores elegíveis.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* CADASTRO OFICIAL UNIFICADO NA MESMA PÁGINA PARA CRIADORES */}
        <section
          id="cadastro-oficial"
          ref={creatorsRegistrationRef}
          aria-labelledby="creators-next-step-title"
          className="border-t border-[#E5E4DF] bg-white py-14 sm:py-20"
        >
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">
                  CONTATO
                </p>
                <h2
                  id="creators-next-step-title"
                  className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-gray-900 text-balance sm:text-[2.55rem]"
                >
                  Vamos estruturar o <span className="text-emerald-700">próximo passo.</span>
                </h2>
                <p className="mt-4 text-base leading-relaxed text-gray-600">
                  Seja para estruturar a operação de TikTok Shop da sua marca ou para iniciar sua
                  jornada como criador na rede Mansory, preencha os dados ao lado.
                </p>
                <div className="mt-6 border-t border-gray-200 pt-5 space-y-2 text-sm text-gray-600">
                  <p className="font-semibold text-gray-900">
                    Conectamos marcas e criadores para transformar conteúdo em vendas.
                  </p>
                  <p>Você cria. Sua marca cresce. A operação acompanha.</p>
                </div>
              </div>

              <div className="lg:col-span-7">
                <InstitutionalContactForm
                  initialType={contactFormType}
                  onSubmitLead={onSubmitLead}
                  onEnterPlatform={(mode) => onOpenPlatform(mode)}
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (route === 'para-marcas') {
    return (
      <div className="bg-[#F6F5F0] text-[#18191C]">
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                  PARA MARCAS E LOJISTAS
                </p>
                <h1 className="mt-4 font-display text-4xl font-bold leading-[1.04] tracking-[-0.045em] text-[#18191C] text-balance sm:text-[3.3rem]">
                  Sua marca precisa de mais do que visualizações.{' '}
                  <span className="text-[#0B4F9F]">Precisa de uma operação que converta.</span>
                </h1>
                <p className="mt-5 text-base leading-relaxed text-[#585A60] sm:text-lg">
                  A Mansory estrutura operações de TikTok Shop, conecta marcas a criadores e
                  desenvolve estratégias de conteúdo e vendas para ampliar a presença comercial dos
                  produtos.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={goToBrandContact}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#EC1C79] px-6 py-3 text-sm font-bold text-white hover:bg-[#C81464] transition-colors whitespace-nowrap shrink-0"
                  >
                    Quero crescer com a Mansory
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPlatform('seller')}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border-[1.5px] border-[#18191C] px-5 py-3 text-sm font-semibold text-[#18191C] hover:border-[#0B4F9F] hover:text-[#0B4F9F] transition-colors whitespace-nowrap shrink-0"
                  >
                    Acessar Portal do Lojista
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 overflow-hidden rounded-2xl border border-[#E5E4DF] bg-white h-72 sm:h-[380px]">
                <EditorialImage
                  src={MANSORY_IMAGES.brandBeautyShowcase}
                  alt="Produtos de marca preparados para campanhas no TikTok Shop"
                  className="h-full w-full"
                  priority
                />
              </div>
            </div>

            {/* 11 Brand Solutions */}
            <div className="mt-16 border-t border-[#E5E4DF] pt-14">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                  ESCOPO OPERACIONAL
                </p>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.04em] text-[#18191C]">
                  Soluções completas para estruturar e escalar no TikTok Shop
                </h2>
              </div>

              <div className="mt-8 rounded-2xl border border-[#E5E4DF] bg-white p-6 sm:p-8">
                <ul className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
                  {BRAND_SOLUTIONS.map((sol, idx) => (
                    <li
                      key={sol}
                      className="flex items-start gap-4 border-b border-[#E5E4DF] py-4 text-base text-[#18191C] last:border-b-0"
                    >
                      <span className="font-mono text-xs font-bold text-[#0B4F9F] tabular-nums mt-1">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{sol}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Commercial Plans */}
            <div className="mt-16 border-t border-[#E5E4DF] pt-14">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                    PLANOS COMERCIAIS
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em] text-[#18191C]">
                    Estrutura modular conforme o estágio da sua loja
                  </h2>
                </div>
                <p className="text-sm text-[#585A60] max-w-md">
                  Orçamento de campanhas mantido de forma segregada das assinaturas e tarifas da
                  agência.
                </p>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
                {sellerPlans.map((plan) => {
                  const isFeatured = plan.id === 'pro';
                  return (
                    <article
                      key={plan.id}
                      className={`flex flex-col justify-between rounded-2xl p-6 ${
                        isFeatured
                          ? 'bg-[#18191C] text-white'
                          : 'border border-[#E5E4DF] bg-white text-[#18191C]'
                      }`}
                    >
                      <div>
                        <p
                          className={`text-xs font-bold uppercase tracking-[0.1em] ${
                            isFeatured ? 'text-[#F6F5F0]/75' : 'text-[#0B4F9F]'
                          }`}
                        >
                          {plan.rankingExposure}
                        </p>
                        <h3 className="mt-2 font-display text-xl font-bold">{plan.name}</h3>
                        <p
                          className={`mt-2 text-xs leading-relaxed ${
                            isFeatured ? 'text-[#F6F5F0]/80' : 'text-[#585A60]'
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
                                  isFeatured ? 'text-[#EC1C79]' : 'text-[#0B4F9F]'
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
                        className={`mt-6 min-h-[42px] w-full rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                          isFeatured
                            ? 'bg-[#EC1C79] text-white hover:bg-[#C81464]'
                            : 'bg-[#18191C] text-white hover:bg-[#0B4F9F]'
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
      <div className="bg-[#F6F5F0] text-[#18191C]">
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                NOSSO ECOSSISTEMA
              </p>
              <h1 className="mt-4 font-display text-4xl font-bold leading-[1.04] tracking-[-0.045em] text-[#18191C] text-balance sm:text-[3.5rem]">
                Mais do que uma agência.{' '}
                <span className="text-[#0B4F9F]">Um ecossistema de crescimento.</span>
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#585A60] sm:text-lg">
                Estruturamos os quatro pilares necessários para operar comércio social com
                previsibilidade: comunidade criadora, demanda comercial de marcas, produção nativa
                de conteúdo e tecnologia operacional.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
              {ECOSYSTEM_PILLARS.map((pillar) => (
                <article
                  key={pillar.index}
                  className={`rounded-2xl p-8 ${
                    pillar.tone === 'ink'
                      ? 'bg-[#18191C] text-white'
                      : pillar.tone === 'teal-soft'
                      ? 'bg-[#0B4F9F] text-white'
                      : 'border border-[#E5E4DF] bg-white text-[#18191C]'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-bold tracking-[0.08em] tabular-nums ${
                      pillar.tone === 'ink' || pillar.tone === 'teal-soft'
                        ? 'text-[#F6F5F0]/80'
                        : 'text-[#0B4F9F]'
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
                        ? 'text-[#F6F5F0]/85'
                        : 'text-[#585A60]'
                    }`}
                  >
                    {pillar.description}
                  </p>
                </article>
              ))}
            </div>

            {/* Workflow */}
            <div className="mt-16 border-t border-[#E5E4DF] pt-14">
              <h2 className="font-display text-3xl font-bold tracking-[-0.04em] text-[#18191C]">
                Da conexão ao resultado.
              </h2>
              <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {HOW_IT_WORKS_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-[#E5E4DF] bg-white p-6 space-y-3"
                  >
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B4F9F] font-mono text-xs font-bold text-white tabular-nums">
                      {item.step}
                    </span>
                    <h3 className="font-display text-xl font-bold text-[#18191C]">{item.title}</h3>
                    <p className="text-sm text-[#585A60] leading-relaxed">{item.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Platform Modules */}
            <div className="mt-16 rounded-2xl border border-[#E5E4DF] bg-white p-8 sm:p-10">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-xl">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                    AMBIENTE DIGITAL MANSORY
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-bold text-[#18191C] sm:text-3xl">
                    Tecnologia para conectar oportunidades.
                  </h2>
                  <p className="mt-2 text-sm text-[#585A60]">
                    Explore os portais internos de Criador, Lojista e Central Administrativa em
                    ambiente separado do site institucional.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPlatform('creator')}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#EC1C79] px-6 py-3 text-sm font-bold text-white hover:bg-[#C81464] transition-colors whitespace-nowrap shrink-0"
                >
                  Conheça a plataforma
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <ul className="mt-8 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-5 border-t border-[#E5E4DF] pt-6 text-sm">
                {PLATFORM_MODULES.map((m) => (
                  <li key={m} className="py-1.5 text-[#18191C]">
                    <span className="font-mono font-bold text-[#0B4F9F] mr-2">+</span>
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
      <div className="bg-[#F6F5F0] text-[#18191C]">
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                  SOBRE A MANSORY CO
                </p>
                <h1 className="mt-4 font-display text-4xl font-bold leading-[1.04] tracking-[-0.045em] text-[#18191C] text-balance sm:text-[3.5rem]">
                  Acreditamos no poder de <span className="text-[#0B4F9F]">quem cria.</span>
                </h1>
                <p className="mt-5 text-lg font-semibold text-[#18191C]">
                  Conectamos marcas e criadores para transformar conteúdo em vendas.
                </p>
                <div className="mt-6 space-y-4 text-base leading-relaxed text-[#585A60]">
                  {MANIFESTO_PARAGRAPHS.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
                <p className="mt-6 inline-flex items-center gap-2.5 text-sm font-semibold text-[#18191C]">
                  <MansoryGeometricMark
                    className="h-5 w-5"
                    strokeColor="#18191C"
                    accentColor="#0B4F9F"
                  />
                  Você cria. Sua marca cresce. A operação acompanha.
                </p>
              </div>

              <div className="lg:col-span-5 overflow-hidden rounded-2xl border border-[#E5E4DF] bg-white h-80 sm:h-[420px]">
                <EditorialImage
                  src={MANSORY_IMAGES.editorialCollab}
                  alt="Equipe e criadores nos bastidores da Mansory"
                  className="h-full w-full"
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
      <div className="bg-[#F6F5F0] text-[#18191C]">
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
                  CONTATO MANSORY CO
                </p>
                <h1 className="mt-4 font-display text-4xl font-bold leading-[1.04] tracking-[-0.045em] text-[#18191C] text-balance sm:text-[3.1rem]">
                  Converse com a <span className="text-[#0B4F9F]">nossa operação.</span>
                </h1>
                <p className="mt-5 text-base leading-relaxed text-[#585A60]">
                  Preencha o formulário para falar com o time comercial sobre estruturação de
                  TikTok Shop para a sua marca ou para iniciar como criador na rede.
                </p>

                <div className="mt-8 space-y-4 border-t border-[#E5E4DF] pt-6 text-sm">
                  <div>
                    <p className="font-semibold text-[#18191C]">Para Marcas e Lojistas</p>
                    <p className="text-[#585A60]">
                      Diagnóstico de catálogo, recrutamento de criadores, vídeos autênticos e vendas
                      ao vivo.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#18191C]">Para Criadores</p>
                    <p className="text-[#585A60]">
                      Entrada gratuita para campanhas, amostras e economia de Moedas de Criador.
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <InstitutionalContactForm
                  initialType={contactFormType}
                  onSubmitLead={onSubmitLead}
                  onEnterPlatform={(mode) => onOpenPlatform(mode)}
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
    <div className="bg-[#F6F5F0] text-[#18191C]">
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-[#E5E4DF] bg-white p-7 sm:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#0B4F9F]">
              GOVERNANÇA E CONFORMIDADE
            </p>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-[-0.04em] text-[#18191C] sm:text-[2.75rem]">
              {route === 'privacidade'
                ? 'Política de Privacidade (LGPD)'
                : 'Termos de Uso MANSORY CO'}
            </h1>
            <div className="mt-8 space-y-6 border-t border-[#E5E4DF] pt-8 text-sm leading-relaxed text-[#585A60] sm:text-base">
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
                className="min-h-[44px] rounded-lg border-[1.5px] border-[#18191C] px-5 py-2.5 text-xs font-semibold text-[#18191C] hover:border-[#0B4F9F] hover:text-[#0B4F9F] transition-colors"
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
