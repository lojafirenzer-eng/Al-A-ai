/**
 * Parser e validador de importação em lote de produtos da loja via arquivo (CSV, TSV ou JSON).
 * Os produtos importados entram inicialmente ocultos na loja (active: false / awaitingCampaign: true)
 * e só ficam disponíveis para os criadores após o lojista criar uma campanha vinculada.
 */

export interface ImportedProductDraft {
  name: string;
  category: string;
  priceBrl: number;
  tiktokUrl: string;
  imageUrl?: string;
  description?: string;
  baseCommissionPct: number;
  elevatedCommissionPct: number;
  samplesAvailable: number;
  dailyLimit: number;
  targetValidVideos: number;
  minScoreRequired: number;
  acceptsAiVideos: boolean;
  acceptsLives: boolean;
}

export interface ProductFileParseResult {
  items: ImportedProductDraft[];
  skipped: number;
  errors: string[];
}

const VALID_CATEGORIES = new Set([
  'Beleza & Skincare',
  'Casa & Cozinha',
  'Fitness & Hidratação',
  'Tech & Áudio',
  'Moda & Acessórios',
  'Saúde & Bem-estar',
  'Pet & Utilidades',
]);

function normalizeCategory(raw: string): string {
  const clean = (raw || '').trim();
  if (VALID_CATEGORIES.has(clean)) return clean;
  const lower = clean.toLowerCase();
  if (lower.includes('beleza') || lower.includes('skin') || lower.includes('cosm')) return 'Beleza & Skincare';
  if (lower.includes('casa') || lower.includes('cozinha') || lower.includes('lar')) return 'Casa & Cozinha';
  if (lower.includes('fit') || lower.includes('saud') || lower.includes('suplem')) return 'Fitness & Hidratação';
  if (lower.includes('tech') || lower.includes('audio') || lower.includes('eletr')) return 'Tech & Áudio';
  if (lower.includes('moda') || lower.includes('roupa') || lower.includes('acess')) return 'Moda & Acessórios';
  if (lower.includes('pet')) return 'Pet & Utilidades';
  return 'Beleza & Skincare';
}

function parseNumber(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[R$\s%]/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function parseBool(raw: unknown, fallback = true): boolean {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return fallback;
  return !['nao', 'não', 'false', '0', 'no', 'n'].includes(s);
}

function splitCsvLine(line: string, sep: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function mapRawRecord(rec: Record<string, unknown>, storeDefaultComm = 12): ImportedProductDraft | null {
  const get = (...keys: string[]): string => {
    for (const k of keys) {
      for (const [rk, rv] of Object.entries(rec)) {
        if (rk.trim().toLowerCase() === k.toLowerCase() && rv != null && String(rv).trim() !== '') {
          return String(rv).trim();
        }
      }
    }
    return '';
  };

  const name = get('nome', 'name', 'produto', 'product', 'titulo', 'title');
  if (name.length < 2) return null;

  const rawUrl = get('link', 'url', 'tiktok_url', 'tiktokshopurl', 'link_afiliado', 'affiliate_link', 'link_produto');
  const tiktokUrl = rawUrl.startsWith('http')
    ? rawUrl
    : `https://www.tiktok.com/view/product/${Date.now().toString().slice(-10)}`;

  const category = normalizeCategory(get('categoria', 'category', 'nicho'));
  const priceBrl = parseNumber(get('preco', 'preço', 'price', 'price_brl', 'valor'), 79.9);
  const baseCommissionPct = Math.max(1, Math.min(60, parseNumber(get('comissao', 'comissão', 'comissao_base', 'base_commission_pct', 'commission'), storeDefaultComm)));
  const elevatedCommissionPct = Math.max(
    baseCommissionPct,
    Math.min(60, parseNumber(get('comissao_meta', 'elevated_commission_pct', 'comissao_elevada'), Math.min(40, baseCommissionPct + 5)))
  );
  const samplesAvailable = Math.max(0, Math.round(parseNumber(get('amostras', 'samples', 'samples_available', 'estoque_amostras'), 10)));
  const dailyLimit = Math.max(1, Math.min(50, Math.round(parseNumber(get('limite_diario', 'daily_limit'), 3))));
  const targetValidVideos = Math.max(1, Math.min(500, Math.round(parseNumber(get('meta_videos', 'target_valid_videos'), 15))));
  const minScoreRequired = Math.max(0, Math.min(1000, Math.round(parseNumber(get('pontuacao_minima', 'min_score', 'min_score_required'), 0))));
  const imageUrl = get('imagem', 'image', 'image_url', 'foto', 'capa');
  const description = get('descricao', 'descrição', 'description', 'detalhes', 'regras');
  const acceptsAiVideos = parseBool(get('aceita_ia', 'accepts_ai', 'accepts_ai_videos'), true);
  const acceptsLives = parseBool(get('aceita_live', 'aceita_lives', 'accepts_lives'), true);

  return {
    name: name.slice(0, 180),
    category,
    priceBrl,
    tiktokUrl: tiktokUrl.slice(0, 600),
    imageUrl: imageUrl ? imageUrl.slice(0, 600) : undefined,
    description: description ? description.slice(0, 800) : undefined,
    baseCommissionPct,
    elevatedCommissionPct,
    samplesAvailable,
    dailyLimit,
    targetValidVideos,
    minScoreRequired,
    acceptsAiVideos,
    acceptsLives,
  };
}

export function parseProductImportFile(content: string, fileName: string, storeDefaultComm = 12): ProductFileParseResult {
  const trimmed = content.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { items: [], skipped: 0, errors: ['O arquivo enviado está vazio.'] };
  }

  const lowerName = fileName.toLowerCase();
  const items: ImportedProductDraft[] = [];
  let skipped = 0;
  const errors: string[] = [];

  if (lowerName.endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as Record<string, unknown>).products)
        ? ((parsed as Record<string, unknown>).products as unknown[])
        : Array.isArray((parsed as Record<string, unknown>).produtos)
        ? ((parsed as Record<string, unknown>).produtos as unknown[])
        : [];
      for (const entry of list.slice(0, 500)) {
        if (!entry || typeof entry !== 'object') {
          skipped++;
          continue;
        }
        const mapped = mapRawRecord(entry as Record<string, unknown>, storeDefaultComm);
        if (mapped) items.push(mapped);
        else skipped++;
      }
      if (items.length === 0) {
        errors.push('Nenhum produto válido encontrado no JSON. Informe ao menos o campo "nome".');
      }
      return { items, skipped, errors };
    } catch {
      errors.push('Arquivo JSON inválido. Verifique a formatação e tente novamente.');
      return { items: [], skipped: 0, errors };
    }
  }

  // CSV / TSV / TXT table
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      items: [],
      skipped: 0,
      errors: ['O arquivo CSV precisa ter uma linha de cabeçalho e pelo menos uma linha de produto.'],
    };
  }

  const headerLine = lines[0];
  const sep = headerLine.split(';').length > headerLine.split(',').length ? ';' : ',';
  const headers = splitCsvLine(headerLine, sep);

  for (let i = 1; i < Math.min(lines.length, 501); i++) {
    const cols = splitCsvLine(lines[i], sep);
    const rec: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      rec[h] = cols[idx] ?? '';
    });
    const mapped = mapRawRecord(rec, storeDefaultComm);
    if (mapped) items.push(mapped);
    else skipped++;
  }

  if (items.length === 0) {
    errors.push('Nenhuma linha válida encontrada. Verifique se existe a coluna "nome" (ou "produto").');
  }

  return { items, skipped, errors };
}

export function generateSampleProductsCsv(): string {
  const header = 'nome;categoria;preco;comissao_base;comissao_meta;amostras;pontuacao_minima;link_produto;descricao';
  const rows = [
    'Sérum Vitamina C 15% + Ácido Hialurônico;Beleza & Skincare;79,90;12;18;20;0;https://www.tiktok.com/view/product/1737775416995710283;Sérum antioxidante toque seco de alta conversão',
    'Fone Bluetooth ANC Pro -38dB;Tech & Áudio;149,90;10;15;15;400;https://www.tiktok.com/view/product/1737775416995710284;Cancelamento ativo de ruído com 36h de bateria',
    'Garrafa Térmica Inox 750ml;Fitness & Hidratação;89,90;12;16;25;0;https://www.tiktok.com/view/product/1737775416995710285;Parede dupla a vácuo 24h gelado',
  ];
  return '\uFEFF' + [header, ...rows].join('\r\n');
}
