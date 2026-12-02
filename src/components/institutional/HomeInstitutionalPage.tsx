import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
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

interface HomeInstitutionalPageProps {
  metrics: InstitutionalMetricItem[];
  onSaveMetrics: (next: InstitutionalMetricItem[]) => void;
  onNavigate: (route: InstitutionalRoute) => void;
  onOpenPlatform: (mode?: 'creator' | 'seller' | 'admin') => void;
  onSubmitLead: (lead: InstitutionalLeadRecord) => void;
  contactFormType: 'marca' | 'creator';
  onChangeContactFormType: (type: 'marca' | 'creator') => void;
  scrollToContactNonce?: number;
}

export function HomeInstitutionalPage({
  metrics,
  onSaveMetrics,
  onNavigate,
  onOpenPlatform,
  onSubmitLead,
  contactFormType,
  onChangeContactFormType,
  scrollToContactNonce = 0,
}: HomeInstitutionalPageProps) {
  const prefersReducedMotion = useReducedMotion();
  const ecosystemRef = useRef<HTMLElement | null>(null);
  const contactRef = useRef<HTMLElement | null>(null);

  const revealProps = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 18 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.12 },
        transition: { duration: 0.42, ease: [0.16, 1, 0.3, 1] as const },
      };

  const scrollToEcosystem = () => {
    ecosystemRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const scrollToContact = (type: 'marca' | 'creator') => {
    onChangeContactFormType(type);
    contactRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    if (!scrollToContactNonce) return;
    const timer = window.setTimeout(() => {
      contactRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [scrollToContactNonce, prefersReducedMotion]);

  return (
    <div className="bg-white text-ink">
      {/* 1. HERO — PRIMEIRA DOBRA + INDICADORES */}
      <section className="pt-8 pb-10 sm:pt-12 sm:pb-14 lg:pt-16 lg:pb-16 bg-white border-b border-line">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
            {/* Hero Copy */}
            <div className="lg:col-span-6">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-strong sm:text-[0.8125rem]">
                MANSORY CO — CRIAÇÃO. COMÉRCIO. CRESCIMENTO.
              </p>

              <h1 className="mt-4 font-display text-[2.25rem] font-bold leading-[1.06] tracking-[-0.04em] text-ink text-balance sm:text-[3.25rem] lg:text-[4rem]">
                Conteúdo que conecta.{' '}
                <span className="inline-block rounded-2xl bg-subtle border border-line px-3 py-0.5 text-brand-strong">
                  Estrutura que vende.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-[1.6] text-muted sm:text-[1.06rem]">
                Unimos marcas, criadores, tecnologia e operação para construir oportunidades reais
                de crescimento no TikTok Shop.
              </p>

              <div className="mt-7 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => scrollToContact('creator')}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-brand px-7 py-3 text-sm font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand-strong transition-all whitespace-nowrap shrink-0"
                >
                  Quero fazer parte
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlatform('creator')}
                  className="inline-flex min-h-[50px] items-center justify-center rounded-full border border-line bg-white px-6 py-3 text-sm font-semibold text-ink hover:border-brand-bright hover:bg-subtle transition-colors whitespace-nowrap shrink-0"
                >
                  Acessar Plataforma
                </button>
              </div>

              <div className="mt-6 flex items-center gap-3 text-xs font-semibold tracking-[-0.01em] text-muted sm:text-[0.8125rem]">
                <MansoryGeometricMark
                  className="h-5 w-5 shrink-0"
                  strokeColor="#111111"
                  accentColor="#A82BEF"
                />
                <span>Você cria. Sua marca cresce. A operação acompanha.</span>
              </div>
            </div>

            {/* Hero Visual: Asymmetric Staggered Photo Tiles + Central Stamp */}
            <div className="relative grid grid-cols-2 items-start gap-3 sm:gap-5 lg:col-span-6">
              <figure className="relative h-[260px] overflow-hidden rounded-2xl border border-line bg-subtle sm:h-[380px]">
                <EditorialImage
                  src={MANSORY_IMAGES.heroCreatorFilming}
                  alt="Criadora brasileira gravando conteúdo de skincare em luz natural dourada"
                  className="h-full w-full"
                  imgClassName="object-[50%_20%]"
                  priority
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/50 to-transparent"
                />
                <figcaption className="absolute inset-x-2.5 bottom-3 rounded-full bg-white/95 px-3 py-2 text-center text-[0.68rem] font-bold tracking-[0.06em] text-ink sm:inset-x-3.5 sm:bottom-5 sm:text-xs">
                  CONTEÚDO QUE CONECTA.
                </figcaption>
              </figure>

              <figure className="relative mt-8 h-[260px] overflow-hidden rounded-2xl border border-line bg-subtle sm:mt-14 sm:h-[380px]">
                <EditorialImage
                  src={MANSORY_IMAGES.heroLiveStudio}
                  alt="Trio de criadoras apresentando produtos de beleza em estúdio editorial da Mansory"
                  className="h-full w-full"
                  imgClassName="object-[50%_20%]"
                  priority
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/35 to-transparent"
                />
                <figcaption className="absolute inset-x-2.5 top-3 rounded-full bg-white/95 px-3 py-2 text-center text-[0.68rem] font-bold tracking-[0.06em] text-ink sm:inset-x-3.5 sm:top-5 sm:text-xs">
                  ESTRUTURA QUE VENDE.
                </figcaption>
              </figure>

              {/* Center Architectural Stamp */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-[38%] flex h-20 w-20 -translate-x-1/2 flex-col items-center justify-center rounded-2xl bg-ink text-white shadow-[0_0_0_5px_#FFFFFF] sm:top-[35%] sm:h-28 sm:w-28"
              >
                <MansoryGeometricMark
                  className="h-6 w-6 sm:h-8 sm:w-8"
                  strokeColor="#FFFFFF"
                  accentColor="#C45BFA"
                />
                <span className="mt-1 font-display text-[0.62rem] font-bold uppercase tracking-[0.08em] leading-none text-white sm:text-xs">
                  mansory co
                </span>
              </div>
            </div>
          </div>

          {/* Numbers & Indicators Strip right below Hero */}
          <div className="mt-10 sm:mt-12">
            <InstitutionalMetricsBand metrics={metrics} onSaveMetrics={onSaveMetrics} />
          </div>
        </div>
      </section>

      {/* 2. NOSSO ECOSSISTEMA */}
      <motion.section
        id="ecossistema"
        ref={ecosystemRef}
        aria-labelledby="ecosystem-title"
        className="py-14 sm:py-20"
        {...revealProps}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-strong">
                NOSSO ECOSSISTEMA
              </p>
              <h2
                id="ecosystem-title"
                className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-ink text-balance sm:text-[2.65rem] lg:text-[3.1rem]"
              >
                Mais do que uma agência.{' '}
                <span className="text-brand">Um ecossistema de crescimento.</span>
              </h2>
            </div>
            <div className="lg:col-span-5 flex flex-col items-start gap-3">
              <p className="text-base leading-relaxed text-muted">
                Conectamos marcas, criadores, conteúdo, tecnologia e operação comercial para
                transformar o TikTok Shop em um canal estruturado e recorrente de vendas.
              </p>
              <button
                type="button"
                onClick={scrollToEcosystem}
                className="text-xs font-semibold text-brand-strong hover:text-brand hover:underline"
              >
                Ver os 4 pilares abaixo ↓
              </button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-start justify-between gap-4 border-b border-line pb-6">
                <div>
                  <span className="font-mono text-xs font-semibold tracking-[0.08em] text-brand-strong tabular-nums">
                    {ECOSYSTEM_PILLARS[0].index} — {ECOSYSTEM_PILLARS[0].tag}
                  </span>
                  <h3 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-ink sm:text-[1.75rem]">
                    {ECOSYSTEM_PILLARS[0].title}
                  </h3>
                  <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
                    {ECOSYSTEM_PILLARS[0].description}
                  </p>
                </div>
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand font-mono text-sm font-bold text-white tabular-nums">
                  01
                </span>
              </div>

              <div className="mt-6 overflow-hidden rounded-2xl h-52 sm:h-68">
                <EditorialImage
                  src={MANSORY_IMAGES.editorialCollab}
                  alt="Criadora em estúdio minimalista apresentando linha de séruns de marca parceira"
                  className="h-full w-full"
                  imgClassName="object-[50%_22%]"
                />
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-5">
              {[ECOSYSTEM_PILLARS[1], ECOSYSTEM_PILLARS[2]].map((pillar, idx) => (
                <article
                  key={pillar.index}
                  className="flex-1 rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8 flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-mono text-xs font-semibold tracking-[0.08em] text-brand-strong tabular-nums">
                      {pillar.index} — {pillar.tag}
                    </span>
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-subtle border border-line font-mono text-xs font-bold text-brand-strong tabular-nums">
                      0{idx + 2}
                    </span>
                  </div>
                  <div className="mt-5">
                    <h3 className="font-display text-2xl font-bold tracking-[-0.03em] text-ink">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {pillar.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            <article className="lg:col-span-12 rounded-2xl bg-ink p-6 text-white shadow-xl sm:p-8 lg:p-10">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-4">
                  <span className="font-mono text-xs font-semibold tracking-[0.08em] text-brand-bright tabular-nums">
                    {ECOSYSTEM_PILLARS[3].index} — {ECOSYSTEM_PILLARS[3].tag}
                  </span>
                  <h3 className="mt-2 font-display text-2xl font-bold tracking-[-0.03em] text-white sm:text-[1.75rem]">
                    {ECOSYSTEM_PILLARS[3].title}
                  </h3>
                </div>
                <p className="lg:col-span-5 text-sm leading-relaxed text-white/75 sm:text-base">
                  {ECOSYSTEM_PILLARS[3].description}
                </p>
                <div className="lg:col-span-3 flex lg:justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('ecossistema')}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-brand px-6 py-2.5 text-xs font-bold text-white hover:bg-brand-strong transition-colors whitespace-nowrap shrink-0"
                  >
                    Explorar ecossistema
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </motion.section>

      {/* 3. DUAL CONTRAST PATHS */}
      <motion.section
        className="py-10 sm:py-14"
        aria-label="Caminhos na Mansory"
        {...revealProps}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Path Card: Criadores (Vibrant Purple Gradient) */}
            <article className="flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-brand-strong via-brand to-brand-bright text-white shadow-xl shadow-brand/20">
              <div className="flex-1 p-6 sm:p-9">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-line">
                  PARA CRIADORES
                </p>
                <h2 className="mt-3 font-display text-2xl font-bold leading-[1.08] tracking-[-0.04em] text-balance sm:text-[2.3rem]">
                  Você cria. A Mansory abre portas reais no TikTok Shop.
                </h2>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-white/85 sm:text-base">
                  Desenvolva sua produção de vídeos e transmissões ao vivo, conecte-se com marcas
                  parceiras e construa evolução dentro da rede.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => scrollToContact('creator')}
                    className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-white px-6 py-2.5 text-sm font-bold text-brand-strong hover:bg-subtle transition-colors whitespace-nowrap shrink-0"
                  >
                    Quero ser um Criador Mansory
                  </button>
                </div>
              </div>
              <div className="h-52 sm:h-60">
                <EditorialImage
                  src={MANSORY_IMAGES.creatorLeadPortrait}
                  alt="Criador da rede Mansory em luz natural"
                  className="h-full w-full"
                  imgClassName="object-[50%_22%]"
                />
              </div>
            </article>

            {/* Path Card: Marcas (Sleek Black Contrast) */}
            <article className="flex flex-col overflow-hidden rounded-2xl bg-ink text-white shadow-xl">
              <div className="flex-1 p-6 sm:p-9">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-bright">
                  PARA MARCAS
                </p>
                <h2 className="mt-3 font-display text-2xl font-bold leading-[1.08] tracking-[-0.04em] text-balance sm:text-[2.3rem]">
                  Sua marca estruturada para vender com criadores.
                </h2>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-white/75 sm:text-base">
                  Estruturamos sua loja no TikTok Shop, recrutamos criadores alinhados ao produto e
                  gerenciamos campanhas com foco em conversão.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => scrollToContact('marca')}
                    className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-strong transition-colors whitespace-nowrap shrink-0"
                  >
                    Quero crescer com a Mansory
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPlatform('seller')}
                    className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-white/25 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    Cadastrar Loja TikTok
                  </button>
                </div>
              </div>
              <div className="h-52 sm:h-60">
                <EditorialImage
                  src={MANSORY_IMAGES.brandBeautyShowcase}
                  alt="Exposição editorial de produtos de marca parceira no TikTok Shop"
                  className="h-full w-full"
                />
              </div>
            </article>
          </div>
        </div>
      </motion.section>

      {/* 4. PARA CRIADORES */}
      <motion.section
        id="para-creators"
        aria-labelledby="creators-section-title"
        className="py-14 sm:py-20"
        {...revealProps}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-strong">
                PARA CRIADORES
              </p>
              <h2
                id="creators-section-title"
                className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-ink text-balance sm:text-[2.6rem]"
              >
                Seu conteúdo pode abrir{' '}
                <span className="text-brand">novas oportunidades.</span>
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted">
                Na Mansory, criadores encontram oportunidades para desenvolver suas habilidades,
                participar de campanhas, conectar-se com marcas e construir uma jornada de
                crescimento no TikTok Shop.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => scrollToContact('creator')}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand-strong transition-all whitespace-nowrap shrink-0"
                >
                  Quero ser um Criador Mansory
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('para-creators')}
                  className="inline-flex min-h-[46px] items-center rounded-full px-3 py-2 text-sm font-semibold text-ink underline underline-offset-4 hover:text-brand-strong transition-colors whitespace-nowrap shrink-0"
                >
                  Ver página Para Criadores
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8">
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                  {CREATOR_BENEFITS.map((benefit) => (
                    <li
                      key={benefit}
                      className="flex items-start gap-3 border-b border-subtle py-3.5 text-[0.95rem] text-ink last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0"
                    >
                      <span
                        aria-hidden="true"
                        className="font-mono text-lg font-bold leading-none text-brand mt-0.5"
                      >
                        +
                      </span>
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 5. PARA MARCAS */}
      <motion.section
        id="para-marcas"
        aria-labelledby="brands-section-title"
        className="border-t border-line bg-white py-14 sm:py-20"
        {...revealProps}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-strong">
                PARA MARCAS
              </p>
              <h2
                id="brands-section-title"
                className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-ink text-balance sm:text-[2.55rem]"
              >
                Sua marca precisa de mais do que visualizações.{' '}
                <span className="text-brand">Precisa de uma operação que converta.</span>
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted">
                A Mansory estrutura operações de TikTok Shop, conecta marcas a criadores e
                desenvolve estratégias de conteúdo e vendas para ampliar a presença comercial dos
                produtos.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => scrollToContact('marca')}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand-strong transition-colors whitespace-nowrap shrink-0"
                >
                  Quero crescer com a Mansory
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('para-marcas')}
                  className="inline-flex min-h-[46px] items-center rounded-full px-3 py-2 text-sm font-semibold text-ink underline underline-offset-4 hover:text-brand-strong transition-colors whitespace-nowrap shrink-0"
                >
                  Ver planos e soluções
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 border-t border-line">
                {BRAND_SOLUTIONS.map((solution, idx) => (
                  <li
                    key={solution}
                    className="flex items-start gap-3.5 border-b border-subtle py-4 text-[0.95rem] text-ink"
                  >
                    <span className="font-mono text-xs font-bold text-brand tabular-nums mt-1">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{solution}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 6. COMO FUNCIONA */}
      <motion.section
        aria-labelledby="how-it-works-title"
        className="border-t border-line bg-subtle/55 py-14 sm:py-20"
        {...revealProps}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-strong">
              COMO FUNCIONA
            </p>
            <h2
              id="how-it-works-title"
              className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-ink text-balance sm:text-[2.85rem]"
            >
              Da conexão ao resultado.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-3xl border border-line bg-white p-6 space-y-3.5 shadow-sm"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-subtle border border-line font-mono text-sm font-bold text-brand-strong tabular-nums">
                  {item.step}
                </span>
                <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 7. TECNOLOGIA E PLATAFORMA */}
      <motion.section
        id="plataforma"
        aria-labelledby="platform-title"
        className="border-t border-line bg-white py-14 sm:py-20"
        {...revealProps}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-strong">
                TECNOLOGIA E PLATAFORMA
              </p>
              <h2
                id="platform-title"
                className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-ink text-balance sm:text-[2.7rem]"
              >
                Tecnologia para <span className="text-brand">conectar oportunidades.</span>
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted">
                A plataforma Mansory reúne em um ambiente digital próprio o fluxo entre criadores,
                marcas e operação interna — com regras transparentes de revisão, amostras,
                indicações, transmissões ao vivo e gestão de campanhas.
              </p>

              <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-x-6 border-t border-line">
                {PLATFORM_MODULES.map((mod) => (
                  <li
                    key={mod}
                    className="flex items-start gap-2.5 border-b border-subtle py-3 text-sm text-ink"
                  >
                    <span aria-hidden="true" className="font-mono text-base font-bold text-brand">
                      +
                    </span>
                    <span>{mod}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenPlatform('creator')}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand-strong transition-all whitespace-nowrap shrink-0"
                >
                  Conheça a plataforma
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-3 text-xs text-faint">
                Ambiente digital em operação com portais dedicados para Criador, Lojista e Administração — no computador e no celular.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 items-start gap-4 sm:gap-5 lg:col-span-6">
              <div className="overflow-hidden rounded-3xl border border-line bg-subtle/45 shadow-sm">
                <div className="h-52 sm:h-60">
                  <EditorialImage
                    src={MANSORY_IMAGES.brandFitnessShowcase}
                    alt="Criadora gravando rotina matinal de cuidados com a pele para campanha Mansory"
                    className="h-full w-full"
                    imgClassName="object-[50%_20%]"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-brand-strong">
                    AMBIENTE DO CRIADOR
                  </p>
                  <p className="mt-1 font-display text-sm font-bold text-ink">
                    Catálogo, Vídeos, Amostras, Moedas de Criador e Recompensas ao Vivo
                  </p>
                </div>
              </div>

              <div className="sm:mt-10 overflow-hidden rounded-3xl border border-line bg-subtle/45 shadow-sm">
                <div className="h-52 sm:h-60">
                  <EditorialImage
                    src={MANSORY_IMAGES.brandHomeShowcase}
                    alt="Operação comercial de marcas e campanhas estruturadas na Mansory"
                    className="h-full w-full"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink">
                    AMBIENTE DO LOJISTA E ADMINISTRAÇÃO
                  </p>
                  <p className="mt-1 font-display text-sm font-bold text-ink">
                    Cadastro Real de Loja, Campanhas, Orçamento Segregado e Auditoria Operacional
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 8. MANIFESTO */}
      <motion.section
        aria-labelledby="manifesto-title"
        className="border-t border-line bg-subtle/55 py-14 sm:py-20"
        {...revealProps}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="flex justify-start lg:col-span-4 lg:justify-center">
              <MansoryGeometricMark
                className="h-24 w-24 sm:h-40 sm:w-40 lg:h-52 lg:w-52"
                strokeColor="#111111"
                accentColor="#A82BEF"
              />
            </div>

            <div className="lg:col-span-8 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-strong">
                MANIFESTO MANSORY CO
              </p>
              <h2
                id="manifesto-title"
                className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-ink text-balance sm:text-[2.85rem]"
              >
                Acreditamos no poder de <span className="text-brand">quem cria.</span>
              </h2>

              <div className="mt-5 space-y-4 text-base leading-relaxed text-muted sm:text-[1.05rem]">
                {MANIFESTO_PARAGRAPHS.map((p, idx) => (
                  <p key={p} className={idx === 2 ? 'font-semibold text-ink' : ''}>
                    {p}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 9. CONTATO COMERCIAL & CREATORS */}
      <motion.section
        id="contato-comercial"
        ref={contactRef}
        aria-labelledby="home-contact-title"
        className="border-t border-line bg-white py-14 sm:py-20"
        {...revealProps}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-strong">
                CONTATO
              </p>
              <h2
                id="home-contact-title"
                className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-[-0.04em] text-ink text-balance sm:text-[2.55rem]"
              >
                Vamos estruturar o <span className="text-brand">próximo passo.</span>
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted">
                Seja para estruturar a operação de TikTok Shop da sua marca ou para iniciar sua
                jornada como criador na rede Mansory, preencha os dados ao lado.
              </p>
              <div className="mt-6 border-t border-line pt-5 space-y-2 text-sm text-muted">
                <p className="font-semibold text-ink">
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
      </motion.section>

      {/* 10. SEÇÃO FINAL — CONVERSÃO (Purple to Lilac Conversion Band) */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-strong via-brand to-brand-bright py-16 text-center text-white sm:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-80 w-[640px] rounded-full bg-white/15 blur-[120px]"
        />
        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-line">
            MANSORY CO — CRIAÇÃO. COMÉRCIO. CRESCIMENTO.
          </p>
          <h2 className="mx-auto mt-4 max-w-4xl font-display text-3xl font-bold leading-[1.06] tracking-[-0.04em] text-balance sm:text-[3.3rem] lg:text-[4rem]">
            O próximo movimento começa aqui.
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-white/85 sm:text-[1.08rem]">
            Se você cria conteúdo ou representa uma marca, existe um caminho para crescer com a
            Mansory.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <button
              type="button"
              onClick={() => scrollToContact('creator')}
              className="inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-white px-8 py-3 text-sm font-bold text-brand-strong shadow-xl hover:bg-subtle transition-colors sm:w-auto whitespace-nowrap shrink-0"
            >
              Sou Criador
            </button>
            <button
              type="button"
              onClick={() => scrollToContact('marca')}
              className="inline-flex min-h-[52px] w-full items-center justify-center rounded-full border border-white/35 bg-white/10 px-8 py-3 text-sm font-semibold text-white hover:bg-white/20 transition-colors sm:w-auto whitespace-nowrap shrink-0"
            >
              Sou uma Marca
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
