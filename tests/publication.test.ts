import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActRequest, decideNextAction, normalizeAction, validateActInput } from '../src/server/publication.ts';

const INPUT = {
  imagem: Buffer.from('jpeg').toString('base64'),
  fluxo: 'colaboracao_direcionada',
  fase: 'preencher',
  campanha: { produto: 'Sérum', comissao_pct: 20, creators: ['@ana'] },
  historico: ['clicou em Afiliados'],
};

test('validateActInput rejects missing image and unknown phase or flow', () => {
  assert.equal(validateActInput({}).ok, false);
  assert.equal(validateActInput({ ...INPUT, fase: 'x' }).ok, false);
  assert.equal(validateActInput({ ...INPUT, fluxo: 'apagar_loja' }).ok, false);
  assert.equal(validateActInput(INPUT).ok, true);
});

test('normalizeAction keeps valid actions and drops out-of-screen clicks or unknown keys', () => {
  assert.deepEqual(normalizeAction({ tipo: 'clicar', x: 10, y: 20, motivo: 'ok' }), { tipo: 'clicar', x: 10, y: 20, motivo: 'ok' });
  assert.equal(normalizeAction({ tipo: 'clicar', x: -1, y: 2 }), null);
  assert.equal(normalizeAction({ tipo: 'tecla', nome: 'F5' }), null);
  assert.equal(normalizeAction({ tipo: 'apagar' }), null);
});

test('normalizeAction strips non-https result links', () => {
  const a = normalizeAction({ tipo: 'publicado_confirmado', link: 'javascript:alert(1)', id_externo: '123' });
  assert.equal(a && a.tipo === 'publicado_confirmado' && a.link, '');
});

test('the fill-phase prompt forbids pressing the final submit button', () => {
  const v = validateActInput(INPUT);
  assert.ok(v.ok);
  const req = buildActRequest(v.value, 'm') as { tool_choice?: unknown; output_config: { format: { type: string; schema: { additionalProperties?: unknown } } }; messages: Array<{ content: Array<{ type: string; text?: string }> }> };
  assert.equal(req.tool_choice, undefined, 'Claude 5.5 recusa tool_choice forçado');
  assert.equal(req.output_config.format.type, 'json_schema');
  assert.equal(req.output_config.format.schema.additionalProperties, false);
  const text = req.messages[0].content.filter((c) => c.type === 'text').map((c) => c.text).join(' ');
  assert.match(text, /NUNCA clique no botão final/);
  assert.match(text, /Sérum/);
});

function fakeFetch(body: unknown) {
  return (async () => ({ ok: true, status: 200, json: async () => body })) as unknown as typeof fetch;
}

test('decideNextAction returns the tool action with usage', async () => {
  const v = validateActInput(INPUT);
  assert.ok(v.ok);
  const r = await decideNextAction(v.value, {
    apiKey: 'k',
    model: 'm',
    fetchImpl: fakeFetch({ content: [{ type: 'text', text: JSON.stringify({ tipo: 'formulario_pronto', resumo: 'Comissão 20%', motivo: 'ok' }) }], usage: { input_tokens: 900, output_tokens: 80 } }),
  });
  assert.equal(r.action.tipo, 'formulario_pronto');
  assert.equal(r.usage.input_tokens, 900);
  await assert.rejects(decideNextAction(v.value, { apiKey: 'k', model: 'm', fetchImpl: fakeFetch({ content: [{ type: 'text', text: 'oi' }] }) }), /ação inválida/);
  await assert.rejects(decideNextAction(v.value, { apiKey: 'k', model: 'm', fetchImpl: fakeFetch({ content: [{ type: 'text', text: '{"tipo":"clicar","x":5000,"y":1,"motivo":""}' }] }) }), /ação inválida/, 'coordenada fora da tela');
});

test('screen size matches the agent and fits the vision limit without downscaling', async () => {
  const { SCREEN_W, SCREEN_H, normalizeAction } = await import('../src/server/publication.ts');
  assert.equal(Math.ceil(SCREEN_W / 28) * Math.ceil(SCREEN_H / 28) <= 1568, true);
  const fs = await import('node:fs');
  const agentSrc = fs.readFileSync(new URL('../tools/leitor-seller/lib/execucao.js', import.meta.url), 'utf8');
  assert.match(agentSrc, new RegExp(`const LARGURA = ${SCREEN_W};`));
  assert.match(agentSrc, new RegExp(`const ALTURA = ${SCREEN_H};`));
  assert.equal(normalizeAction({ tipo: 'clicar', x: SCREEN_W, y: 10, motivo: '' }), null);
});
