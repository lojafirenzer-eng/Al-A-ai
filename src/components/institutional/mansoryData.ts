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
  heroCreatorFilming: '/src/assets/images/creator_golden_serum_1795619614774.jpg',
  heroLiveStudio: '/src/assets/images/editorial_trio_creators_1795619615372.jpg',
  editorialCollab: '/src/assets/images/brand_studio_serums_1795619640949.jpg',
  creatorLeadPortrait: '/src/assets/images/creator_bodysplash_ugc_1795619615907.jpg',
  brandBeautyShowcase: '/src/assets/images/brand_skincare_kit_1795619636870.jpg',
  brandFitnessShowcase: '/src/assets/images/creator_morning_routine_1795619639109.jpg',
  brandHomeShowcase: '/src/assets/images/ugc_bag_bodybutter_1795619611393.jpg',
  ugcCreamTube: '/src/assets/images/ugc_bag_bbcream_1795619612060.jpg',
  creatorHomeUgc: '/src/assets/images/creator_home_ugc_1795619641546.jpg',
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
    title: 'Rede preparada para criar e vender todos os dias',
    description:
      'Formamos e apoiamos criadores brasileiros para produzir vídeos autênticos, recomendar produtos certos e gerar comissões recorrentes no TikTok Shop.',
    tone: 'light' as const,
  },
  {
    index: '02',
    tag: 'MARCAS',
    title: 'Operação comercial orientada a pedidos',
    description:
      'Aproximamos lojas e marcas de uma rede selecionada de afiliados e campanhas focadas em conversão, não apenas em visualizações.',
    tone: 'teal-soft' as const,
  },
  {
    index: '03',
    tag: 'CONTEÚDO E VENDAS',
    title: 'Vídeos e lives feitos para converter',
    description:
      'Unimos roteiros validados, criadores ativos, inteligência criativa e transmissões ao vivo planejadas para transformar audiência em vendas.',
    tone: 'white' as const,
  },
  {
    index: '04',
    tag: 'OPERAÇÃO E TECNOLOGIA',
    title: 'Gestão centralizada para crescer com previsibilidade',
    description:
      'Plataforma própria para acompanhar vídeos, comissões, amostras, campanhas e resultados em tempo real, com controle total da operação.',
    tone: 'ink' as const,
  },
];

export const CREATOR_BENEFITS = [
  'Campanhas diretas com marcas e lojas parceiras',
  'Links de afiliação com comissões competitivas no TikTok Shop',
  'Amostras grátis de produtos para gravar seus vídeos',
  'Recompensas por cada vídeo aprovado na revisão',
  'Moedas de Criador para trocar por cupons e benefícios',
  'Programa Indique e Ganhe com bonificação via Pix',
  'Orientações práticas de roteiro, gravação e conversão',
  'Convites para transmissões ao vivo com foco em vendas',
  'Impulso ao Vivo e apoio dedicado para criadores em destaque',
  'Comunidade ativa no WhatsApp com avisos e suporte da equipe',
];

export const BRAND_SOLUTIONS = [
  'Estruturação e gestão completa da sua loja no TikTok Shop',
  'Cadastro oficial da marca e importação direta do catálogo de produtos',
  'Planejamento comercial e estratégia de afiliados',
  'Seleção, triagem e acompanhamento de criadores parceiros',
  'Campanhas recorrentes de vídeos curtos focados em venda',
  'Direcionamento criativo e ângulos comerciais de alta conversão',
  'Gestão de comissões, cupons oficiais e envio de amostras grátis',
  'Aceleração de vendas com anúncios integrados ao TikTok Shop',
  'Planejamento e execução de vendas ao vivo',
  'Acompanhamento operacional com indicadores claros de desempenho',
  'Otimização contínua de catálogo, ofertas e taxa de conversão',
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Conectamos',
    description: 'Aproximamos marcas, produtos com alta demanda e criadores alinhados ao perfil de compra.',
  },
  {
    step: '02',
    title: 'Estruturamos',
    description: 'Organizamos catálogo, comissões, cupons, amostras e metas claras para cada campanha.',
  },
  {
    step: '03',
    title: 'Produzimos',
    description: 'Ativamos vídeos curtos, afiliados e transmissões ao vivo com foco direto em conversão.',
  },
  {
    step: '04',
    title: 'Escalamos',
    description: 'Monitoramos resultados diariamente para multiplicar os formatos que mais vendem.',
  },
];

export const PLATFORM_MODULES = [
  'Painel do Criador',
  'Vitrine de lojas e produtos',
  'Envio e revisão de vídeos',
  'Moedas de Criador e recompensas',
  'Solicitação de amostras grátis',
  'Programa Indique e Ganhe',
  'Recompensas ao Vivo',
  'Painel do Lojista',
  'Gestão de campanhas e orçamento',
  'Central Administrativa',
];

export const MANIFESTO_PARAGRAPHS = [
  'As vendas online já não acontecem apenas em vitrines estáticas. Elas acontecem nas recomendações reais, nos vídeos curtos e nas transmissões ao vivo que aproximam pessoas e marcas.',
  'A Mansory nasceu para organizar essa ponte no Brasil: dar estrutura comercial às marcas e caminho real de crescimento para quem cria conteúdo.',
  'Unimos criatividade, operação e tecnologia para gerar vendas consistentes — sem improviso e sem promessas vazias.',
];

export const INSTITUTIONAL_STORAGE_KEYS = {
  metrics: 'mansory_institutional_metrics_v1',
  social: 'mansory_institutional_social_v1',
  leads: 'mansory_institutional_leads_v1',
} as const;
