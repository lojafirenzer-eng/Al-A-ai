/**
 * "Remodelar" a top-selling TikTok Shop video into a new script (Claude, server only),
 * plus the official TikTok oEmbed preview (thumbnail) for a video ID.
 * No database here: identity comes from the verified Supabase token in publicApi.ts.
 * Relative imports use `.js` on purpose (Vercel Function), see publicApi.ts.
 */
import { jsonOutputConfig, readJsonAnswer } from './claudeJson.js';

const VIDEO_ID = /^\d{15,22}$/;

export interface RemixInput {
  videoId: string;
  title: string;
  period: '7d' | '28d';
  gmvBrl: number | null;
  orders: number | null;
  views: number | null;
  ctr: number | null;
  conversionRate: number | null;
}

export interface RemixScene {
  time: string;
  show: string;
  say: string;
}

export interface Remix {
  whatWorked: string[];
  hook: string;
  scenes: RemixScene[];
  cta: string;
  caption: string;
}

const nonNeg = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
const cut = (v: unknown, n: number): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function validateRemixInput(body: unknown): { ok: true; value: RemixInput } | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const videoId = String(b.videoId ?? '');
  if (!VIDEO_ID.test(videoId)) return { ok: false, error: 'Vídeo inválido.' };
  return {
    ok: true,
    value: {
      videoId,
      title: cut(b.title, 120),
      period: b.period === '7d' ? '7d' : '28d',
      gmvBrl: nonNeg(b.gmvBrl),
      orders: nonNeg(b.orders),
      views: nonNeg(b.views),
      ctr: nonNeg(b.ctr),
      conversionRate: nonNeg(b.conversionRate),
    },
  };
}

const REMIX_SCHEMA = {
  type: 'object',
  properties: {
    o_que_funcionou: { type: 'array', items: { type: 'string' } },
    gancho: { type: 'string' },
    cenas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { tempo: { type: 'string' }, mostrar: { type: 'string' }, falar: { type: 'string' } },
        required: ['tempo', 'mostrar', 'falar'],
      },
    },
    chamada: { type: 'string' },
    legenda: { type: 'string' },
  },
  required: ['o_que_funcionou', 'gancho', 'cenas', 'chamada', 'legenda'],
};

const SYSTEM = [
  'Você é roteirista de vídeos curtos de venda para o TikTok Shop Brasil.',
  'Recebe as métricas reais de um vídeo que vendeu bem e escreve um roteiro NOVO, original, inspirado no que funcionou.',
  'Não copie falas nem invente números, depoimentos ou promessas de saúde. Não cite marcas de terceiros.',
  'Em "o_que_funcionou", explique em frases curtas o que as métricas sugerem (ex.: CTR alto = gancho forte; conversão alta = oferta clara). Diga quando for hipótese.',
  'Roteiro vertical 9:16 de 20 a 40 segundos, em português do Brasil, linguagem natural de criador.',
].join(' ');

const fmt = (v: number | null, suffix = '') => (v == null ? 'não informado' : `${v}${suffix}`);

export function buildRemixRequest(input: RemixInput, model: string) {
  const pct = (v: number | null) => (v == null ? 'não informado' : `${(v * 100).toFixed(2)}%`);
  const user = [
    `Vídeo do TikTok Shop (ID ${input.videoId}), período ${input.period === '7d' ? 'últimos 7 dias' : 'últimos 28 dias'}.`,
    `Título/descrição: ${input.title || 'não informado'}`,
    `GMV: R$ ${fmt(input.gmvBrl)} · Pedidos: ${fmt(input.orders)} · Visualizações: ${fmt(input.views)}`,
    `CTR: ${pct(input.ctr)} · Conversão: ${pct(input.conversionRate)}`,
    'Escreva o roteiro novo.',
  ].join('\n');
  return {
    model,
    max_tokens: 1500,
    system: SYSTEM,
    messages: [{ role: 'user', content: user }],
    output_config: jsonOutputConfig(REMIX_SCHEMA),
  };
}

export function normalizeRemix(a: Record<string, unknown>): Remix | null {
  const list = Array.isArray(a.o_que_funcionou) ? a.o_que_funcionou : [];
  const whatWorked = list.map((x) => cut(x, 240)).filter(Boolean).slice(0, 6);
  const rawScenes = Array.isArray(a.cenas) ? a.cenas : [];
  const scenes = rawScenes
    .map((s) => (s && typeof s === 'object' ? (s as Record<string, unknown>) : {}))
    .map((s) => ({ time: cut(s.tempo, 20), show: cut(s.mostrar, 300), say: cut(s.falar, 300) }))
    .filter((s) => s.show || s.say)
    .slice(0, 10);
  const hook = cut(a.gancho, 200);
  if (!hook || scenes.length === 0) return null;
  return { whatWorked, hook, scenes, cta: cut(a.chamada, 200), caption: cut(a.legenda, 300) };
}

export async function remixWithClaude(
  input: RemixInput,
  opts: { apiKey: string; model: string; fetchImpl?: typeof fetch }
): Promise<{ remix: Remix; model: string }> {
  if (!opts.apiKey) throw new Error('ANTHROPIC_API_KEY não configurada');
  const doFetch = opts.fetchImpl || fetch;
  const res = await doFetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': opts.apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify(buildRemixRequest(input, opts.model)),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !body) throw new Error(`Claude indisponível: HTTP ${res.status}`);
  const answer = readJsonAnswer(body);
  const remix = answer ? normalizeRemix(answer) : null;
  if (!remix) throw new Error('roteiro inválido');
  return { remix, model: typeof body.model === 'string' ? body.model : opts.model };
}

// ---------------------------------------------------------------------------
// Preview (first frame) via the official TikTok oEmbed endpoint.
// ---------------------------------------------------------------------------

/** oEmbed URL for a numeric video ID, or null. Never builds a URL from free text (no SSRF). PURE. */
export function oembedUrlFor(videoId: string): string | null {
  if (!VIDEO_ID.test(videoId)) return null;
  return `https://www.tiktok.com/oembed?url=${encodeURIComponent(`https://www.tiktok.com/@_/video/${videoId}`)}`;
}

const TIKTOK_IMAGE_HOST = /(^|\.)(tiktokcdn(-[a-z]+)?\.com|tiktokcdn\.com|ibyteimg\.com|byteimg\.com|muscdn\.com)$/i;
const TIKTOK_PROFILE = /^https:\/\/www\.tiktok\.com\/@[A-Za-z0-9._-]{1,40}$/;

function safeHttps(url: unknown, hostRx: RegExp): string | null {
  try {
    const u = new URL(String(url ?? ''));
    return u.protocol === 'https:' && hostRx.test(u.hostname) ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parseOEmbed(json: unknown): { thumbnailUrl: string | null; authorName: string; authorUrl: string | null; title: string } {
  const j = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
  const authorUrl = typeof j.author_url === 'string' && TIKTOK_PROFILE.test(j.author_url) ? j.author_url : null;
  return {
    thumbnailUrl: safeHttps(j.thumbnail_url, TIKTOK_IMAGE_HOST),
    authorName: cut(j.author_name, 80),
    authorUrl,
    title: cut(j.title, 150),
  };
}

export async function fetchTikTokPreview(videoId: string, fetchImpl: typeof fetch = fetch) {
  const url = oembedUrlFor(videoId);
  if (!url) throw new Error('Vídeo inválido.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetchImpl(url, { signal: ctrl.signal, redirect: 'error' });
    if (!res.ok) return parseOEmbed({});
    return parseOEmbed(await res.json().catch(() => ({})));
  } finally {
    clearTimeout(timer);
  }
}
