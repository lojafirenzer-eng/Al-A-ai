'use strict';
// Teste rápido (sem abrir o Seller): trava de rede e leitores de números.
const assert = require('assert');
const os = require('os');
const path = require('path');
const seller = require('./lib/seller');
seller.usarPasta(path.join(os.tmpdir(), 'leitor-seller-teste'));
const { decidir, linhasDaListaDeVideos, totaisDaLoja, numero } = seller._test;
const S = 'https://seller-br.tiktok.com';

assert.equal(decidir({ metodo: 'POST', url: `${S}/api/v2/insights/seller/shop/video/analytics/video/list` }).permitir, true);
assert.equal(decidir({ metodo: 'POST', url: `${S}/api/v1/product/delete` }).permitir, false);
assert.equal(decidir({ metodo: 'POST', url: `${S}/api/v1/order/refund` }).permitir, false);
assert.equal(decidir({ metodo: 'DELETE', url: `${S}/api/v1/x` }).permitir, false);
assert.equal(decidir({ metodo: 'POST', url: `${S}/api/v1/product/delete`, modo: 'login' }).permitir, true);
assert.equal(numero('R$ 1.234,56'), 1234.56);
const l = linhasDaListaDeVideos({ data: { segments: [{ timed_lists: [{ stats: [{ video_meta: { id: '7300000000000000001' }, revenue: { amount: '10.5' }, sub_order_cnt: 2, sku_order_cnt: 3, video_vv: 900, creator_handle: '@x' }] }] }] } });
assert.equal(l.length, 1); assert.equal(l[0].gmv, 10.5); assert.equal(l[0].pedidos, 2); assert.equal(l[0].funil.video_vv, 900);
assert.equal('creator_handle' in l[0].funil, false);
assert.equal(totaisDaLoja({ data: { segments: [{ interval: { start_date: '2026-11-01', end_date: '2026-11-07', stats: { gmv: { amount: 99 }, orders_cnt: 4 } } }] } })[0].dias, 7);
console.log('OK — todos os testes passaram');

// Exportação para a Mansory: só números, IDs válidos, nada pessoal.
const { montarExportacao, FORMATO } = require('./lib/exportar');
const ex = montarExportacao({
  config: { ultimaLeitura: '2026-11-27T10:00:00Z' },
  vendas: { videos: { '7300000000000000001': { gmv: 10.5, pedidos: 2, itens: 3, em: '2026-11-27T10:00:00Z' }, 'nao-e-id': { gmv: 1 } } },
  funil: { em: '2026-11-27T10:00:00Z', videos: { '7300000000000000001': { video_vv: 900, product_click_cnt: 40, product_ctr: 0.04, creator_handle: '@x' } } },
  vendas7d: { em: null, videos: {} }, funil7d: { videos: {} },
  anuncios: { em: '2026-11-27T10:00:00Z', videos: { '7300000000000000002': { gmv: 50, pedidos: 5, custo: 20, roi: 2.5, metricas: { cost: 20 }, titulo: 'Criativo' } } },
}, { agora: '2026-11-27T11:00:00Z' });
assert.equal(ex.format, FORMATO);
assert.equal(ex.videos.length, 1);
assert.equal(ex.videos[0].views, 900);
assert.equal(ex.videos[0].clicks, 40);
assert.equal('creator_handle' in ex.videos[0].metrics, false);
assert.equal(ex.ads[0].ad_roi, 2.5);
assert.equal(JSON.stringify(ex).includes('@x'), false);
console.log('OK — exportação para a Mansory');

// Agente local: origens, código de pareamento e agendamento.
const { criarAgente, _test: ag } = require('./lib/agente');
assert.equal(ag.origemPermitida('https://al-a-ai.vercel.app'), true);
assert.equal(ag.origemPermitida('https://al-a-ai-git-claude-x-mansory4.vercel.app'), true);
assert.equal(ag.origemPermitida('https://al-a-ai.vercel.app.evil.com'), false);
assert.equal(ag.origemPermitida('https://evil-mansory4.vercel.app'), false);
assert.equal(ag.origemPermitida(undefined), false);
assert.equal(ag.horarioValido('07:30'), true);
assert.equal(ag.horarioValido('24:00'), false);
const nove = Date.parse('2026-11-27T12:00:00Z'); // 09:00 em Brasília
assert.equal(ag.deveRodarAgendada({ horario: '08:30', ultimoDia: null, ms: nove }), true);
assert.equal(ag.deveRodarAgendada({ horario: '08:30', ultimoDia: '2026-11-27', ms: nove }), false);
assert.equal(ag.deveRodarAgendada({ horario: '10:00', ultimoDia: null, ms: nove }), false);
assert.equal(ag.tokensIguais('abc', 'abc'), true);
assert.equal(ag.tokensIguais('abc', 'abd'), false);
assert.equal(ag.tokensIguais('', ''), false);

(async () => {
  const http = require('http');
  const chamar = (porta, { metodo = 'GET', caminho = '/status', origem, token, corpo } = {}) => new Promise((resolve, reject) => {
    const headers = {};
    if (origem) headers.origin = origem;
    if (token) headers['x-mansory-token'] = token;
    if (corpo) headers['content-type'] = 'application/json';
    const req = http.request({ host: '127.0.0.1', port: porta, path: caminho, method: metodo, headers }, res => {
      let d = ''; res.on('data', c => (d += c)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, corpo: d ? JSON.parse(d || '{}') : null }));
    });
    req.on('error', reject);
    if (corpo) req.write(JSON.stringify(corpo));
    req.end();
  });
  const falsoSeller = { dir: () => seller.dir(), lerConfig: () => ({ logadoEm: null, ultimaLeitura: null }), lerTudo: () => ({}), lerVendas: () => new Promise(r => setTimeout(() => r({ videos: 0 }), 400)), abrirLogin: async () => ({}) };
  const agente = criarAgente({ seller: falsoSeller, montarExportacao: () => ({ format: 'x', videos: [], ads: [] }), porta: 0, log: () => {} });
  const porta = await agente.iniciar();
  const O = 'https://al-a-ai.vercel.app';
  assert.equal((await chamar(porta, {})).status, 403, 'sem origem: recusado');
  assert.equal((await chamar(porta, { origem: 'https://evil.com', token: agente.token() })).status, 403, 'origem estranha: recusado');
  assert.equal((await chamar(porta, { origem: O })).status, 401, 'sem código: recusado');
  assert.equal((await chamar(porta, { origem: O, token: 'errado' })).status, 401, 'código errado: recusado');
  const pre = await chamar(porta, { metodo: 'OPTIONS', origem: O });
  assert.equal(pre.status, 204); assert.equal(pre.headers['access-control-allow-private-network'], 'true');
  const st = await chamar(porta, { origem: O, token: agente.token() });
  assert.equal(st.status, 200); assert.equal(st.corpo.agente, 'leitor-seller');
  assert.equal((await chamar(porta, { origem: O, token: agente.token(), metodo: 'POST', caminho: '/agendamento', corpo: { horario: '99:99' } })).status, 400);
  assert.equal((await chamar(porta, { origem: O, token: agente.token(), metodo: 'POST', caminho: '/agendamento', corpo: { horario: '07:30' } })).corpo.horario, '07:30');
  assert.equal((await chamar(porta, { origem: O, token: agente.token(), caminho: '/abrir?url=https://x' })).status, 404, 'sem comandos arbitrários');
  assert.equal((await chamar(porta, { origem: O, token: agente.token(), metodo: 'POST', caminho: '/ler', corpo: { completa: false } })).status, 202);
  assert.equal((await chamar(porta, { origem: O, token: agente.token(), metodo: 'POST', caminho: '/ler', corpo: {} })).corpo.ok, false, 'uma tarefa por vez');
  await agente.parar();
  console.log('OK — agente local');
})().catch(e => { console.error(e); process.exit(1); });

// AdsPower: endereço só local, perfil validado, chave só no cabeçalho.
(async () => {
  const ads = require('./lib/adspower');
  assert.equal(ads.adsBase({}), 'http://local.adspower.net:50325');
  assert.equal(ads.adsBase({ ADSPOWER_URL: 'http://127.0.0.1:50999' }), 'http://127.0.0.1:50999');
  assert.throws(() => ads.adsBase({ ADSPOWER_URL: 'http://evil.com:50325' }), 'AdsPower só em endereço local');
  assert.equal(ads.perfilValido('k1abc23'), true);
  assert.equal(ads.perfilValido('../x'), false);
  assert.equal(ads.perfilValido(''), false);
  const ws = 'ws://127.0.0.1:1/devtools/browser/x';
  assert.equal(ads.parseInicio({ code: 0, data: { ws: { puppeteer: ws } } }).ws, ws);
  assert.throws(() => ads.parseInicio({ code: -1, msg: 'x' }));
  const chamadas = [];
  const falso = (resposta) => async (url, init = {}) => { chamadas.push({ url, headers: init.headers || {} }); return { ok: true, json: async () => resposta }; };
  const perfis = await ads.listarPerfis({ base: 'http://localhost:50325', fetchImpl: falso({ code: 0, data: { list: [{ user_id: 'k1abc', name: 'Lemon', group_name: 'G' }] } }) });
  assert.deepEqual(perfis, [{ id: 'k1abc', nome: 'Lemon', grupo: 'G' }]);
  assert.equal('Authorization' in chamadas[0].headers, false, 'sem chave: sem cabeçalho');
  await ads.listarPerfis({ base: 'http://localhost:50325', chave: 'abc', fetchImpl: falso({ code: 0, data: { list: [] } }) });
  assert.equal(chamadas[1].headers.Authorization, 'Bearer abc');
  const aberto = await ads.abrirPerfil({ base: 'http://localhost:50325', id: 'k1abc', fetchImpl: falso({ code: 0, data: { status: 'Active', ws: { puppeteer: ws } } }) });
  assert.deepEqual(aberto, { ws, jaAberto: true });
  // Nomes de perfil com e-mail ou login:senha nunca saem do agente (iriam para o painel e para o banco).
  const sujos = await ads.listarPerfis({ base: 'http://localhost:50325', fetchImpl: falso({ code: 0, data: { list: [
    { user_id: 'k1aaaa11', serial_number: '101', name: 'Loja Teste TikTok fulano@exemplo.com outro@exemplo.com:senhaFicticia1 fulano@1' },
    { user_id: 'k1bbbb22', serial_number: '102', name: 'loja seller usuario:SenhaFicticia2' },
  ] } }) });
  assert.equal(/@|senhaFicticia1|SenhaFicticia2/.test(JSON.stringify(sujos)), false, 'sem e-mail nem senha no nome');
  assert.match(sujos[0].nome, /^#101 Loja Teste TikTok/);
  assert.match(sujos[1].nome, /^#102 loja seller/);
  await assert.rejects(ads.listarPerfis({ base: 'http://localhost:50325', fetchImpl: async () => { throw new Error('ECONNREFUSED'); } }), /AdsPower não respondeu/);
  console.log('OK — AdsPower');
})().catch(e => { console.error(e); process.exit(1); });

// Captura: lista fixa de páginas, tela de login detectada, comandos do agente validados.
(async () => {
  const http = require('http');
  const { PAGINAS, ehTelaDeLogin } = require('./lib/captura');
  const { criarAgente } = require('./lib/agente');
  assert.deepEqual(Object.keys(PAGINAS), ['produtos']);
  assert.equal(ehTelaDeLogin('/account/login'), true);
  assert.equal(ehTelaDeLogin('/passport/verify'), true);
  assert.equal(ehTelaDeLogin('/product/manage'), false);
  const recebidas = [];
  const captura = { capturar: (p) => { recebidas.push(p); return new Promise(r => setTimeout(() => r({ sessao: 'ok', imagem: 'eA==', texto: 't', endereco: 'https://seller-br.tiktok.com/product/manage', titulo: 'x', capturadoEm: 'agora' }), 300)); } };
  const adspower = { listarPerfis: async () => [{ id: 'k1abc', nome: 'Lemon', grupo: '' }] };
  const falsoSeller = { dir: () => seller.dir(), lerConfig: () => ({}), lerTudo: () => ({}), lerVendas: async () => ({}), abrirLogin: async () => ({}) };
  const agente = criarAgente({ seller: falsoSeller, montarExportacao: () => ({}), captura, adspower, porta: 0, log: () => {} });
  const porta = await agente.iniciar();
  const O = 'https://al-a-ai.vercel.app';
  const chamar = (metodo, caminho, corpo) => new Promise((resolve, reject) => {
    const headers = { origin: O, 'x-mansory-token': agente.token() };
    if (corpo) headers['content-type'] = 'application/json';
    const req = http.request({ host: '127.0.0.1', port: porta, path: caminho, method: metodo, headers }, res => {
      let d = ''; res.on('data', c => (d += c)); res.on('end', () => resolve({ status: res.statusCode, corpo: d ? JSON.parse(d) : null }));
    });
    req.on('error', reject); if (corpo) req.write(JSON.stringify(corpo)); req.end();
  });
  const lista = await chamar('GET', '/adspower/perfis');
  assert.equal(lista.status, 200); assert.equal(lista.corpo.perfis[0].id, 'k1abc');
  assert.equal((await chamar('POST', '/captura', { perfil: 'k1abc', pagina: 'https://x.com' })).status, 400, 'página fora da lista');
  assert.equal((await chamar('POST', '/captura', { perfil: '../x', pagina: 'produtos' })).status, 400, 'perfil inválido');
  const [a, b] = await Promise.all([chamar('POST', '/captura', { perfil: 'k1abc', pagina: 'produtos' }), chamar('POST', '/captura', { perfil: 'k1abc', pagina: 'produtos' })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409], 'uma captura por vez');
  assert.deepEqual(recebidas, [{ perfil: 'k1abc', pagina: 'produtos' }]);
  assert.equal((a.status === 200 ? a : b).corpo.sessao, 'ok');
  await agente.parar();
  console.log('OK — captura e comandos do agente');
})().catch(e => { console.error(e); process.exit(1); });

// Destino da captura: login ≠ página que não carregou.
(() => {
  const { classificarDestino } = require('./lib/captura');
  assert.equal(classificarDestino('https://seller-br.tiktok.com/product/manage'), 'ok');
  assert.equal(classificarDestino('https://seller-br.tiktok.com/account/login?redirect=x'), 'login');
  assert.equal(classificarDestino('https://www.tiktok.com/passport/web/verify'), 'login');
  assert.equal(classificarDestino('about:blank'), 'falhou');
  assert.equal(classificarDestino('chrome-error://chromewebdata/'), 'falhou');
  console.log('OK — destino da captura');
})();

// Executor de publicação: fluxos fixos, domínios, ações validadas e trava até a aprovação.
(async () => {
  const http = require('http');
  const { FLUXOS, dominioPermitido, validarAcao, criarTrava, TELA, tokensVisuais } = require('./lib/execucao');
  // O print vai ao Claude SEM redução (senão as coordenadas que ele devolve não batem com o clique):
  // blocos de 28 px, no máximo 1568 tokens visuais e 1568 px de lado (docs: vision-coordinates).
  assert.equal(tokensVisuais(1440, 900), 1716, '1440×900 seria reduzida pela API');
  assert.ok(tokensVisuais(TELA.largura, TELA.altura) <= 1568 && Math.max(TELA.largura, TELA.altura) <= 1568, 'tela cabe sem redução');
  assert.equal(TELA.largura % 28, 0); assert.equal(TELA.altura % 28, 0);
  const { criarAgente } = require('./lib/agente');
  assert.deepEqual(Object.keys(FLUXOS), ['colaboracao_direcionada', 'cupom_vendedor']);
  assert.equal(dominioPermitido('https://affiliate.tiktok.com/x'), true);
  assert.equal(dominioPermitido('https://affiliate-br.tiktok.com/x'), true);
  assert.equal(dominioPermitido('https://seller-br.tiktok.com/homepage'), true);
  assert.equal(dominioPermitido('https://evil.com'), false);
  assert.equal(dominioPermitido('https://affiliate.tiktok.com.evil.com'), false);
  assert.equal(validarAcao({ tipo: 'clicar', x: 10, y: 10 }).ok, true);
  assert.equal(validarAcao({ tipo: 'clicar', x: 5000, y: 1 }).ok, false);
  assert.equal(validarAcao({ tipo: 'clicar', x: 1400, y: 10 }).ok, false, 'fora da tela de 1344 px');
  assert.equal(validarAcao({ tipo: 'tecla', nome: 'F12' }).ok, false);
  assert.equal(validarAcao({ tipo: 'tecla', nome: 'Enter' }).ok, true);
  assert.equal(validarAcao({ tipo: 'digitar', texto: 'a'.repeat(501) }).ok, false);
  assert.equal(validarAcao({ tipo: 'rolar', direcao: 'baixo' }).ok, true);
  assert.equal(validarAcao({ tipo: 'abrir', url: 'https://x' }).ok, false);

  let t = 0;
  const trava = criarTrava({ agora: () => t });
  const W = 'https://seller-br.tiktok.com/api/v1/affiliate/target_collaboration/create';
  assert.equal(trava.modo(), 'leitura');
  assert.equal(trava.permitir({ metodo: 'POST', url: W }).permitir, false, 'leitura bloqueia criação');
  assert.equal(trava.permitir({ metodo: 'GET', url: 'https://seller-br.tiktok.com/homepage' }).permitir, true);
  // Affiliate Center e demais hosts do TikTok também ficam travados antes da aprovação.
  const A = 'https://affiliate.tiktok.com/api/v1/oec/affiliate/seller/target_collaboration/create';
  assert.equal(trava.permitir({ metodo: 'POST', url: A }).permitir, false, 'leitura bloqueia criação no Affiliate Center');
  assert.equal(trava.permitir({ metodo: 'PUT', url: 'https://affiliate.tiktok.com/api/v1/x' }).permitir, false, 'PUT no Affiliate Center bloqueado');
  assert.equal(trava.permitir({ metodo: 'POST', url: 'https://oec-api.tiktokv.com/api/v1/coupon/create' }).permitir, false, 'criação em outro host do TikTok bloqueada');
  assert.equal(trava.permitir({ metodo: 'POST', url: 'https://affiliate.tiktok.com/api/v1/creator/search' }).permitir, true, 'busca por POST continua liberada');
  assert.equal(trava.permitir({ metodo: 'GET', url: 'https://affiliate.tiktok.com/connection/target-invitation' }).permitir, true, 'abrir páginas do Affiliate Center');
  trava.abrirPublicacao();
  assert.equal(trava.modo(), 'publicacao');
  for (let i = 0; i < 5; i++) assert.equal(trava.permitir({ metodo: 'POST', url: W }).permitir, true, `alteração ${i + 1} liberada`);
  assert.equal(trava.permitir({ metodo: 'POST', url: W }).permitir, false, '6ª alteração bloqueada');
  trava.abrirPublicacao();
  assert.equal(trava.permitir({ metodo: 'POST', url: 'https://seller.tiktokglobalshop.com/api/v1/promotion/create' }).permitir, false, 'loja fora da lista permitida bloqueada');
  t = 91_000;
  assert.equal(trava.permitir({ metodo: 'POST', url: W }).permitir, false, 'janela de 90 s expira');
  assert.equal(trava.modo(), 'leitura');

  let ativo = false;
  const executor = {
    ativo: () => ativo,
    iniciar: async () => { ativo = true; return { endereco: 'https://seller-br.tiktok.com/homepage' }; },
    print: async () => ({ imagem: 'eA==', endereco: 'x', titulo: 't' }),
    agir: async () => ({ endereco: 'x' }),
    publicar: async () => ({ ok: true }),
    encerrar: async () => { ativo = false; return { ok: true }; },
  };
  const falsoSeller = { dir: () => seller.dir(), lerConfig: () => ({}), lerTudo: () => ({}), lerVendas: async () => ({}), abrirLogin: async () => ({}) };
  const agente = criarAgente({ seller: falsoSeller, montarExportacao: () => ({}), executor, porta: 0, log: () => {} });
  const porta = await agente.iniciar();
  const chamar = (caminho, corpo) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: porta, path: caminho, method: 'POST', headers: { origin: 'https://al-a-ai.vercel.app', 'x-mansory-token': agente.token(), 'content-type': 'application/json' } }, res => {
      let d = ''; res.on('data', c => (d += c)); res.on('end', () => resolve({ status: res.statusCode, corpo: d ? JSON.parse(d) : null }));
    });
    req.on('error', reject); req.write(JSON.stringify(corpo || {})); req.end();
  });
  assert.equal((await chamar('/execucao/acao', { acao: { tipo: 'clicar', x: 1, y: 1 } })).status, 409, 'sem sessão');
  assert.equal((await chamar('/execucao/iniciar', { perfil: 'k1abc', fluxo: 'apagar_loja' })).status, 400, 'fluxo fora da lista');
  assert.equal((await chamar('/execucao/iniciar', { perfil: 'k1abc', fluxo: 'cupom_vendedor' })).status, 200);
  assert.equal((await chamar('/execucao/iniciar', { perfil: 'k1abc', fluxo: 'cupom_vendedor' })).status, 409, 'uma sessão por vez');
  assert.equal((await chamar('/execucao/acao', { acao: { tipo: 'tecla', nome: 'F12' } })).status, 400, 'ação inválida');
  assert.equal((await chamar('/execucao/acao', { acao: { tipo: 'clicar', x: 100, y: 100 } })).status, 200);
  assert.equal((await chamar('/execucao/print')).corpo.imagem, 'eA==');
  assert.equal((await chamar('/execucao/publicar')).status, 200);
  assert.equal((await chamar('/execucao/encerrar')).status, 200);
  await agente.parar();
  console.log('OK — executor de publicação');
})().catch(e => { console.error(e); process.exit(1); });

// Os .bat rodam no Prompt de Comando do Windows: lá não existe /dev/null (o certo é nul).
{
  const fs = require('fs');
  const path = require('path');
  for (const f of fs.readdirSync(__dirname).filter(n => n.endsWith('.bat'))) {
    const t = fs.readFileSync(path.join(__dirname, f), 'utf8');
    assert.equal(/\/dev\/null/.test(t), false, `${f} usa /dev/null (não existe no Windows)`);
  }
  console.log('OK — arquivos .bat do Windows');
}

// index.js precisa carregar sem erro: "exportar" sem leitura feita só avisa (antes: montarExportacao is not defined).
{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, [require('path').join(__dirname, 'index.js'), 'exportar'], { encoding: 'utf8', timeout: 20000 });
  assert.equal(/is not defined|ReferenceError/.test(r.stdout + r.stderr), false, `index.js quebrou: ${(r.stdout + r.stderr).slice(0, 200)}`);
  console.log('OK — index.js carrega (comando exportar)');
}

// Pareamento automático: o agente abre o painel com o código no fragmento (#), que não vai ao servidor.
{
  const { urlPareamento, comandoAbrir } = require('./lib/pareamento');
  const url = urlPareamento('abcDEF0123456789xyz');
  assert.equal(url, 'https://al-a-ai.vercel.app/admin#parear=abcDEF0123456789xyz');
  assert.throws(() => urlPareamento('curto'), /código/);
  assert.throws(() => urlPareamento('abc&def0123456789xyz'), /código/);
  assert.deepEqual(comandoAbrir('win32', url), { cmd: 'rundll32', args: ['url.dll,FileProtocolHandler', url] });
  assert.deepEqual(comandoAbrir('darwin', url), { cmd: 'open', args: [url] });
  assert.deepEqual(comandoAbrir('linux', url), { cmd: 'xdg-open', args: [url] });
  assert.throws(() => comandoAbrir('win32', 'https://outro-site.com/#parear=abcDEF0123456789xyz'), /painel/);
  console.log('OK — pareamento automático');
}
