'use strict';
/**
 * TESTE DE PONTA A PONTA do executor de publicação, com Chrome REAL.
 *
 * Não toca o TikTok: um servidor HTTPS local (certificado próprio) responde por seller-br.tiktok.com,
 * affiliate.tiktok.com e www.tiktok.com (o Chrome é apontado para 127.0.0.1). A API local do AdsPower
 * é simulada só no endereço 127.0.0.1 e devolve o Chrome de teste.
 *
 * Prova: o print tem o mesmo tamanho da área clicável (o clique cai no campo certo); nenhuma alteração
 * sai antes de `publicar()`; depois sai só 1 pedido; sessão expirada/fora do domínio encerra a sessão;
 * o executor recusa segunda sessão; buscas por POST continuam funcionando no preenchimento.
 *
 * Requisitos: Chrome/Chromium, puppeteer-core, openssl e permissão para escutar na porta 443.
 * Uso: CHROME=/caminho/do/chrome node teste-e2e.js   (pula com aviso se faltar algo)
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');

const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => fs.existsSync(p));
let puppeteer;
try { puppeteer = require('puppeteer-core'); } catch { /* sem dependência */ }
if (!CHROME || !puppeteer) {
  console.log('PULADO — teste E2E (precisa de Chrome e puppeteer-core)');
  process.exit(0);
}

const HOSTS = ['seller-br.tiktok.com', 'affiliate.tiktok.com', 'www.tiktok.com'];

function certificado(dir) {
  const key = path.join(dir, 'k.pem');
  const crt = path.join(dir, 'c.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=teste',
    '-addext', `subjectAltName=${HOSTS.map(h => `DNS:${h}`).join(',')}`, '-keyout', key, '-out', crt], { stdio: 'ignore' });
  return { key: fs.readFileSync(key), cert: fs.readFileSync(crt) };
}

const PAGINA = (titulo, corpo) => `<!doctype html><html><head><meta charset="utf-8"><title>${titulo}</title>
<style>body{font-family:sans-serif;margin:0;padding:40px}input,button{display:block;margin:24px 0;font-size:18px;padding:10px;width:360px}
#espaco{height:1400px}</style></head><body>${corpo}</body></html>`;

const HOMEPAGE = PAGINA('Seller Center', `<h1>Início</h1>
<a id="ir-cupom" href="/promotion/coupon/create" style="display:inline-block;padding:16px;font-size:18px">Criar cupom</a>
<a id="ir-afiliado" href="https://affiliate.tiktok.com/connection/target-invitation" style="display:inline-block;padding:16px;font-size:18px">Colaboração direcionada</a>`);

const CUPOM = PAGINA('Criar cupom', `<h1>Novo cupom</h1>
<input id="nome" placeholder="Nome do cupom"><input id="desconto" placeholder="Desconto %">
<div id="espaco"></div>
<button id="enviar">Enviar</button><p id="resultado"></p>
<script>
document.getElementById('enviar').onclick = async () => {
  try {
    const r = await fetch('/api/v1/promotion/coupon/create', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ nome: nome.value, desconto: desconto.value }) });
    const j = await r.json();
    resultado.textContent = 'Cupom criado — ID ' + j.id;
  } catch (e) { resultado.textContent = 'Falha ao enviar'; }
};
</script>`);

const AFILIADO = PAGINA('Colaboração direcionada', `<h1>Convite</h1>
<input id="busca" placeholder="Buscar creator"><button id="buscar">Buscar</button><p id="achados"></p>
<button id="criar">Enviar convite</button><p id="resultado"></p>
<script>
buscar.onclick = async () => { const r = await fetch('/api/v1/creator/search', { method: 'POST', body: busca.value }); achados.textContent = (await r.json()).total + ' creators'; };
criar.onclick = async () => { try { await fetch('/api/v1/oec/affiliate/seller/target_collaboration/create', { method: 'POST', body: '{}' }); resultado.textContent = 'enviado'; } catch { resultado.textContent = 'bloqueado'; } };
</script>`);

function dimensoesJpeg(b64) {
  const b = Buffer.from(b64, 'base64');
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) { i += 1; continue; }
    const marca = b[i + 1];
    if (marca >= 0xc0 && marca <= 0xc3) return { altura: b.readUInt16BE(i + 5), largura: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mansory-e2e-'));
  const recebidos = []; // pedidos que não são GET (o que chegaria ao "TikTok")
  const site = https.createServer(certificado(dir), (req, res) => {
    let corpo = '';
    req.on('data', c => { corpo += c; });
    req.on('end', () => {
      const host = String(req.headers.host || '').split(':')[0];
      if (site.fora) { req.socket.destroy(); return; }
      if (req.method !== 'GET') recebidos.push({ host, metodo: req.method, caminho: req.url, corpo });
      const html = (t) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(t); };
      if (host === 'seller-br.tiktok.com' && req.url === '/homepage?expirada=1') { res.writeHead(302, { location: 'https://www.tiktok.com/login' }); return res.end(); }
      if (host === 'seller-br.tiktok.com' && req.url.startsWith('/homepage')) return html(HOMEPAGE);
      if (host === 'seller-br.tiktok.com' && req.url === '/promotion/coupon/create') return html(CUPOM);
      if (host === 'affiliate.tiktok.com' && req.url === '/connection/target-invitation') return html(AFILIADO);
      if (req.url === '/api/v1/promotion/coupon/create') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"id":"CP-123"}'); }
      if (req.url === '/api/v1/creator/search') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"total":3}'); }
      if (host === 'www.tiktok.com') return html(PAGINA('Login', '<h1>Entrar</h1>'));
      res.writeHead(404); res.end();
    });
  });
  await new Promise((ok, erro) => site.listen(443, '127.0.0.1', ok).on('error', erro));

  const navegador = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--no-proxy-server', '--ignore-certificate-errors', `--host-resolver-rules=${HOSTS.map(h => `MAP ${h} 127.0.0.1`).join(',')}`],
  });
  const ws = navegador.wsEndpoint();

  // AdsPower simulado (só endereço local, mesmo formato da API real).
  const ads = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    if (req.url.startsWith('/api/v1/browser/active')) return res.end(JSON.stringify({ code: 0, data: { status: 'Inactive' } }));
    if (req.url.startsWith('/api/v1/browser/start')) return res.end(JSON.stringify({ code: 0, data: { ws: { puppeteer: ws } } }));
    res.end(JSON.stringify({ code: -1, msg: 'não usado' }));
  });
  await new Promise(ok => ads.listen(0, '127.0.0.1', ok));
  const env = { ADSPOWER_URL: `http://127.0.0.1:${ads.address().port}` };

  const { criarExecutor } = require('./lib/execucao');
  const ex = criarExecutor({ env });
  // Segunda conexão ao MESMO Chrome: faz o papel de quem "olha a tela" (no real, o Claude no print).
  const olho = await puppeteer.connect({ browserWSEndpoint: ws, defaultViewport: null });
  const abaDoExecutor = async () => {
    const abas = await olho.pages();
    return abas.find(p => p.url().includes('tiktok.com'));
  };
  const centro = async (sel) => {
    const aba = await abaDoExecutor();
    const r = await aba.$eval(sel, el => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), vis: b.top >= 0 && b.bottom <= innerHeight }; });
    return r;
  };
  const valor = async (sel, prop = 'value') => (await abaDoExecutor()).$eval(sel, (el, p) => el[p], prop);

  try {
    // ── Cupom do vendedor: preencher com a rede travada ──
    const ini = await ex.iniciar({ perfil: 'k1abc23', fluxo: 'cupom_vendedor' });
    assert.equal(ini.endereco, 'https://seller-br.tiktok.com/homepage');
    await assert.rejects(ex.iniciar({ perfil: 'k1abc23', fluxo: 'cupom_vendedor' }), /já existe/, 'uma sessão por vez');

    const shot = await ex.print();
    assert.deepEqual(dimensoesJpeg(shot.imagem), { largura: 1440, altura: 900 }, 'print tem o tamanho da área de clique (1440×900)');

    let c = await centro('#ir-cupom');
    await ex.agir({ tipo: 'clicar', ...c });
    await (await abaDoExecutor()).waitForSelector('#nome');
    c = await centro('#nome'); await ex.agir({ tipo: 'clicar', x: c.x, y: c.y });
    await ex.agir({ tipo: 'digitar', texto: 'BF10' });
    c = await centro('#desconto'); await ex.agir({ tipo: 'clicar', x: c.x, y: c.y });
    await ex.agir({ tipo: 'digitar', texto: '10' });
    assert.equal(await valor('#nome'), 'BF10', 'clique por coordenada caiu no campo Nome');
    assert.equal(await valor('#desconto'), '10', 'clique por coordenada caiu no campo Desconto');

    // botão abaixo da dobra: precisa rolar antes
    c = await centro('#enviar');
    assert.equal(c.vis, false, 'botão Enviar começa fora da tela');
    await ex.agir({ tipo: 'rolar', direcao: 'baixo' });
    await ex.agir({ tipo: 'rolar', direcao: 'baixo' });
    c = await centro('#enviar');
    assert.equal(c.vis, true, 'rolar trouxe o botão para a tela');

    // Clique no botão final ANTES da aprovação: o pedido não pode sair.
    await ex.agir({ tipo: 'clicar', x: c.x, y: c.y });
    await new Promise(r => setTimeout(r, 500));
    assert.equal(recebidos.length, 0, 'nada chegou ao servidor antes da aprovação');
    assert.equal(await valor('#resultado', 'textContent'), 'Falha ao enviar', 'a página viu o envio falhar');

    // Aprovação → janela curta → clique final sai uma vez.
    await ex.publicar();
    await ex.agir({ tipo: 'clicar', x: c.x, y: c.y });
    await (await abaDoExecutor()).waitForFunction(() => document.querySelector('#resultado').textContent.includes('CP-123'), { timeout: 5000 });
    assert.equal(recebidos.length, 1, 'depois da aprovação, exatamente 1 alteração chegou');
    assert.deepEqual(JSON.parse(recebidos[0].corpo), { nome: 'BF10', desconto: '10' }, 'chegou o que foi digitado');
    const fim = await ex.print();
    assert.ok(fim.imagem.length > 1000, 'print de confirmação tirado');
    await ex.encerrar();
    assert.equal(ex.ativo(), false);
    assert.equal((await olho.pages()).some(p => p.url().includes('coupon')), false, 'aba do executor fechada');

    // ── Colaboração direcionada no Affiliate Center: busca por POST liberada, criação travada ──
    recebidos.length = 0;
    await ex.iniciar({ perfil: 'k1abc23', fluxo: 'colaboracao_direcionada' });
    c = await centro('#ir-afiliado'); await ex.agir({ tipo: 'clicar', x: c.x, y: c.y });
    await (await abaDoExecutor()).waitForSelector('#busca');
    c = await centro('#busca'); await ex.agir({ tipo: 'clicar', x: c.x, y: c.y });
    await ex.agir({ tipo: 'digitar', texto: 'ana' });
    c = await centro('#buscar'); await ex.agir({ tipo: 'clicar', x: c.x, y: c.y });
    await (await abaDoExecutor()).waitForFunction(() => document.querySelector('#achados').textContent.includes('3'), { timeout: 5000 });
    c = await centro('#criar'); await ex.agir({ tipo: 'clicar', x: c.x, y: c.y });
    await new Promise(r => setTimeout(r, 500));
    assert.deepEqual(recebidos.map(r => r.caminho), ['/api/v1/creator/search'], 'só a busca saiu; o convite ficou travado');
    await ex.encerrar();

    // ── Página inicial que não carrega: o executor recusa em vez de seguir numa aba em branco ──
    site.fora = true;
    await assert.rejects(ex.iniciar({ perfil: 'k1abc23', fluxo: 'cupom_vendedor' }), /não carregou/, 'Seller Center fora do ar não vira sessão');
    assert.equal(ex.ativo(), false, 'sessão não fica pendurada');
    site.fora = false;

    // ── Sessão expirada: o site manda para o login → a sessão é encerrada, nada mais é feito ──
    recebidos.length = 0;
    const exp = criarExecutor({ env });
    await exp.iniciar({ perfil: 'k1abc23', fluxo: 'cupom_vendedor' });
    const aba = await abaDoExecutor();
    await aba.goto('https://seller-br.tiktok.com/homepage?expirada=1').catch(() => {});
    await new Promise(r => setTimeout(r, 300));
    await assert.rejects(exp.agir({ tipo: 'esperar' }), /saiu do Seller Center/, 'sessão expirada para a execução');
    await assert.rejects(exp.print(), /saiu do Seller Center/);
    await exp.encerrar();

    console.log('OK — E2E do executor com Chrome real (cliques, rolagem, trava, aprovação, Affiliate Center, sessão expirada)');
  } finally {
    await olho.disconnect().catch(() => {});
    await navegador.close().catch(() => {});
    site.close(); ads.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
