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

export const COMMISSION_GUIDED_STEPS = [
  'Acesse o TikTok Shop Affiliate Center com a conta oficial da sua loja.',
  'Crie uma Target Collaboration (ou Open Collaboration, conforme a modalidade definida).',
  'Selecione o produto oficial correspondente a esta campanha.',
  'Configure a comissão desejada exatamente conforme o percentual combinado.',
  'Selecione os Creators participantes ou defina o grupo elegível.',
  'Envie ou publique a colaboração dentro do TikTok Shop.',
  'Copie o link oficial da colaboração gerado pelo TikTok Shop.',
  'Cole o link oficial abaixo na campanha da Mansory e confirme quando a comissão estiver ativa no TikTok.',
];

export const SAMPLE_GUIDED_STEPS = [
  'Acesse o TikTok Shop Affiliate Center com a conta oficial da loja.',
  'Crie ou edite uma Open Collaboration ou Target Collaboration.',
  'Selecione o produto oficial desta campanha de amostras.',
  'Habilite a opção Free Samples (Amostras Grátis) no produto.',
  'Defina a quantidade real disponível de amostras.',
  'Configure o modo de aprovação (Manual ou Automática) no TikTok Shop.',
  'Salve ou envie a colaboração oficial no TikTok Shop.',
  'Copie o link oficial gerado pelo TikTok Shop.',
  'Cole o link oficial abaixo na Mansory para liberar o botão "SOLICITAR AMOSTRA NO TIKTOK SHOP" ao Creator.',
];

export const COUPON_GUIDED_STEPS = [
  'Acesse a Central do Vendedor (TikTok Shop Seller Center) na aba Promoções / Cupons.',
  'Crie e ative o cupom oficial dentro da sua conta TikTok Shop com o desconto, compra mínima e validade.',
  'Copie o link oficial da oferta ou da loja (quando disponível no TikTok Shop).',
  'Registre os dados reais e cole o link oficial aqui na Mansory, confirmando somente após o cupom estar ativo no TikTok.',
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
    'Modo Fluxo Externo Assistido ativo: a Mansory não possui integração oficial TikTok Shop Partner API autenticada para executar alterações diretas na conta do Seller.',
  availableApis: [
    {
      endpoint: 'POST /api/tiktok-shop/inspect-link',
      scope:
        'Leitura assistida de metadados públicos e extração de IDs canônicos de links oficiais do TikTok Shop (sujeito à verificação anti-robô).',
      status: 'ativo',
    },
    {
      endpoint: 'POST /api/tiktok-shop/parse-text',
      scope: 'Análise assistida de texto copiado da Central do Vendedor para preencher cadastro de produtos.',
      status: 'ativo',
    },
    {
      endpoint: 'TikTok Shop Partner Open API (Affiliate / Promotions / Samples)',
      scope: 'Criação remota de Target/Open Collaboration, cupons de loja e aprovação direta de Free Samples.',
      status: 'nao_configurada',
    },
  ],
  permissions: ['Nenhuma permissão OAuth da TikTok Shop Partner API autorizada'],
  tokensAndAuth: {
    sellerOAuthConnected: false,
    activeTokensCount: 0,
    note: 'Nenhuma conta Seller TikTok Shop possui token OAuth ativo na Mansory. Todas as configurações oficiais devem ser feitas diretamente no TikTok Shop Seller / Affiliate Center.',
  },
  webhooks: {
    configured: false,
    activeSubscriptions: [],
    note: 'Nenhum webhook oficial de pedidos, comissões ou amostras do TikTok Shop está conectado no momento.',
  },
  syncableOperations: [
    'Validação de domínio oficial TikTok / TikTok Shop (HTTPS)',
    'Extração de ID de produto e identificador de loja a partir de links oficiais',
    'Leitura de metadados públicos quando não bloqueados por verificação anti-robô',
    'Persistência em tempo real no Firebase Firestore de campanhas, links oficiais, status interno, status externo confirmado e histórico auditável',
  ],
  humanInterventionOperations: [
    'Criar ou alterar Target Collaboration / Open Collaboration para aumento de comissão no TikTok Shop Affiliate Center',
    'Gerar e copiar o link oficial da colaboração para disponibilizar ao Creator na Mansory',
    'Criar, ativar ou encerrar Cupons de Desconto dentro da conta oficial do Seller no TikTok Shop',
    'Habilitar Free Samples, definir estoque e escolher aprovação manual ou automática no TikTok Shop',
    'Solicitação efetiva da amostra pelo Creator diretamente na página oficial do TikTok Shop',
    'Aprovação ou recusa manual da amostra pelo Seller dentro do TikTok Shop e registro do resultado/evidência na Mansory',
    'Confirmação de envio e entrega do pedido de amostra com protocolo/ID oficial do TikTok Shop',
  ],
};
