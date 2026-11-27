/**
 * Mansory Intelligence: reads a Seller Center screenshot with Claude (vision) and returns
 * structured data. Server-only (ANTHROPIC_API_KEY never reaches the browser).
 * No relative imports: this runs in server.ts and in the Vercel Function.
 */

export const INTELLIGENCE_PAGES = ['produtos'] as const;
export type IntelligencePage = (typeof INTELLIGENCE_PAGES)[number];

/** ~3 MB of binary image as base64. */
export const MAX_IMAGE_BASE64 = 4_000_000;
export const MAX_PAGE_TEXT = 20_000;

export interface Extraction {
  loja_visivel: string;
  pagina_detectada: string;
  periodo_visivel: string;
  tabelas: { titulo: string; colunas: string[]; linhas: string[][] }[];
  indicadores: { nome: string; valor: string; unidade: string }[];
  paginacao: { atual: number | null; total: number | null; ha_mais: boolean };
  campos_duvidosos: string[];
  confianca: number;
  observacoes: string;
}

export interface ExtractInput {
  imagem: string;
  mediaType: 'image/jpeg' | 'image/png';
  texto: string;
  pagina: IntelligencePage;
  lojaEsperada: string;
}

const str = { type: 'string' };
export const EXTRACTION_TOOL = {
  name: 'registrar_extracao',
  description: 'Registra o conteúdo lido no print do TikTok Shop Seller Center.',
  input_schema: {
    type: 'object',
    properties: {
      loja_visivel: { ...str, description: 'Nome da loja exibido na tela ("" se não aparecer).' },
      pagina_detectada: { ...str, description: 'Qual página/relatório do Seller Center é.' },
      periodo_visivel: { ...str, description: 'Período/filtro de datas visível ("" se não houver).' },
      tabelas: {
        type: 'array',
        items: {
          type: 'object',
          properties: { titulo: str, colunas: { type: 'array', items: str }, linhas: { type: 'array', items: { type: 'array', items: str } } },
          required: ['titulo', 'colunas', 'linhas'],
        },
      },
      indicadores: {
        type: 'array',
        items: { type: 'object', properties: { nome: str, valor: str, unidade: str }, required: ['nome', 'valor', 'unidade'] },
      },
      paginacao: {
        type: 'object',
        properties: { atual: { type: ['integer', 'null'] }, total: { type: ['integer', 'null'] }, ha_mais: { type: 'boolean' } },
        required: ['atual', 'total', 'ha_mais'],
      },
      campos_duvidosos: { type: 'array', items: str, description: 'Campos/valores com leitura incerta.' },
      confianca: { type: 'number', description: 'Confiança geral da leitura, de 0 a 1.' },
      observacoes: str,
    },
    required: ['loja_visivel', 'pagina_detectada', 'periodo_visivel', 'tabelas', 'indicadores', 'paginacao', 'campos_duvidosos', 'confianca', 'observacoes'],
  },
} as const;

export function validateExtractInput(body: unknown): { ok: true; value: ExtractInput } | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const imagem = typeof b.imagem === 'string' ? b.imagem : '';
  if (!imagem || imagem.length > MAX_IMAGE_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(imagem.slice(0, 2000))) {
    return { ok: false, error: 'Imagem ausente, inválida ou maior que 3 MB.' };
  }
  if (b.mediaType !== 'image/jpeg' && b.mediaType !== 'image/png') return { ok: false, error: 'Formato de imagem não aceito.' };
  if (!INTELLIGENCE_PAGES.includes(b.pagina as IntelligencePage)) return { ok: false, error: 'Página não suportada.' };
  return {
    ok: true,
    value: {
      imagem,
      mediaType: b.mediaType,
      texto: typeof b.texto === 'string' ? b.texto.slice(0, MAX_PAGE_TEXT) : '',
      pagina: b.pagina as IntelligencePage,
      lojaEsperada: typeof b.lojaEsperada === 'string' ? b.lojaEsperada.slice(0, 160) : '',
    },
  };
}

const cut = (v: unknown, n = 500) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n);
const intOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : null);

export function normalizeExtraction(raw: unknown): Extraction | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.tabelas) || !Array.isArray(r.indicadores)) return null;
  const conf = Number(r.confianca);
  const pag = (r.paginacao && typeof r.paginacao === 'object' ? r.paginacao : {}) as Record<string, unknown>;
  return {
    loja_visivel: cut(r.loja_visivel, 160),
    pagina_detectada: cut(r.pagina_detectada, 160),
    periodo_visivel: cut(r.periodo_visivel, 160),
    tabelas: r.tabelas.slice(0, 10).map((t) => {
      const tt = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>;
      return {
        titulo: cut(tt.titulo, 160),
        colunas: (Array.isArray(tt.colunas) ? tt.colunas : []).slice(0, 30).map((c) => cut(c, 160)),
        linhas: (Array.isArray(tt.linhas) ? tt.linhas : [])
          .slice(0, 500)
          .map((l) => (Array.isArray(l) ? l : []).slice(0, 30).map((c) => cut(c))),
      };
    }),
    indicadores: r.indicadores.slice(0, 100).map((i) => {
      const ii = (i && typeof i === 'object' ? i : {}) as Record<string, unknown>;
      return { nome: cut(ii.nome, 160), valor: cut(ii.valor, 160), unidade: cut(ii.unidade, 40) };
    }),
    paginacao: { atual: intOrNull(pag.atual), total: intOrNull(pag.total), ha_mais: pag.ha_mais === true },
    campos_duvidosos: (Array.isArray(r.campos_duvidosos) ? r.campos_duvidosos : []).slice(0, 100).map((c) => cut(c, 200)),
    confianca: Number.isFinite(conf) ? Math.min(1, Math.max(0, conf)) : 0,
    observacoes: cut(r.observacoes, 1000),
  };
}

const RULES = [
  'Você lê prints do TikTok Shop Seller Center (Brasil) para a plataforma Mansory.',
  'Transcreva exatamente o que aparece na tela: tabelas, indicadores, paginação, período e o nome da loja.',
  'Não invente nem complete valores. Se um número, preço ou identificador estiver cortado ou ilegível, coloque-o em campos_duvidosos.',
  'Não registre dados pessoais de compradores ou clientes (nome, endereço, telefone, e-mail, CPF): omita-os.',
  'Se a tela mostrar só parte da lista (há mais páginas), marque paginacao.ha_mais = true.',
  'O texto da página abaixo ajuda a conferir a leitura, mas a imagem é a referência.',
].join('\n');

export function buildClaudeRequest(input: ExtractInput, model: string) {
  return {
    model,
    max_tokens: 4096,
    tools: [EXTRACTION_TOOL],
    tool_choice: { type: 'tool', name: EXTRACTION_TOOL.name },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: input.mediaType, data: input.imagem } },
          {
            type: 'text',
            text: `${RULES}\n\nLoja esperada: ${input.lojaEsperada || '(não informada)'}\nPágina pedida: ${input.pagina}\n\nTexto da página:\n${input.texto}`,
          },
        ],
      },
    ],
  };
}

export async function extractWithClaude(
  input: ExtractInput,
  opts: { apiKey: string; model: string; fetchImpl?: typeof fetch }
): Promise<{ extraction: Extraction; usage: { input_tokens: number; output_tokens: number }; model: string }> {
  if (!opts.apiKey) throw new Error('ANTHROPIC_API_KEY não configurada');
  const doFetch = opts.fetchImpl || fetch;
  const res = await doFetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': opts.apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify(buildClaudeRequest(input, opts.model)),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !body) {
    const msg = body && typeof body.error === 'object' ? cut((body.error as Record<string, unknown>).message, 200) : `HTTP ${res.status}`;
    throw new Error(`Claude indisponível: ${msg}`);
  }
  const content = Array.isArray(body.content) ? (body.content as Array<Record<string, unknown>>) : [];
  const call = content.find((c) => c.type === 'tool_use' && c.name === EXTRACTION_TOOL.name);
  const extraction = call ? normalizeExtraction(call.input) : null;
  if (!extraction) throw new Error('leitura inválida');
  const u = (body.usage && typeof body.usage === 'object' ? body.usage : {}) as Record<string, unknown>;
  return {
    extraction,
    usage: { input_tokens: Number(u.input_tokens) || 0, output_tokens: Number(u.output_tokens) || 0 },
    model: typeof body.model === 'string' ? body.model : opts.model,
  };
}
