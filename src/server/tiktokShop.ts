import net from 'net';

const ALLOWED_TIKTOK_SUFFIXES = [
  'tiktok.com',
  'tiktokv.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
];

const FETCH_ALLOWED_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'shop.tiktok.com',
  'seller.tiktok.com',
  'seller-br.tiktok.com',
  'seller-us.tiktok.com',
  'seller-uk.tiktok.com',
  'seller-mx.tiktok.com',
  'vt.tiktok.com',
  'vm.tiktok.com',
]);

export interface TikTokExtractedFields {
  name: string | null;
  priceBrl: number | null;
  sellerName: string | null;
  category: string | null;
  description: string | null;
  imageUrl: string | null;
  commissionPct: number | null;
}

export interface TikTokLinkInspectionResult {
  ok: true;
  status: 'extracted' | 'partial' | 'captcha_protected';
  originalUrl: string;
  resolvedUrl: string;
  canonicalUrl: string;
  linkType: 'product' | 'store' | 'short_link' | 'unknown';
  productId: string | null;
  shopHandle: string | null;
  shopId: string | null;
  source: string | null;
  hasEncodeParams: boolean;
  extracted: TikTokExtractedFields;
  diagnostics: {
    httpStatus: number | null;
    captchaDetected: boolean;
    hops: number;
    message: string;
  };
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === 'localhost.localdomain' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipVersion = net.isIP(lower);
  if (ipVersion !== 0) {
    // Block all raw IP literals (loopback, link-local metadata 169.254.169.254, RFC1918, IPv6)
    return true;
  }
  return false;
}

export function isAllowedTikTokUrl(rawUrl: string, allowSubdomainsForFetch = true): {
  valid: boolean;
  parsed?: URL;
  reason?: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'URL inválida. Cole o link completo começando com https://.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: 'Apenas links HTTP ou HTTPS são permitidos.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Credenciais embutidas na URL não são permitidas.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHost(host)) {
    return { valid: false, reason: 'Domínio não permitido.' };
  }

  const matchesExact = FETCH_ALLOWED_HOSTS.has(host);
  const matchesSuffix =
    allowSubdomainsForFetch &&
    ALLOWED_TIKTOK_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));

  if (!matchesExact && !matchesSuffix) {
    return {
      valid: false,
      reason:
        'Use um link oficial do TikTok / TikTok Shop (ex.: tiktok.com/view/product/..., shop.tiktok.com, vt.tiktok.com ou tiktok.com/@loja).',
    };
  }

  return { valid: true, parsed };
}

export function isSafeImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/assets/aistudio/') || trimmed.startsWith('/src/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 2_200_000;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    if (isPrivateOrLocalHost(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function extractIdsFromTikTokUrl(urlStr: string): {
  linkType: 'product' | 'store' | 'short_link' | 'unknown';
  productId: string | null;
  shopHandle: string | null;
  shopId: string | null;
  source: string | null;
  hasEncodeParams: boolean;
  canonicalUrl: string;
} {
  const u = new URL(urlStr);
  const host = u.hostname.toLowerCase();
  const pathname = u.pathname;

  const productMatch =
    pathname.match(/\/view\/product\/(\d{6,25})/i) ||
    pathname.match(/\/product\/(\d{6,25})/i) ||
    pathname.match(/\/pdp\/(\d{6,25})/i);

  const productId =
    productMatch?.[1] ||
    u.searchParams.get('product_id') ||
    u.searchParams.get('item_id') ||
    null;

  const handleMatch = pathname.match(/\/@([A-Za-z0-9._-]{2,64})/);
  const shopHandle = handleMatch?.[1] ? `@${handleMatch[1]}` : null;

  const shopIdMatch = pathname.match(/\/shop\/(\d{4,25})/i);
  const shopId = shopIdMatch?.[1] || u.searchParams.get('shop_id') || u.searchParams.get('seller_id') || null;

  const source = u.searchParams.get('source') || null;
  const hasEncodeParams = u.searchParams.has('encode_params');

  let linkType: 'product' | 'store' | 'short_link' | 'unknown' = 'unknown';
  if (productId) {
    linkType = 'product';
  } else if (shopHandle || shopId || pathname.includes('/shop')) {
    linkType = 'store';
  } else if (host === 'vt.tiktok.com' || host === 'vm.tiktok.com') {
    linkType = 'short_link';
  }

  let canonicalUrl = urlStr;
  if (productId) {
    canonicalUrl = `https://www.tiktok.com/view/product/${productId}`;
  } else if (shopHandle) {
    canonicalUrl = `https://www.tiktok.com/${shopHandle}`;
  }

  return {
    linkType,
    productId,
    shopHandle,
    shopId,
    source,
    hasEncodeParams,
    canonicalUrl,
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePriceValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw < 500000) {
    return Number(raw.toFixed(2));
  }
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return null;

  // Brazilian format "1.299,90" or "89,90"
  if (cleaned.includes(',') && (!cleaned.includes('.') || cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.'))) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const num = Number(normalized);
    return Number.isFinite(num) && num > 0 && num < 500000 ? Number(num.toFixed(2)) : null;
  }

  const num = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(num) && num > 0 && num < 500000 ? Number(num.toFixed(2)) : null;
}

function extractMetaContent(html: string, key: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, 'i'),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) {
      const val = decodeHtmlEntities(m[1]);
      if (val) return val;
    }
  }
  return null;
}

function isGenericTikTokTitle(title: string | null): boolean {
  if (!title) return true;
  const norm = title.trim().toLowerCase();
  return (
    norm === '' ||
    norm === 'tiktok' ||
    norm === 'tiktok shop' ||
    norm === 'security check' ||
    norm === 'tiktok - make your day' ||
    norm === 'shopping on tiktok shop' ||
    norm.includes('security check')
  );
}

function isGenericTikTokImage(imgUrl: string | null): boolean {
  if (!imgUrl) return true;
  const lower = imgUrl.toLowerCase();
  return lower.includes('tts-logo') || lower.includes('tiktok-logo') || lower.includes('seo/tts');
}

function inferCategoryFromText(text: string): string | null {
  const lower = text.toLowerCase();
  if (/(sérum|serum|skincare|vitamina c|creme|maquiagem|batom|shampoo|perfume|hidratante|protetor solar|beleza|cabelo|colágeno)/.test(lower)) {
    return 'Beleza & Skincare';
  }
  if (/(fone|bluetooth|earbuds|smartwatch|carregador|cabo|led|ring light|microfone|eletrônico|tech|mouse|teclado|caixa de som)/.test(lower)) {
    return 'Tech & Áudio';
  }
  if (/(garrafa|térmica|whey|creatina|suplemento|academia|treino|fitness|halter|elástico|yoga|esporte)/.test(lower)) {
    return 'Fitness & Hidratação';
  }
  if (/(cozinha|liquidificador|airfryer|panela|organizador|casa|limpeza|aspirador|luminária|decoração|mesa|cama)/.test(lower)) {
    return 'Casa & Cozinha';
  }
  if (/(vestido|camiseta|calça|tênis|bolsa|óculos|relógio|moda|jaqueta|blusa|conjunto|acessório)/.test(lower)) {
    return 'Moda & Acessórios';
  }
  if (/(pet|cachorro|gato|ração|coleira|brinquedo pet|tapete higiênico)/.test(lower)) {
    return 'Pet & Utilidades';
  }
  return null;
}

function parseHtmlForTikTokProduct(html: string): {
  extracted: TikTokExtractedFields;
  captchaDetected: boolean;
} {
  const extracted: TikTokExtractedFields = {
    name: null,
    priceBrl: null,
    sellerName: null,
    category: null,
    description: null,
    imageUrl: null,
    commissionPct: null,
  };

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : null;
  const captchaDetected =
    html.includes('oec-ttweb-captcha') ||
    html.includes('ttweb-captcha') ||
    (pageTitle !== null && pageTitle.toLowerCase().includes('security check'));

  // 1. JSON-LD Product schema
  const ldMatches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const typeStr = String(item['@type'] || '').toLowerCase();
        if (typeStr.includes('product')) {
          if (typeof item.name === 'string' && !isGenericTikTokTitle(item.name)) {
            extracted.name = decodeHtmlEntities(item.name);
          }
          if (typeof item.description === 'string' && item.description.trim()) {
            extracted.description = decodeHtmlEntities(item.description).slice(0, 600);
          }
          const img = Array.isArray(item.image) ? item.image[0] : item.image;
          if (typeof img === 'string' && !isGenericTikTokImage(img) && isSafeImageUrl(img)) {
            extracted.imageUrl = img;
          }
          const offers = Array.isArray(item.offers) ? item.offers[0] : item.offers;
          if (offers && typeof offers === 'object') {
            const p = parsePriceValue(offers.price ?? offers.lowPrice);
            if (p) extracted.priceBrl = p;
          }
          if (item.brand && typeof item.brand === 'object' && typeof item.brand.name === 'string') {
            extracted.sellerName = decodeHtmlEntities(item.brand.name);
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  // 2. Embedded SSR JSON clues (when TikTok serves SSR HTML without captcha)
  if (!captchaDetected) {
    const productNameMatch =
      html.match(/"product_name"\s*:\s*"([^"]{3,220})"/) ||
      html.match(/"title"\s*:\s*"([^"]{5,220})"\s*,\s*"(?:desc|description|price|images|sku)"/);
    if (!extracted.name && productNameMatch?.[1]) {
      try {
        const unescaped = JSON.parse(`"${productNameMatch[1]}"`);
        if (!isGenericTikTokTitle(unescaped)) extracted.name = decodeHtmlEntities(unescaped);
      } catch {
        // ignore
      }
    }

    const sellerMatch =
      html.match(/"seller_name"\s*:\s*"([^"]{2,120})"/) ||
      html.match(/"shop_name"\s*:\s*"([^"]{2,120})"/);
    if (!extracted.sellerName && sellerMatch?.[1]) {
      try {
        extracted.sellerName = decodeHtmlEntities(JSON.parse(`"${sellerMatch[1]}"`));
      } catch {
        // ignore
      }
    }

    const priceMatch =
      html.match(/"sale_price_format"\s*:\s*"([^"]{1,40})"/) ||
      html.match(/"price_val"\s*:\s*"([^"]{1,20})"/) ||
      html.match(/"min_price"\s*:\s*"([^"]{1,20})"/);
    if (!extracted.priceBrl && priceMatch?.[1]) {
      const p = parsePriceValue(priceMatch[1]);
      if (p) extracted.priceBrl = p;
    }
  }

  // 3. OpenGraph / Meta Tags fallback
  const ogTitle = extractMetaContent(html, 'og:title');
  const ogDesc = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
  const ogImg = extractMetaContent(html, 'og:image');
  const ogPrice =
    extractMetaContent(html, 'product:price:amount') ||
    extractMetaContent(html, 'og:price:amount');

  if (!extracted.name && ogTitle && !isGenericTikTokTitle(ogTitle)) {
    extracted.name = ogTitle.replace(/\s*\|\s*TikTok Shop.*$/i, '').trim();
  }
  if (!extracted.name && pageTitle && !isGenericTikTokTitle(pageTitle)) {
    extracted.name = pageTitle.replace(/\s*\|\s*TikTok.*$/i, '').trim();
  }
  if (!extracted.description && ogDesc && !isGenericTikTokTitle(ogDesc)) {
    extracted.description = ogDesc.slice(0, 600);
  }
  if (!extracted.imageUrl && ogImg && !isGenericTikTokImage(ogImg) && isSafeImageUrl(ogImg)) {
    extracted.imageUrl = ogImg;
  }
  if (!extracted.priceBrl && ogPrice) {
    extracted.priceBrl = parsePriceValue(ogPrice);
  }

  const combinedText = `${extracted.name || ''} ${extracted.description || ''}`.trim();
  if (combinedText) {
    extracted.category = inferCategoryFromText(combinedText);
  }

  return { extracted, captchaDetected };
}

async function safeFetchTikTokPage(
  startUrl: string,
  userAgent: string
): Promise<{ finalUrl: string; status: number | null; html: string; hops: number }> {
  let currentUrl = startUrl;
  let hops = 0;

  while (hops < 5) {
    const check = isAllowedTikTokUrl(currentUrl, true);
    if (!check.valid || !check.parsed) {
      throw new Error(check.reason || 'Redirecionamento bloqueado por segurança.');
    }

    const res = await fetch(check.parsed.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': userAgent,
        'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        return { finalUrl: currentUrl, status: res.status, html: '', hops };
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = nextUrl;
      hops += 1;
      continue;
    }

    const reader = res.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder('utf-8');
      let totalBytes = 0;
      const maxBytes = 1_500_000;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          reader.cancel().catch(() => {});
          break;
        }
        html += decoder.decode(value, { stream: true });
      }
    } else {
      html = (await res.text()).slice(0, 1_500_000);
    }

    return { finalUrl: currentUrl, status: res.status, html, hops };
  }

  return { finalUrl: currentUrl, status: null, html: '', hops };
}

export async function inspectTikTokShopLink(rawUrl: string): Promise<TikTokLinkInspectionResult> {
  const initialCheck = isAllowedTikTokUrl(rawUrl, true);
  if (!initialCheck.valid || !initialCheck.parsed) {
    throw new Error(initialCheck.reason || 'Link TikTok Shop inválido.');
  }

  const originalUrl = initialCheck.parsed.toString();
  let resolvedUrl = originalUrl;
  let httpStatus: number | null = null;
  let hops = 0;
  let captchaDetected = false;
  let bestExtracted: TikTokExtractedFields = {
    name: null,
    priceBrl: null,
    sellerName: null,
    category: null,
    description: null,
    imageUrl: null,
    commissionPct: null,
  };

  const userAgents = [
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  ];

  for (const ua of userAgents) {
    try {
      const fetched = await safeFetchTikTokPage(originalUrl, ua);
      resolvedUrl = fetched.finalUrl;
      httpStatus = fetched.status;
      hops = Math.max(hops, fetched.hops);

      const parsed = parseHtmlForTikTokProduct(fetched.html);
      if (parsed.captchaDetected) {
        captchaDetected = true;
      }

      bestExtracted = {
        name: bestExtracted.name || parsed.extracted.name,
        priceBrl: bestExtracted.priceBrl || parsed.extracted.priceBrl,
        sellerName: bestExtracted.sellerName || parsed.extracted.sellerName,
        category: bestExtracted.category || parsed.extracted.category,
        description: bestExtracted.description || parsed.extracted.description,
        imageUrl: bestExtracted.imageUrl || parsed.extracted.imageUrl,
        commissionPct: bestExtracted.commissionPct || parsed.extracted.commissionPct,
      };

      if (bestExtracted.name && bestExtracted.priceBrl && bestExtracted.imageUrl) {
        break;
      }
    } catch {
      // Try next strategy or fallback gracefully to URL-parsed IDs
    }
  }

  const ids = extractIdsFromTikTokUrl(resolvedUrl);

  const hasName = Boolean(bestExtracted.name);
  const hasPrice = Boolean(bestExtracted.priceBrl);
  const hasImage = Boolean(bestExtracted.imageUrl);

  let status: 'extracted' | 'partial' | 'captcha_protected' = 'captcha_protected';
  let message = '';

  if (hasName && (hasPrice || hasImage)) {
    status = 'extracted';
    message = 'Metadados do produto extraídos diretamente do link oficial do TikTok Shop. Revise e salve na sua loja.';
  } else if (hasName || hasPrice || hasImage || ids.shopHandle) {
    status = 'partial';
    message =
      'Link oficial verificado com extração parcial. Complete os campos restantes abaixo antes de publicar.';
  } else {
    status = 'captcha_protected';
    message = ids.productId
      ? `Link oficial do TikTok Shop verificado (Produto ID ${ids.productId}${
          ids.source ? ` · origem ${ids.source}` : ''
        }). O TikTok ativou proteção anti-robô (Verificação de Segurança) na leitura automática deste produto — cole o texto copiado da Central do Vendedor ou preencha nome, preço e foto abaixo para concluir a importação real.`
      : 'Link do TikTok verificado, mas o TikTok exigiu verificação anti-robô (Verificação de Segurança). Complete os dados abaixo para concluir o cadastro real.';
  }

  return {
    ok: true,
    status,
    originalUrl,
    resolvedUrl,
    canonicalUrl: ids.canonicalUrl,
    linkType: ids.linkType,
    productId: ids.productId,
    shopHandle: ids.shopHandle,
    shopId: ids.shopId,
    source: ids.source,
    hasEncodeParams: ids.hasEncodeParams,
    extracted: bestExtracted,
    diagnostics: {
      httpStatus,
      captchaDetected,
      hops,
      message,
    },
  };
}

export function parsePastedSellerCenterText(rawText: string): TikTokExtractedFields {
  const clean = String(rawText || '').trim();
  if (!clean) {
    return {
      name: null,
      priceBrl: null,
      sellerName: null,
      category: null,
      description: null,
      imageUrl: null,
      commissionPct: null,
    };
  }

  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // Extract price (R$ 89,90 or BRL 89.90)
  let priceBrl: number | null = null;
  const priceMatch = clean.match(/(?:R\$|BRL)\s*([\d.]+(?:,\d{1,2})?|\d+(?:\.\d{1,2})?)/i);
  if (priceMatch?.[1]) {
    priceBrl = parsePriceValue(priceMatch[1]);
  }

  // Extract commission % (e.g., "Comissão: 15%" or "12% de comissão")
  let commissionPct: number | null = null;
  const commMatch =
    clean.match(/comiss[ãa]o[^0-9]{0,16}(\d{1,2}(?:[.,]\d)?)\s*%/i) ||
    clean.match(/(\d{1,2}(?:[.,]\d)?)\s*%\s*(?:de\s+)?comiss[ãa]o/i);
  if (commMatch?.[1]) {
    const val = Number(commMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 1 && val <= 60) {
      commissionPct = Math.round(val);
    }
  }

  // Extract image URL if pasted
  let imageUrl: string | null = null;
  const imgMatch = clean.match(/https?:\/\/[^\s"'<>]+\.(?:jpg|jpeg|png|webp)(?:\?[^\s"'<>]*)?/i);
  if (imgMatch?.[0] && isSafeImageUrl(imgMatch[0])) {
    imageUrl = imgMatch[0];
  }

  // Extract seller/store name if explicitly labeled
  let sellerName: string | null = null;
  const storeMatch = clean.match(/(?:loja|vendedor|marca|seller)\s*[:\-]\s*([^\n]{2,80})/i);
  if (storeMatch?.[1]) {
    sellerName = storeMatch[1].trim();
  }

  // Pick best product title line (skip pure prices, URLs, short labels like "Ativo", "ID:")
  const titleLine =
    lines.find(
      (l) =>
        l.length >= 6 &&
        l.length <= 180 &&
        !/^https?:\/\//i.test(l) &&
        !/^(?:R\$|BRL)\s*\d/i.test(l) &&
        !/^(?:id|sku|estoque|preço|preco|comiss[ãa]o|status|loja|vendedor)\s*[:\-]/i.test(l)
    ) || null;

  const descriptionLines = lines.filter((l) => l !== titleLine && !/^https?:\/\//i.test(l));
  const description = descriptionLines.join(' · ').slice(0, 600) || null;
  const category = inferCategoryFromText(`${titleLine || ''} ${description || ''}`);

  return {
    name: titleLine,
    priceBrl,
    sellerName,
    category,
    description,
    imageUrl,
    commissionPct,
  };
}
