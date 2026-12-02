import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRemixRequest,
  normalizeRemix,
  remixWithClaude,
  validateRemixInput,
  oembedUrlFor,
  parseOEmbed,
} from '../src/server/creatorScript.ts';
import { tiktokVideoIdFromUrl, tiktokVideoUrl, rankLabel } from '../src/lib/gmvRanking.ts';

const ID = '7301234567890123456';
const VALID = { videoId: ID, title: 'Sérum vitamina C', gmvBrl: 1520.5, orders: 38, views: 120000, ctr: 0.021, conversionRate: 0.034, period: '28d' };

test('validateRemixInput aceita vídeo válido e limita o título', () => {
  const r = validateRemixInput({ ...VALID, title: 'x'.repeat(300) });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.videoId, ID);
    assert.equal(r.value.title.length, 120);
  }
});

test('validateRemixInput recusa ID que não é numérico do TikTok', () => {
  for (const videoId of ['', 'abc', '123', 'https://evil.example/x', `${ID}/../x`]) {
    assert.equal(validateRemixInput({ ...VALID, videoId }).ok, false, videoId);
  }
});

test('validateRemixInput descarta métricas negativas ou não numéricas', () => {
  const r = validateRemixInput({ ...VALID, gmvBrl: -5, orders: 'muitos', views: Infinity });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.gmvBrl, null);
    assert.equal(r.value.orders, null);
    assert.equal(r.value.views, null);
  }
});

test('buildRemixRequest usa resposta estruturada, sem tool_choice, e leva as métricas', () => {
  const v = validateRemixInput(VALID);
  assert.ok(v.ok);
  const req = buildRemixRequest(v.ok ? v.value : (null as never), 'claude-sonnet-5-5') as Record<string, unknown>;
  assert.equal(req.model, 'claude-sonnet-5-5');
  assert.equal('tool_choice' in req, false);
  assert.equal('tools' in req, false);
  const cfg = req.output_config as { format: { type: string; schema: { additionalProperties: boolean } } };
  assert.equal(cfg.format.type, 'json_schema');
  assert.equal(cfg.format.schema.additionalProperties, false);
  const prompt = JSON.stringify(req.messages);
  assert.match(prompt, /1520/);
  assert.match(prompt, /Sérum vitamina C/);
});

test('normalizeRemix devolve roteiro limpo e recusa resposta vazia', () => {
  const ok = normalizeRemix({
    o_que_funcionou: ['Gancho com resultado na tela', '', 'x'.repeat(500)],
    gancho: 'Olha o que aconteceu com minha pele em 7 dias',
    cenas: [{ tempo: '0-3s', mostrar: 'close no rosto', falar: 'Olha isso' }, { tempo: '', mostrar: '', falar: '' }],
    chamada: 'Toque no carrinho laranja',
    legenda: 'Minha rotina #skincare',
  });
  assert.ok(ok);
  assert.deepEqual(ok!.whatWorked.length, 2);
  assert.ok(ok!.whatWorked[1].length <= 240);
  assert.equal(ok!.scenes.length, 1);
  assert.equal(ok!.hook, 'Olha o que aconteceu com minha pele em 7 dias');
  assert.equal(normalizeRemix({ o_que_funcionou: [], gancho: '', cenas: [], chamada: '', legenda: '' }), null);
});

test('remixWithClaude lê a resposta JSON do Claude', async () => {
  const v = validateRemixInput(VALID);
  assert.ok(v.ok);
  const answer = { o_que_funcionou: ['Prova visual'], gancho: 'Gancho', cenas: [{ tempo: '0-3s', mostrar: 'a', falar: 'b' }], chamada: 'Compre', legenda: 'L' };
  let sent: Record<string, unknown> | null = null;
  const fakeFetch = (async (_url: string, init: { body: string }) => {
    sent = JSON.parse(init.body);
    return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(answer) }], usage: { input_tokens: 10, output_tokens: 20 }, model: 'claude-sonnet-5-5' }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await remixWithClaude(v.ok ? v.value : (null as never), { apiKey: 'k', model: 'claude-sonnet-5-5', fetchImpl: fakeFetch });
  assert.equal(r.remix.hook, 'Gancho');
  assert.ok(sent);
});

test('remixWithClaude falha sem chave', async () => {
  const v = validateRemixInput(VALID);
  await assert.rejects(remixWithClaude(v.ok ? v.value : (null as never), { apiKey: '', model: 'm' }));
});

test('oembedUrlFor só monta URL do TikTok a partir de ID numérico', () => {
  assert.equal(
    oembedUrlFor(ID),
    `https://www.tiktok.com/oembed?url=${encodeURIComponent(`https://www.tiktok.com/@_/video/${ID}`)}`
  );
  assert.equal(oembedUrlFor('https://evil.example'), null);
  assert.equal(oembedUrlFor('12'), null);
});

test('parseOEmbed aceita só miniatura https de domínio do TikTok', () => {
  const ok = parseOEmbed({ thumbnail_url: 'https://p16-sign.tiktokcdn-us.com/a.jpeg', author_name: 'Ana', author_url: 'https://www.tiktok.com/@ana', title: 'T' });
  assert.equal(ok.thumbnailUrl, 'https://p16-sign.tiktokcdn-us.com/a.jpeg');
  assert.equal(ok.authorUrl, 'https://www.tiktok.com/@ana');
  const bad = parseOEmbed({ thumbnail_url: 'http://evil.example/a.jpg', author_url: 'javascript:alert(1)' });
  assert.equal(bad.thumbnailUrl, null);
  assert.equal(bad.authorUrl, null);
});

test('tiktokVideoIdFromUrl extrai o ID do link do vídeo', () => {
  assert.equal(tiktokVideoIdFromUrl(`https://www.tiktok.com/@ana/video/${ID}?is_from_webapp=1`), ID);
  assert.equal(tiktokVideoIdFromUrl('https://vm.tiktok.com/ZMabc/'), null);
  assert.equal(tiktokVideoIdFromUrl(''), null);
});

test('tiktokVideoUrl usa o perfil do autor quando houver', () => {
  assert.equal(tiktokVideoUrl(ID, 'https://www.tiktok.com/@ana'), `https://www.tiktok.com/@ana/video/${ID}`);
  assert.equal(tiktokVideoUrl(ID, null), `https://www.tiktok.com/@_/video/${ID}`);
  assert.equal(tiktokVideoUrl(ID, 'https://evil.example/@x'), `https://www.tiktok.com/@_/video/${ID}`);
});

test('rankLabel', () => {
  assert.equal(rankLabel(1), '1º');
  assert.equal(rankLabel(12), '12º');
});
