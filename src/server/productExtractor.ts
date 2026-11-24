import dns from 'dns/promises';
import net from 'net';
import { GoogleGenAI, Type } from '@google/genai';

export interface ExtractedProductVariant {
  optionType: string;
  name: string;
  priceBrl?: number;
  sku?: string;
  stock?: number;
  available?: boolean;
}

export interface ExtractedProductResult {
  sourceProductUrl: string;
  externalProductId?: string;
  name: string;
  brand?: string;
  category: 'Beleza & Skincare' | 'Tech & Eletrônicos' | 'Casa & Utilidades' | 'Moda & Cabelo';
  imageUrl: string;
  galleryImages: string[];
  priceBrl: number;
  originalPriceBrl?: number;
  shortDescription: string;
  detailedDescription: string;
  technicalSpecs: string[];
  variants: ExtractedProductVariant[];
  extractionSource: 'html_ai' | 'url_context_ai';
  extractionNotice?: string;
}

export class ProductExtractionError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ProductExtractionError';
    this.statusCode = statusCode;
  }
}

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 8500;
const MAX_HTML_BYTES = 512 * 1024; // 512 KB

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isPrivateOrDisallowedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrDisallowedIP(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase();
  if (net.isIPv4(cleaned)) {
    return isPrivateOrDisallowedIPv4(cleaned);
  }
  if (net.isIPv6(cleaned)) {
    if (cleaned === '::1' || cleaned === '::') return true;
    // IPv4-mapped IPv6 addresses ::ffff:127.0.0.1
    const v4Match = cleaned.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (v4Match) {
      return isPrivateOrDisallowedIPv4(v4Match[1]);
    }
    // Unique local fc00::/7 (fc.. or fd..) and link-local fe80::/10 (fe8..feb)
    if (
      cleaned.startsWith('fc') ||
      cleaned.startsWith('fd') ||
      cleaned.startsWith('fe8') ||
      cleaned.startsWith('fe9') ||
      cleaned.startsWith('fea') ||
      cleaned.startsWith('feb') ||
      cleaned.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

export async function validateSafePublicUrl(rawUrl: string): Promise<URL> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ProductExtractionError(
      'Link inválido. Informe uma URL completa começando com https:// ou http://.',
      400
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ProductExtractionError(
      'Apenas links públicos http:// ou https:// são permitidos.',
      400
    );
  }

  if (parsed.username || parsed.password) {
    throw new ProductExtractionError('Links com credenciais embutidas não são permitidos.', 400);
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    !host.includes('.')
  ) {
    throw new ProductExtractionError(
      'Informe o link público de uma loja ou marketplace válido.',
      400
    );
  }

  if (net.isIP(host)) {
    if (isPrivateOrDisallowedIP(host)) {
      throw new ProductExtractionError('Endereço de rede interno não permitido.', 400);
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      throw new ProductExtractionError('Não foi possível localizar o domínio informado.', 400);
    }
    for (const rec of records) {
      if (isPrivateOrDisallowedIP(rec.address)) {
        throw new ProductExtractionError('Endereço de rede interno não permitido.', 400);
      }
    }
  } catch (err) {
    if (err instanceof ProductExtractionError) throw err;
    throw new ProductExtractionError(
      'Domínio inacessível ou inválido. Verifique o link do produto e tente novamente.',
      400
    );
  }

  return parsed;
}

async function fetchHtmlSafely(
  initialUrl: URL
): Promise<{ html: string; finalUrl: string; status: number } | null> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const resp = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });
      clearTimeout(timer);

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location || hop === MAX_REDIRECTS) return null;
        const nextUrl = new URL(location, currentUrl);
        currentUrl = await validateSafePublicUrl(nextUrl.toString());
        continue;
      }

      if (!resp.ok) {
        return null;
      }

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (
        contentType &&
        !contentType.includes('text/html') &&
        !contentType.includes('application/xhtml') &&
        !contentType.includes('text/plain')
      ) {
        return null;
      }

      const reader = resp.body?.getReader();
      if (!reader) {
        const text = await resp.text();
        return {
          html: text.slice(0, MAX_HTML_BYTES),
          finalUrl: currentUrl.toString(),
          status: resp.status,
        };
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          const remaining = MAX_HTML_BYTES - total;
          if (remaining <= 0) {
            await reader.cancel();
            break;
          }
          chunks.push(value.byteLength > remaining ? value.slice(0, remaining) : value);
          total += Math.min(value.byteLength, remaining);
          if (total >= MAX_HTML_BYTES) {
            await reader.cancel();
            break;
          }
        }
      }

      const html = Buffer.concat(chunks).toString('utf8');
      return { html, finalUrl: currentUrl.toString(), status: resp.status };
    } catch {
      clearTimeout(timer);
      return null;
    }
  }

  return null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveSafeHttpUrl(candidate: string | undefined, baseUrl: string): string {
  if (!candidate) return '';
  try {
    const u = new URL(candidate.trim(), baseUrl);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString();
    }
    return '';
  } catch {
    return '';
  }
}

interface ScrapedPageSignals {
  title: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogPrice: string;
  jsonLdBlocks: string[];
  bodyExcerpt: string;
}

function extractSignalsFromHtml(html: string, baseUrl: string): ScrapedPageSignals {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : '';

  const getMeta = (attr: string, value: string): string => {
    const regex1 = new RegExp(
      `<meta[^>]+${attr}\\s*=\\s*["']${value}["'][^>]+content\\s*=\\s*["']([^"']*)["'][^>]*>`,
      'i'
    );
    const regex2 = new RegExp(
      `<meta[^>]+content\\s*=\\s*["']([^"']*)["'][^>]+${attr}\\s*=\\s*["']${value}["'][^>]*>`,
      'i'
    );
    const m = html.match(regex1) || html.match(regex2);
    return m ? decodeHtmlEntities(m[1]) : '';
  };

  const metaDescription = getMeta('name', 'description');
  const ogTitle = getMeta('property', 'og:title') || getMeta('name', 'twitter:title');
  const ogDescription =
    getMeta('property', 'og:description') || getMeta('name', 'twitter:description');
  const rawImage =
    getMeta('property', 'og:image') ||
    getMeta('property', 'og:image:secure_url') ||
    getMeta('name', 'twitter:image');
  const ogImage = resolveSafeHttpUrl(rawImage, baseUrl);
  const ogPrice =
    getMeta('property', 'product:price:amount') ||
    getMeta('property', 'og:price:amount') ||
    getMeta('name', 'twitter:data1');

  const jsonLdBlocks: string[] = [];
  const ldRegex = /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRegex.exec(html)) !== null && jsonLdBlocks.length < 6) {
    const block = ldMatch[1].trim();
    if (block.length > 0 && block.length < 30000) {
      jsonLdBlocks.push(block);
    }
  }

  const strippedText = decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).slice(0, 6500);

  return {
    title,
    metaDescription,
    ogTitle,
    ogDescription,
    ogImage,
    ogPrice,
    jsonLdBlocks,
    bodyExcerpt: strippedText,
  };
}

function normalizeCategory(
  raw: string | undefined
): 'Beleza & Skincare' | 'Tech & Eletrônicos' | 'Casa & Utilidades' | 'Moda & Cabelo' {
  const v = (raw || '').toLowerCase();
  if (v.includes('beleza') || v.includes('skin') || v.includes('cosm') || v.includes('perfum')) {
    return 'Beleza & Skincare';
  }
  if (
    v.includes('tech') ||
    v.includes('eletr') ||
    v.includes('fone') ||
    v.includes('smart') ||
    v.includes('gadget')
  ) {
    return 'Tech & Eletrônicos';
  }
  if (v.includes('moda') || v.includes('cabelo') || v.includes('roupa') || v.includes('acess')) {
    return 'Moda & Cabelo';
  }
  return 'Casa & Utilidades';
}

const PRODUCT_EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: {
      type: Type.STRING,
      description:
        'Nome exato do produto conforme anunciado na página. Preserve em inglês caso o título original esteja em inglês. Retorne string vazia se não encontrado.',
    },
    brand: {
      type: Type.STRING,
      description: 'Marca oficial do produto se explícita na página, ou string vazia.',
    },
    externalProductId: {
      type: Type.STRING,
      description: 'Identificador / SKU principal / ID do produto na loja ou URL, se explícito.',
    },
    category: {
      type: Type.STRING,
      description:
        "Uma das categorias exatas: 'Beleza & Skincare', 'Tech & Eletrônicos', 'Casa & Utilidades' ou 'Moda & Cabelo'.",
    },
    imageUrl: {
      type: Type.STRING,
      description:
        'URL pública https:// da imagem principal do produto encontrada na página/metadados, ou string vazia se não houver imagem confirmada.',
    },
    galleryImages: {
      type: Type.ARRAY,
      description: 'Lista de URLs https:// reais de fotos adicionais do produto encontradas na página.',
      items: { type: Type.STRING },
    },
    priceBrl: {
      type: Type.NUMBER,
      description:
        'Preço atual em reais (BRL) como número decimal (ex: 79.9). Se não houver preço explícito, use 0.',
    },
    originalPriceBrl: {
      type: Type.NUMBER,
      description:
        'Preço original / "de" antes do desconto em BRL, se explícito na página; caso contrário use 0.',
    },
    shortDescription: {
      type: Type.STRING,
      description:
        'Descrição comercial curta e fiel em português do Brasil (1 a 2 frases) baseada apenas nos dados da página. Não invente dados.',
    },
    detailedDescription: {
      type: Type.STRING,
      description:
        'Descrição detalhada completa em português do Brasil com especificações, materiais, modo de uso e conteúdo da embalagem extraídos da página. Não invente informações ausentes.',
    },
    technicalSpecs: {
      type: Type.ARRAY,
      description: 'Lista de características técnicas reais (ex: "Material: Aço inox 304", "Volume: 750ml").',
      items: { type: Type.STRING },
    },
    variants: {
      type: Type.ARRAY,
      description:
        'Lista de variantes reais encontradas na página (cores, tamanhos, volumes, voltagem, modelos ou kits). Retorne array vazio se não houver.',
      items: {
        type: Type.OBJECT,
        properties: {
          optionType: {
            type: Type.STRING,
            description: 'Tipo da variação (ex: Cor, Tamanho, Volume, Voltagem, Modelo).',
          },
          name: {
            type: Type.STRING,
            description: 'Nome da opção (ex: Preto Fosco, 750ml, 110V, Kit 2 Unidades).',
          },
          priceBrl: {
            type: Type.NUMBER,
            description: 'Preço específico da variante em BRL (use 0 se igual ao preço base ou não informado).',
          },
          sku: {
            type: Type.STRING,
            description: 'SKU ou código da variante se disponível.',
          },
          stock: {
            type: Type.NUMBER,
            description: 'Estoque disponível da variante se explícito, ou -1 se não informado.',
          },
          available: {
            type: Type.BOOLEAN,
            description: 'True se disponível em estoque.',
          },
        },
        required: ['optionType', 'name'],
      },
    },
    confidenceNote: {
      type: Type.STRING,
      description:
        'Observação curta em português indicando quais campos não estavam explícitos na página e precisam de revisão manual do lojista.',
    },
  },
  required: [
    'name',
    'category',
    'imageUrl',
    'priceBrl',
    'shortDescription',
    'detailedDescription',
    'variants',
  ],
};

interface RawGeminiProduct {
  name?: string;
  brand?: string;
  externalProductId?: string;
  category?: string;
  imageUrl?: string;
  galleryImages?: string[];
  priceBrl?: number;
  originalPriceBrl?: number;
  shortDescription?: string;
  detailedDescription?: string;
  technicalSpecs?: string[];
  variants?: Array<{
    optionType?: string;
    name?: string;
    priceBrl?: number;
    sku?: string;
    stock?: number;
    available?: boolean;
  }>;
  confidenceNote?: string;
}

function inferProductIdFromUrl(urlStr: string): string | undefined {
  try {
    const u = new URL(urlStr);
    const paramId =
      u.searchParams.get('product_id') ||
      u.searchParams.get('item_id') ||
      u.searchParams.get('id') ||
      u.searchParams.get('sku');
    if (paramId && paramId.trim().length >= 3) return paramId.trim().slice(0, 64);
    const segments = u.pathname.split('/').filter(Boolean);
    const lastNumeric = [...segments].reverse().find((s) => /\d{5,}/.test(s));
    if (lastNumeric) return lastNumeric.slice(0, 64);
    const lastSeg = segments[segments.length - 1];
    if (lastSeg && lastSeg.length >= 3) return lastSeg.slice(0, 64);
    return undefined;
  } catch {
    return undefined;
  }
}

const EXTRACTION_CACHE_TTL_MS = 30 * 60 * 1000;
const EXTRACTION_CACHE_MAX = 200;
const extractionCache = new Map<string, { expiresAt: number; result: ExtractedProductResult }>();

function normalizeCacheKey(u: URL): string {
  const host = u.hostname.toLowerCase();
  const path = u.pathname.replace(/\/+$/, '');
  const idParam = u.searchParams.get('product_id') || u.searchParams.get('item_id') || u.searchParams.get('id') || '';
  return `${host}${path}${idParam ? `?id=${idParam}` : ''}`;
}

export async function extractProductFromUrl(rawUrl: string): Promise<ExtractedProductResult> {
  const validUrl = await validateSafePublicUrl(rawUrl);
  const cacheKey = normalizeCacheKey(validUrl);
  const cached = extractionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.result,
      extractionNotice: cached.result.extractionNotice
        ? `${cached.result.extractionNotice} (Resultado recuperado do cache recente.)`
        : 'Dados recuperados do cache recente para evitar nova consulta à IA.',
    };
  }

  const ai = getGenAIClient();
  if (!ai) {
    throw new ProductExtractionError(
      'A chave GEMINI_API_KEY não está configurada no servidor para executar a extração automática com IA.',
      503
    );
  }

  const fetched = await fetchHtmlSafely(validUrl);
  const hasUsefulHtml =
    fetched !== null &&
    (fetched.html.length > 500 ||
      fetched.html.includes('og:title') ||
      fetched.html.includes('application/ld+json'));

  let rawJsonText = '';
  let fallbackOgImage = '';
  let extractionSource: 'html_ai' | 'url_context_ai' = 'html_ai';
  let defaultNotice: string | undefined;

  if (hasUsefulHtml && fetched) {
    const signals = extractSignalsFromHtml(fetched.html, fetched.finalUrl);
    fallbackOgImage = signals.ogImage;

    const prompt = `Você é um extrator estruturado de catálogo de e-commerce para lojistas do TikTok Shop na plataforma Mansory Co.
Extraia os dados reais do produto a partir dos metadados e conteúdo HTML capturados da página abaixo.

REGRAS OBRIGATÓRIAS:
1. Preserve o nome do produto exatamente como anunciado (NÃO traduza nomes de produtos ou marcas em inglês).
2. Escreva "shortDescription" e "detailedDescription" em português do Brasil claro, objetivo e fiel aos dados da página (sem inventar benefícios médicos).
3. Extraia o preço real em BRL (número decimal). Se não houver preço visível, retorne 0.
4. Extraia TODAS as variantes encontradas (cores, tamanhos, volumes, modelos, voltagem, kits) a partir do JSON-LD e do texto da página. Se não houver variantes explícitas, retorne array vazio [].
5. Para "imageUrl", priorize a URL de imagem principal encontrada em og:image ou JSON-LD (somente URLs https:// reais encontradas nos dados).

URL FINAL: ${fetched.finalUrl}
TITLE: ${signals.title || 'Não informado'}
OG:TITLE: ${signals.ogTitle || 'Não informado'}
META DESCRIPTION: ${signals.metaDescription || 'Não informado'}
OG:DESCRIPTION: ${signals.ogDescription || 'Não informado'}
OG:IMAGE: ${signals.ogImage || 'Não informado'}
OG:PRICE: ${signals.ogPrice || 'Não informado'}

JSON-LD ENCONTRADO:
${signals.jsonLdBlocks.length > 0 ? signals.jsonLdBlocks.join('\n---\n').slice(0, 12000) : 'Nenhum'}

TRECHO DO CONTEÚDO DA PÁGINA:
${signals.bodyExcerpt || 'Vazio'}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: PRODUCT_EXTRACTION_SCHEMA,
        },
      });
      rawJsonText = (response.text ?? '').trim();
    } catch (err) {
      console.error('Gemini HTML extraction error:', err);
      throw new ProductExtractionError(
        'Não foi possível processar os dados do produto com a IA no momento. Tente novamente em instantes.',
        502
      );
    }
  } else {
    // Target site blocked direct fetch (e.g. Cloudflare / anti-bot / JS-only marketplace).
    // Use Gemini built-in URL Context tool first, then structure into JSON.
    extractionSource = 'url_context_ai';
    defaultNotice =
      'O site de origem restringiu leitura direta de HTML; a IA analisou a página via URL Context. Revise foto, preço e variantes antes de salvar.';

    try {
      const contextResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Acesse e analise a página de produto em ${validUrl.toString()}.
Liste com precisão todos os detalhes encontrados na página:
- Nome exato do produto (mantenha em inglês se o anúncio original estiver em inglês)
- Categoria comercial
- URL da foto principal do produto (se visível)
- Preço atual em R$
- Descrição curta
- Descrição detalhada completa (especificações, materiais, modo de uso, conteúdo da embalagem)
- Todas as variantes disponíveis (cores, tamanhos, volumes, voltagens, modelos e preços por variante, se houver)
Se o site bloquear o acesso completo, informe claramente o que conseguiu ler da página ou da URL.`,
        config: {
          tools: [{ urlContext: {} }],
        },
      });

      const contextNotes = (contextResp.text ?? '').trim();

      const structuredResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Com base na análise da página ${validUrl.toString()} abaixo, preencha o JSON estruturado do produto.
NÃO invente preços ou URLs de imagem falsas; se o preço não foi localizado, use 0, e se a imagem não foi localizada, retorne string vazia "".
Preserve o nome do produto conforme original (não traduza nomes em inglês).

ANÁLISE OBTIDA DA PÁGINA:
${contextNotes || `URL informada: ${validUrl.toString()}`}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: PRODUCT_EXTRACTION_SCHEMA,
        },
      });

      rawJsonText = (structuredResp.text ?? '').trim();
    } catch (err) {
      console.error('Gemini URL context extraction error:', err);
      throw new ProductExtractionError(
        'O site de origem bloqueou a leitura automática e a consulta por IA falhou. Verifique se o link é público e tente novamente.',
        502
      );
    }
  }

  let parsed: RawGeminiProduct;
  try {
    parsed = JSON.parse(rawJsonText) as RawGeminiProduct;
  } catch {
    throw new ProductExtractionError(
      'A IA retornou um formato inesperado ao extrair o produto. Tente novamente.',
      502
    );
  }

  const finalBaseUrl = fetched?.finalUrl || validUrl.toString();
  const safeExtractedImg =
    resolveSafeHttpUrl(parsed.imageUrl, finalBaseUrl) || fallbackOgImage || '';

  const safeGallery = Array.from(
    new Set(
      [
        safeExtractedImg,
        ...(Array.isArray(parsed.galleryImages)
          ? parsed.galleryImages.map((img) => resolveSafeHttpUrl(img, finalBaseUrl))
          : []),
      ].filter(Boolean)
    )
  ).slice(0, 8);

  const cleanVariants: ExtractedProductVariant[] = Array.isArray(parsed.variants)
    ? parsed.variants
        .filter((v) => v && String(v.name || '').trim().length > 0)
        .slice(0, 25)
        .map((v) => ({
          optionType: String(v.optionType || 'Opção').trim().slice(0, 40),
          name: String(v.name || '').trim().slice(0, 80),
          priceBrl:
            typeof v.priceBrl === 'number' && Number.isFinite(v.priceBrl) && v.priceBrl > 0
              ? Number(v.priceBrl.toFixed(2))
              : undefined,
          sku: v.sku ? String(v.sku).trim().slice(0, 40) : undefined,
          stock:
            typeof v.stock === 'number' && Number.isFinite(v.stock) && v.stock >= 0
              ? Math.round(v.stock)
              : undefined,
          available: v.available !== false,
        }))
    : [];

  const cleanSpecs = Array.isArray(parsed.technicalSpecs)
    ? parsed.technicalSpecs
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .slice(0, 15)
    : [];

  const priceNum =
    typeof parsed.priceBrl === 'number' && Number.isFinite(parsed.priceBrl) && parsed.priceBrl > 0
      ? Number(parsed.priceBrl.toFixed(2))
      : 0;

  const originalPriceNum =
    typeof parsed.originalPriceBrl === 'number' &&
    Number.isFinite(parsed.originalPriceBrl) &&
    parsed.originalPriceBrl > 0
      ? Number(parsed.originalPriceBrl.toFixed(2))
      : undefined;

  const combinedNotice = [defaultNotice, parsed.confidenceNote?.trim()]
    .filter(Boolean)
    .join(' ');

  const finalResult: ExtractedProductResult = {
    sourceProductUrl: finalBaseUrl,
    externalProductId:
      String(parsed.externalProductId || '').trim().slice(0, 64) ||
      inferProductIdFromUrl(finalBaseUrl),
    name: String(parsed.name || '').trim(),
    brand: String(parsed.brand || '').trim() || undefined,
    category: normalizeCategory(parsed.category),
    imageUrl: safeExtractedImg,
    galleryImages: safeGallery,
    priceBrl: priceNum,
    originalPriceBrl: originalPriceNum,
    shortDescription: String(parsed.shortDescription || '').trim(),
    detailedDescription: String(parsed.detailedDescription || '').trim(),
    technicalSpecs: cleanSpecs,
    variants: cleanVariants,
    extractionSource,
    extractionNotice: combinedNotice || undefined,
  };

  if (extractionCache.size >= EXTRACTION_CACHE_MAX) {
    const oldestKey = extractionCache.keys().next().value;
    if (oldestKey) extractionCache.delete(oldestKey);
  }
  extractionCache.set(cacheKey, {
    expiresAt: Date.now() + EXTRACTION_CACHE_TTL_MS,
    result: finalResult,
  });

  return finalResult;
}
