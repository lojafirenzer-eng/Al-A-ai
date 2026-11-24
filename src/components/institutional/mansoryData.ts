export type InstitutionalRoute =
  | 'inicio'
  | 'para-creators'
  | 'para-marcas'
  | 'ecossistema'
  | 'sobre'
  | 'contato'
  | 'fazer-parte'
  | 'privacidade'
  | 'termos';

export interface InstitutionalMetricItem {
  id: 'creators' | 'marcas' | 'videos' | 'campanhas' | 'gmv';
  label: string;
  value: string;
  prefix?: string;
  unit?: string;
  helperText: string;
}

export interface SocialLinksConfig {
  instagram: string;
  tiktok: string;
  linkedin: string;
  youtube: string;
}

export interface InstitutionalLeadRecord {
  id: string;
  type: 'marca' | 'creator';
  name: string;
  email: string;
  whatsapp: string;
  organizationOrHandle: string;
  focus: string;
  message: string;
  createdAt: string;
}

export const MANSORY_IMAGES = {
  heroCreatorFilming: '/src/assets/images/hero_creator_filming_1795459328031.jpg',
  heroLiveStudio: '/src/assets/images/hero_live_studio_1795459328940.jpg',
  editorialCollab: '/src/assets/images/editorial_creators_collab_1795459328940.jpg',
  creatorLeadPortrait: '/src/assets/images/creator_avatar_lead_1795447379318.jpg',
  brandBeautyShowcase: '/src/assets/images/store_beauty_showcase_1795456991572.jpg',
  brandFitnessShowcase: '/src/assets/images/store_fitness_showcase_1795456992701.jpg',
  brandHomeShowcase: '/src/assets/images/store_home_showcase_1795456992253.jpg',
} as const;

export const DEFAULT_METRICS: InstitutionalMetricItem[] = [
  {
    id: 'creators',
    label: 'Criadores na rede',
    value: '',
    helperText: 'Preencha somente quando houver número oficial validado',
  },
  {
    id: 'marcas',
    label: 'Marcas atendidas',
    value: '',
    helperText: 'Preencha somente quando houver número oficial validado',
  },
  {
    id: 'videos',
    label: 'Vídeos produzidos',
    value: '',
    helperText: 'Preencha somente quando houver número oficial validado',
  },
  {
    id: 'campanhas',
    label: 'Campanhas realizadas',
    value: '',
    helperText: 'Preencha somente quando houver número oficial validado',
  },
  {
    id: 'gmv',
    label: 'Vendas geradas',
    value: '',
    prefix: 'R$',
    helperText: 'Preencha somente quando houver número oficial validado',
  },
];

export const DEFAULT_SOCIAL_LINKS: SocialLinksConfig = {
  instagram: '',
  tiktok: '',
  linkedin: '',
  youtube: '',
};

export const ECOSYSTEM_PILLARS = [
  {
    index: '01',
    tag: 'CRIADORES',
    title: 'Rede preparada para criar e vender',
    description:
      'Uma rede de criadores preparados para produzir conteúdo, divulgar produtos e gerar vendas com consistência no TikTok Shop.',
    tone: 'light' as const,
  },
  {
    index: '02',
    tag: 'MARCAS',
    title: 'Conexão comercial estruturada',
    description:
      'Conectamos empresas a oportunidades de exposição, afiliados e campanhas comerciais orientadas a conversão.',
    tone: 'teal-soft' as const,
  },
  {
    index: '03',
    tag: 'CONTEÚDO E VENDAS',
    title: 'Conteúdo nativo que acelera demanda',
    description:
      'Estratégia de conteúdo, vídeos de criadores, inteligência criativa, afiliados e transmissões ao vivo desenhados para vendas sociais.',
    tone: 'white' as const,
  },
  {
    index: '04',
    tag: 'OPERAÇÃO E TECNOLOGIA',
    title: 'Infraestrutura para escalar com controle',
    description:
      'Estrutura operacional, gestão de campanhas, acompanhamento de resultados e tecnologia para escalar com previsibilidade.',
    tone: 'ink' as const,
  },
];

export const CREATOR_BENEFITS = [
  'Campanhas com marcas parceiras.',
  'Oportunidades de afiliação.',
  'Produtos e amostras para criação de conteúdo.',
  'Programa de recompensas por vídeos.',
  'Moedas de Criador e central de recompensas.',
  'Indique e ganhe.',
  'Formação e desenvolvimento.',
  'Oportunidades de transmissões ao vivo.',
  'Impulso ao Vivo e apoio para criadores selecionados.',
  'Comunidade e suporte.',
];

export const BRAND_SOLUTIONS = [
  'Estruturação e gestão de TikTok Shop.',
  'Cadastro real de lojas e importação direta de produtos.',
  'Estratégia de afiliados.',
  'Recrutamento e gestão de criadores.',
  'Campanhas de vídeos de criadores.',
  'Produção de conteúdo comercial.',
  'Gestão de campanhas e comissões.',
  'Anúncios no TikTok Shop e aceleração de vendas.',
  'Estratégia de vendas ao vivo.',
  'Gestão operacional e inteligência comercial.',
  'Análise de desempenho e otimização.',
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Conectamos',
    description: 'Aproximamos marcas, produtos e criadores com alinhamento comercial e criativo.',
  },
  {
    step: '02',
    title: 'Estruturamos',
    description: 'Organizamos campanhas, estratégias, produtos e oportunidades de venda.',
  },
  {
    step: '03',
    title: 'Criamos',
    description: 'Desenvolvemos conteúdo, vídeos, ativações de afiliados e transmissões ao vivo.',
  },
  {
    step: '04',
    title: 'Escalamos',
    description: 'Acompanhamos os resultados e otimizamos a operação comercial continuamente.',
  },
];

export const PLATFORM_MODULES = [
  'Painel do Criador.',
  'Catálogo de produtos e campanhas.',
  'Envio e avaliação de vídeos.',
  'Moedas de Criador e recompensas.',
  'Solicitação de amostras.',
  'Programa de indicações.',
  'Recompensas ao Vivo.',
  'Painel do Lojista.',
  'Gestão de campanhas e orçamento.',
  'Central administrativa.',
];

export const MANIFESTO_PARAGRAPHS = [
  'O futuro do comércio não acontece apenas nas vitrines. Acontece nas conversas, nos vídeos, nas recomendações e nas conexões entre pessoas e marcas.',
  'A Mansory existe para estruturar essas conexões, criar oportunidades e transformar conteúdo em negócios.',
  'Conectamos criatividade, estratégia e operação para construir crescimento de verdade.',
];

export const INSTITUTIONAL_STORAGE_KEYS = {
  metrics: 'mansory_institutional_metrics_v1',
  social: 'mansory_institutional_social_v1',
  leads: 'mansory_institutional_leads_v1',
} as const;
