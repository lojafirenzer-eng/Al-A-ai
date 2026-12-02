/**
 * Stateless API endpoints (no database). Shared by:
 *  - the local/long-running Express server (server.ts → routes.ts), and
 *  - the Vercel Function (api/index.ts).
 *
 * IMPORTANT: relative imports in this file use the `.js` extension on purpose.
 * Vercel compiles each TypeScript file to JavaScript and resolves `.js`
 * specifiers at runtime; tsx/tsc map `.js` back to the `.ts` sources locally.
 * Do NOT import db.ts (SQLite) or anything that touches the filesystem here.
 */
import express from 'express';
import { generateCreativeAngle } from './ai.js';
import { requireAdmin, requireUser } from './supabaseAuth.js';
import { rateLimit } from './security.js';
import { extractWithClaude, validateExtractInput } from './intelligence.js';
import { decideNextAction, validateActInput } from './publication.js';
import { inspectTikTokShopLink, parsePastedSellerCenterText } from './tiktokShop.js';
import { fetchTikTokPreview, remixWithClaude, validateRemixInput } from './creatorScript.js';

export const publicApiRouter = express.Router();

const limitAi = rateLimit({ name: 'ai', windowMs: 60 * 60 * 1000, max: 30 });
const limitFetch = rateLimit({ name: 'fetch', windowMs: 10 * 60 * 1000, max: 40 });
const limitIntelligence = rateLimit({ name: 'intelligence', windowMs: 10 * 60 * 1000, max: 20 });
const limitAct = rateLimit({ name: 'intelligence-act', windowMs: 10 * 60 * 1000, max: 120 });

publicApiRouter.get('/health', (_req, res) => {
  res.json({ ok: true });
});

publicApiRouter.post('/gemini/angle', requireUser, limitAi, async (req, res) => {
  const { productName, category, priceBrl, targetAudience, existingAngles } = req.body ?? {};
  const cleanName = String(productName || '').trim();
  if (!cleanName) {
    return res.status(400).json({ error: 'Informe o nome do produto para gerar o ângulo.' });
  }
  const result = await generateCreativeAngle({
    productName: cleanName,
    category: String(category || 'TikTok Shop'),
    priceBrl: Number(priceBrl || 79.9),
    targetAudience: String(targetAudience || ''),
    existingAngles: Array.isArray(existingAngles) ? existingAngles.map(String) : [],
  });
  res.json(result);
});

// Creator: official TikTok preview (thumbnail/author) for a top-selling video. Numeric ID only.
publicApiRouter.get('/tiktok/video-preview', requireUser, limitFetch, async (req, res) => {
  const id = String(req.query.id || '');
  if (!/^\d{15,22}$/.test(id)) return res.status(400).json({ error: 'Vídeo inválido.' });
  try {
    res.set('Cache-Control', 'private, max-age=3600');
    return res.json(await fetchTikTokPreview(id));
  } catch {
    return res.json({ thumbnailUrl: null, authorName: '', authorUrl: null, title: '' });
  }
});

// Creator: "Remodelar" — new script inspired by a top-selling video (Claude, server-side key).
publicApiRouter.post('/creator/remix-script', requireUser, limitAi, async (req, res) => {
  const input = validateRemixInput(req.body);
  if (!input.ok) return res.status(400).json({ error: input.error });
  const apiKey = process.env.ANTHROPIC_API_KEY || '';
  if (!apiKey) return res.status(503).json({ error: 'Remodelar indisponível: ANTHROPIC_API_KEY não configurada.' });
  try {
    return res.json(await remixWithClaude(input.value, { apiKey, model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5' }));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'erro';
    console.error('[creator] remix failed:', message);
    return res.status(502).json({ error: 'Não foi possível gerar o roteiro agora. Tente de novo.' });
  }
});

publicApiRouter.post('/tiktok-shop/inspect-link', requireUser, limitFetch, async (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  if (!rawUrl) {
    return res.status(400).json({ error: 'Cole o link da loja ou produto do TikTok Shop.' });
  }
  if (rawUrl.length > 2500) {
    return res.status(400).json({ error: 'URL excede o tamanho máximo suportado.' });
  }

  try {
    const result = await inspectTikTokShopLink(rawUrl);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Não foi possível validar o link do TikTok Shop.';
    res.status(400).json({ error: msg });
  }
});

publicApiRouter.post('/tiktok-shop/parse-text', requireUser, limitFetch, (req, res) => {
  const rawText = String(req.body?.text || '').trim();
  if (!rawText) {
    return res.status(400).json({ error: 'Cole o texto copiado da página do produto.' });
  }
  const extracted = parsePastedSellerCenterText(rawText.slice(0, 12000));
  res.json({ ok: true, extracted });
});

// Mansory Intelligence: reads a Seller Center screenshot with Claude. Admin only; stores nothing.
publicApiRouter.post('/intelligence/extract', requireUser, requireAdmin, limitIntelligence, async (req, res) => {
  const input = validateExtractInput(req.body);
  if (!input.ok) return res.status(400).json({ error: input.error });
  const apiKey = process.env.ANTHROPIC_API_KEY || '';
  if (!apiKey) return res.status(503).json({ error: 'Leitura de prints indisponível: ANTHROPIC_API_KEY não configurada na Vercel.' });
  try {
    const result = await extractWithClaude(input.value, { apiKey, model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5' });
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'erro';
    console.error('[intelligence] extract failed:', message);
    return res.status(502).json({ error: message === 'leitura inválida' ? 'O Claude não devolveu uma leitura válida deste print.' : 'Falha ao ler o print. Tente de novo.' });
  }
});

// Mansory Intelligence — publication: Claude picks the next action on the Seller Center screen. Admin only.
publicApiRouter.post('/intelligence/act', requireUser, requireAdmin, limitAct, async (req, res) => {
  const input = validateActInput(req.body);
  if (!input.ok) return res.status(400).json({ error: input.error });
  const apiKey = process.env.ANTHROPIC_API_KEY || '';
  if (!apiKey) return res.status(503).json({ error: 'Executor indisponível: ANTHROPIC_API_KEY não configurada na Vercel.' });
  try {
    return res.json(await decideNextAction(input.value, { apiKey, model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5' }));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'erro';
    console.error('[intelligence] act failed:', message);
    return res.status(502).json({ error: message === 'ação inválida' ? 'O Claude não devolveu uma ação válida.' : 'Falha ao decidir a próxima ação. Tente de novo.' });
  }
});

publicApiRouter.get('/tiktok-shop/audit-status', requireUser, requireAdmin, (_req, res) => {
  const hasPartnerAppKey = Boolean(process.env.TIKTOK_SHOP_APP_KEY);
  const hasPartnerAppSecret = Boolean(process.env.TIKTOK_SHOP_APP_SECRET);
  const hasWebhookSecret = Boolean(process.env.TIKTOK_SHOP_WEBHOOK_SECRET);
  const partnerApiConfigured = hasPartnerAppKey && hasPartnerAppSecret;

  res.json({
    auditedAt: new Date().toISOString(),
    partnerApiConfigured,
    summary: partnerApiConfigured
      ? 'Credenciais da Partner API detectadas, porém endpoints de mutação direta ainda exigem autorização OAuth da loja.'
      : 'Modo Fluxo Externo Assistido ativo: a Mansory não possui integração oficial TikTok Shop Partner API autenticada para executar alterações diretas na conta do Seller.',
    availableApis: [
      {
        endpoint: 'POST /api/tiktok-shop/inspect-link',
        scope: 'Leitura assistida de metadados públicos e extração de IDs canônicos de links oficiais do TikTok Shop (sujeito à verificação anti-robô do TikTok).',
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
        status: partnerApiConfigured ? 'credencial_sem_oauth' : 'nao_configurada',
      },
    ],
    permissions: partnerApiConfigured
      ? ['Credenciais de aplicativo presentes no servidor (sem token OAuth de loja autorizado)']
      : ['Nenhuma permissão OAuth da TikTok Shop Partner API autorizada'],
    tokensAndAuth: {
      sellerOAuthConnected: false,
      activeTokensCount: 0,
      note: 'Nenhuma conta Seller TikTok Shop possui token OAuth ativo na Mansory. Todas as configurações oficiais devem ser feitas diretamente no TikTok Shop Seller / Affiliate Center.',
    },
    webhooks: {
      configured: hasWebhookSecret,
      activeSubscriptions: [],
      note: 'Nenhum webhook oficial de pedidos, comissões ou amostras do TikTok Shop está conectado no momento.',
    },
    syncableOperations: [
      'Validação de domínio oficial TikTok / TikTok Shop (HTTPS)',
      'Extração de ID de produto e identificador de loja a partir de links oficiais',
      'Leitura de metadados públicos quando não bloqueados por verificação anti-robô',
      'Persistência no banco Supabase (Postgres com RLS) de campanhas, links oficiais, status interno, status externo confirmado e histórico auditável',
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
  });
});
