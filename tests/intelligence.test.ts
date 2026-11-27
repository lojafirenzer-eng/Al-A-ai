import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClaudeRequest,
  extractWithClaude,
  normalizeExtraction,
  validateExtractInput,
} from '../src/server/intelligence.ts';

const VALID = {
  loja_visivel: 'Lemon Caps',
  pagina_detectada: 'Gerenciar produtos',
  periodo_visivel: '',
  tabelas: [{ titulo: 'Produtos', colunas: ['Nome', 'Preço'], linhas: [['Sérum', 'R$ 49,90']] }],
  indicadores: [{ nome: 'Produtos ativos', valor: '12', unidade: '' }],
  paginacao: { atual: 1, total: 3, ha_mais: true },
  campos_duvidosos: [],
  confianca: 0.9,
  observacoes: '',
};

const INPUT = { imagem: Buffer.from('jpeg').toString('base64'), mediaType: 'image/jpeg', texto: 'texto', pagina: 'produtos', lojaEsperada: 'Lemon Caps' };

test('validateExtractInput rejects empty and oversized bodies and unknown pages', () => {
  assert.equal(validateExtractInput({}).ok, false);
  assert.equal(validateExtractInput({ ...INPUT, imagem: 'A'.repeat(4_100_000) }).ok, false);
  assert.equal(validateExtractInput({ ...INPUT, pagina: 'pedidos' }).ok, false);
  assert.equal(validateExtractInput({ ...INPUT, mediaType: 'image/gif' }).ok, false);
  assert.equal(validateExtractInput(INPUT).ok, true);
});

test('normalizeExtraction clamps confidence and rejects incomplete output', () => {
  assert.equal(normalizeExtraction({ ...VALID, confianca: 7 })?.confianca, 1);
  assert.equal(normalizeExtraction({ ...VALID, confianca: '0.5' })?.confianca, 0.5);
  assert.equal(normalizeExtraction({ loja_visivel: 'x' }), null);
  assert.equal(normalizeExtraction('nada'), null);
});

type Schema = { type?: unknown; properties?: Record<string, Schema>; items?: Schema; additionalProperties?: unknown };
function everyObjectClosed(s: Schema): boolean {
  if (s.type === 'object' && s.additionalProperties !== false) return false;
  return Object.values(s.properties || {}).every(everyObjectClosed) && (!s.items || everyObjectClosed(s.items));
}

test('buildClaudeRequest asks for structured JSON (no forced tool: Claude 5.5 rejects it) and forbids personal data', () => {
  const req = buildClaudeRequest(INPUT as never, 'claude-sonnet-5-5') as {
    model: string;
    tool_choice?: unknown;
    tools?: unknown;
    output_config: { format: { type: string; schema: Schema } };
    messages: Array<{ content: Array<{ type: string; text?: string }> }>;
  };
  assert.equal(req.model, 'claude-sonnet-5-5');
  assert.equal(req.tool_choice, undefined);
  assert.equal(req.tools, undefined);
  assert.equal(req.output_config.format.type, 'json_schema');
  assert.ok(everyObjectClosed(req.output_config.format.schema), 'additionalProperties: false em todo objeto');
  const text = req.messages[0].content.filter((c) => c.type === 'text').map((c) => c.text).join(' ');
  assert.match(text, /dados pessoais/);
  assert.equal(req.messages[0].content[0].type, 'image');
});

function fakeFetch(body: unknown, status = 200) {
  return (async () => ({ ok: status < 300, status, json: async () => body })) as unknown as typeof fetch;
}

test('extractWithClaude returns extraction and usage from a structured JSON answer', async () => {
  const r = await extractWithClaude(INPUT as never, {
    apiKey: 'k',
    model: 'm',
    fetchImpl: fakeFetch({ content: [{ type: 'text', text: JSON.stringify(VALID) }], stop_reason: 'end_turn', usage: { input_tokens: 1200, output_tokens: 300 } }),
  });
  assert.equal(r.usage.input_tokens, 1200);
  assert.equal(r.extraction.loja_visivel, 'Lemon Caps');
});

test('extractWithClaude rejects answers without the tool and missing keys', async () => {
  await assert.rejects(
    extractWithClaude(INPUT as never, { apiKey: 'k', model: 'm', fetchImpl: fakeFetch({ content: [{ type: 'text', text: 'oi' }] }) }),
    /leitura inválida/
  );
  await assert.rejects(
    extractWithClaude(INPUT as never, { apiKey: 'k', model: 'm', fetchImpl: fakeFetch({ content: [{ type: 'text', text: '{"loja_visivel":' }], stop_reason: 'max_tokens' }) }),
    /leitura inválida/,
    'resposta cortada não vira leitura'
  );
  await assert.rejects(extractWithClaude(INPUT as never, { apiKey: '', model: 'm', fetchImpl: fakeFetch({}) }), /ANTHROPIC_API_KEY/);
});
