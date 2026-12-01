export const TIKTOK_SELLER_CENTER_URL = 'https://seller-br.tiktok.com';
export const TIKTOK_AFFILIATE_CENTER_URL = 'https://affiliate.tiktok.com';

// Exact match with Firestore security rule isEmptyOrTikTokHttpsUrl
const OFFICIAL_TIKTOK_HTTPS_REGEX =
  /^https:\/\/([a-zA-Z0-9-]+\.)*(tiktok\.com|tiktokv\.com)(\/.*|\?.*)?$/;

export function validateOfficialTikTokLink(
  raw: string,
  required = false
): { valid: boolean; normalized: string; error?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    if (required) {
      return {
        valid: false,
        normalized: '',
        error: 'Cole o link oficial gerado pelo TikTok Shop (começando com https://).',
      };
    }
    return { valid: true, normalized: '' };
  }

  if (trimmed.length > 600) {
    return {
      valid: false,
      normalized: '',
      error: 'O link oficial excede o limite máximo de 600 caracteres.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'URL inválida. Informe um link completo começando com https://.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalized: '',
      error: 'Por segurança, apenas links HTTPS oficiais do TikTok / TikTok Shop são aceitos.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalized: '',
      error: 'Links com credenciais embutidas não são permitidos.',
    };
  }

  if (!OFFICIAL_TIKTOK_HTTPS_REGEX.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error:
        'Use um domínio oficial do TikTok / TikTok Shop (ex.: https://affiliate.tiktok.com/..., https://shop.tiktok.com/..., https://vt.tiktok.com/... ou https://www.tiktok.com/...).',
    };
  }

  return { valid: true, normalized: trimmed };
}

export function extractExternalRefFromUrl(url: string): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    const prodMatch =
      u.pathname.match(/\/view\/product\/(\d{6,25})/i) ||
      u.pathname.match(/\/product\/(\d{6,25})/i) ||
      u.pathname.match(/\/collaboration\/([A-Za-z0-9_-]{4,40})/i) ||
      u.pathname.match(/\/campaign\/([A-Za-z0-9_-]{4,40})/i);
    if (prodMatch?.[1]) return prodMatch[1];
    const qId =
      u.searchParams.get('collaboration_id') ||
      u.searchParams.get('campaign_id') ||
      u.searchParams.get('coupon_id') ||
      u.searchParams.get('product_id') ||
      u.searchParams.get('target_id');
    return qId ? qId.slice(0, 128) : '';
  } catch {
    return '';
  }
}

export function formatCollaborationModePtBr(mode: string): string {
  if (mode === 'Open Collaboration') return 'Colaboração Aberta';
  if (mode === 'Target Collaboration') return 'Colaboração Direcionada';
  return mode;
}

export function formatCreatorTierPtBr(tier: string): string {
  if (tier === 'Creator Afiliado') return 'Criador Afiliado';
  if (tier === 'Creator Verificado') return 'Criador Verificado';
  return tier;
}

export function formatTikTokStatusPtBr(status: string): string {
  if (!status) return status;
  if (status === 'Free Samples habilitado e confirmado') {
    return 'Amostras Grátis habilitadas e confirmadas';
  }
  if (status === 'Disponível para Creators') {
    return 'Disponível para Criadores';
  }
  if (status === 'Aguardando aceite do Creator') {
    return 'Aguardando aceite do Criador';
  }
  return status
    .replace(/\bFree Samples\b/g, 'Amostras Grátis')
    .replace(/\bOpen Collaboration\b/g, 'Colaboração Aberta')
    .replace(/\bTarget Collaboration\b/g, 'Colaboração Direcionada')
    .replace(/\bCreators\b/g, 'Criadores')
    .replace(/\bCreator\b/g, 'Criador')
    .replace(/\bSellers\b/g, 'Lojistas')
    .replace(/\bSeller\b/g, 'Lojista');
}

export const SAMPLE_GUIDED_STEPS = [
  'Acesse a Central de Afiliados do TikTok Shop com a conta oficial da loja.',
  'Crie ou edite uma Colaboração Aberta ou Colaboração Direcionada.',
  'Selecione o produto oficial desta campanha de amostras.',
  'Habilite a opção de Amostras Grátis no produto.',
  'Defina a quantidade real disponível de amostras.',
  'Salve ou envie a colaboração oficial no TikTok Shop.',
  'Copie o link oficial gerado pelo TikTok Shop.',
  'Cole o link oficial abaixo na Mansory: esse será o link recebido pelo criador ao aceitar participar da campanha de amostra.',
];

export const COUPON_GUIDED_STEPS = [
  'Acesse a Central do Vendedor do TikTok Shop na aba Promoções / Cupons.',
  'Crie e ative o cupom oficial dentro da sua conta TikTok Shop com o desconto, quantidade e validade.',
  'Registre os dados reais aqui na Mansory e confirme após o cupom estar ativo no TikTok.',
];

export interface TikTokIntegrationAuditReport {
  auditedAt: string;
  partnerApiConfigured: boolean;
  summary: string;
  availableApis: Array<{
    endpoint: string;
    scope: string;
    status: 'ativo' | 'credencial_sem_oauth' | 'nao_configurada';
  }>;
  permissions: string[];
  tokensAndAuth: {
    sellerOAuthConnected: boolean;
    activeTokensCount: number;
    note: string;
  };
  webhooks: {
    configured: boolean;
    activeSubscriptions: string[];
    note: string;
  };
  syncableOperations: string[];
  humanInterventionOperations: string[];
}

export const DEFAULT_LOCAL_AUDIT_REPORT: TikTokIntegrationAuditReport = {
  auditedAt: new Date().toISOString(),
  partnerApiConfigured: false,
  summary:
    'Modo Fluxo Externo Assistido ativo: a Mansory não possui integração oficial autenticada de parceiros do TikTok Shop para executar alterações diretas na conta do lojista.',
  availableApis: [
    {
      endpoint: 'Leitura assistida de links oficiais (/api/tiktok-shop/inspect-link)',
      scope:
        'Leitura assistida de dados públicos e extração de identificadores de links oficiais do TikTok Shop (sujeito à verificação anti-robô).',
      status: 'ativo',
    },
    {
      endpoint: 'Integração Oficial de Parceiros do TikTok Shop (Afiliados / Promoções / Amostras)',
      scope: 'Criação remota de cupons de loja e gestão direta de Amostras Grátis.',
      status: 'nao_configurada',
    },
  ],
  permissions: ['Nenhuma permissão oficial de integração do TikTok Shop autorizada'],
  tokensAndAuth: {
    sellerOAuthConnected: false,
    activeTokensCount: 0,
    note: 'Nenhuma conta de lojista do TikTok Shop possui autorização automática ativa na Mansory. Todas as configurações oficiais devem ser feitas diretamente na Central do Vendedor ou de Afiliados do TikTok Shop.',
  },
  webhooks: {
    configured: false,
    activeSubscriptions: [],
    note: 'Nenhuma notificação automática oficial de pedidos ou amostras do TikTok Shop está conectada no momento.',
  },
  syncableOperations: [
    'Validação de domínio oficial TikTok / TikTok Shop (HTTPS)',
    'Extração de identificador de loja a partir de links oficiais',
    'Leitura de dados públicos quando não bloqueados por verificação anti-robô',
    'Armazenamento em tempo real de campanhas de cupons e amostras, links oficiais, situação interna, situação externa confirmada e histórico auditável',
  ],
  humanInterventionOperations: [
    'Criar, ativar ou encerrar Cupons de Desconto dentro da conta oficial do lojista no TikTok Shop',
    'Habilitar Amostras Grátis e definir estoque real no TikTok Shop',
    'Gerar e copiar o link oficial da colaboração de Amostras Grátis para disponibilizar ao criador na Mansory',
    'Aceitação e solicitação efetiva da amostra pelo criador diretamente na página oficial do TikTok Shop',
    'Confirmação de envio e entrega do pedido de amostra com protocolo oficial do TikTok Shop',
  ],
};
