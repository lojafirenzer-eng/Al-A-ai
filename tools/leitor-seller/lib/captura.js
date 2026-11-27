'use strict';
/**
 * CAPTURA DE TELA (Mansory Intelligence): abre uma página FIXA do Seller Center no perfil do AdsPower
 * e devolve o print + o texto visível. Só leitura:
 *  - páginas só da lista PAGINAS (o painel nunca manda endereço);
 *  - toda requisição da aba passa pela trava `decidir` (modo leitura): alteração é bloqueada;
 *  - nenhum clique, nenhum formulário;
 *  - abre uma ABA NOVA e a fecha no fim; nunca fecha o navegador/perfil (só se desconecta).
 * Se cair em login/verificação, para e avisa: quem entra na loja é o operador, no AdsPower.
 */

const seller = require('./seller');
const adspower = require('./adspower');

const DOMINIO = 'seller-br.tiktok.com';
const PAGINAS = Object.freeze({
  produtos: `https://${DOMINIO}/product/manage`,
});
const MAX_TEXTO = 20_000;

function ehTelaDeLogin(pathname) {
  return /login|register|signup|passport|verify|security/i.test(String(pathname || ''));
}

/** Onde a aba parou: 'ok' (Seller Center), 'login' (entrar/verificar) ou 'falhou' (não carregou). PURA. */
function classificarDestino(url) {
  let u;
  try { u = new URL(url); } catch { return 'falhou'; }
  if (!/^https?:$/.test(u.protocol)) return 'falhou';
  const tiktok = u.hostname === DOMINIO || /(^|\.)tiktok(shop|globalshop)?\.com$/i.test(u.hostname);
  if (!tiktok) return 'falhou';
  if (ehTelaDeLogin(u.pathname)) return 'login';
  return u.hostname === DOMINIO ? 'ok' : 'falhou';
}

function semConsulta(url) {
  try { const u = new URL(url); return `${u.protocol}//${u.host}${u.pathname}`; } catch { return ''; }
}

async function capturar({ perfil, pagina }, { env = process.env } = {}) {
  if (!adspower.perfilValido(perfil)) throw new Error('perfil inválido');
  const destino = PAGINAS[pagina];
  if (!destino) throw new Error('página fora da lista');

  const base = adspower.adsBase(env);
  const { ws } = await adspower.abrirPerfil({ base, chave: env.ADSPOWER_API_KEY || '', id: perfil });
  const puppeteer = require('puppeteer-core');
  const browser = await puppeteer.connect({ browserWSEndpoint: ws, defaultViewport: null });
  let page = null;
  try {
    page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.setRequestInterception(true);
    page.on('request', req => {
      if (req.isInterceptResolutionHandled && req.isInterceptResolutionHandled()) return;
      const d = seller.decidir({ metodo: req.method(), url: req.url(), modo: 'leitura' });
      if (!d.permitir) {
        seller.registrar({ tipo: 'bloqueado', origem: 'captura', metodo: req.method(), url: req.url(), motivo: d.motivo });
        return req.abort('blockedbyclient').catch(() => {});
      }
      return req.continue().catch(() => {});
    });
    await page.goto(destino, { waitUntil: 'networkidle2', timeout: 45_000 }).catch(() => {});
    await new Promise(r => setTimeout(r, 2000));
    const destinoFinal = classificarDestino(page.url());
    const capturadoEm = new Date().toISOString();
    const endereco = semConsulta(page.url());
    const titulo = String(await page.title().catch(() => '')).slice(0, 200);
    seller.registrar({ tipo: 'captura', pagina, url: endereco });
    if (destinoFinal === 'login') return { sessao: 'precisa_login', endereco, titulo, capturadoEm };
    if (destinoFinal === 'falhou') throw new Error('A página do Seller Center não carregou (rede ou tempo esgotado). Tente de novo.');
    const imagem = await page.screenshot({ type: 'jpeg', quality: 75, encoding: 'base64' });
    const texto = String(await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => '')).slice(0, MAX_TEXTO);
    return { sessao: 'ok', imagem, texto, endereco, titulo, capturadoEm };
  } finally {
    if (page) await page.close().catch(() => {});
    browser.disconnect();
  }
}

module.exports = { PAGINAS, ehTelaDeLogin, classificarDestino, capturar };
