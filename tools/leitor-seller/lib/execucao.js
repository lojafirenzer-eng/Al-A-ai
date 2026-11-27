'use strict';
/**
 * EXECUTOR DE PUBLICAÇÃO (Mansory Intelligence, entrega 2).
 * O painel admin conduz: print → Claude escolhe UMA ação → este executor faz a ação numa aba do perfil AdsPower.
 *
 * Travas:
 *  - Fluxos só da lista FLUXOS; a aba só pode ficar em domínios do Seller Center/Affiliate Center.
 *  - Ações só da lista (clicar, digitar, tecla, rolar, esperar), validadas. Nenhuma recebe URL, arquivo ou código.
 *  - A trava de rede fica em LEITURA o tempo todo (nada é criado/alterado no TikTok), até o admin aprovar:
 *    só então `publicar()` abre uma janela curta (90 s, até 5 alterações, só nos domínios permitidos).
 *  - Uma sessão por vez; a aba é nova e é fechada no fim; o perfil do AdsPower nunca é fechado.
 *  - Ritmo humano entre ações; sem disfarce/anti-detecção.
 */

const seller = require('./seller');
const adspower = require('./adspower');

const INICIO = 'https://seller-br.tiktok.com/homepage';
const FLUXOS = Object.freeze({
  colaboracao_direcionada: INICIO,
  cupom_vendedor: INICIO,
});
// Tamanho da aba = tamanho do print = espaço das coordenadas do Claude. Múltiplo de 28 e ≤ 1568 tokens
// visuais, para a API NÃO reduzir a imagem (redução desalinha os cliques). 48 × 30 = 1440 tokens.
const LARGURA = 1344;
const ALTURA = 840;
const TELA = Object.freeze({ largura: LARGURA, altura: ALTURA });
/** Tokens visuais que a API cobra por uma imagem (blocos de 28 px). PURA. */
const tokensVisuais = (w, h) => Math.ceil(w / 28) * Math.ceil(h / 28);
const TECLAS = new Set(['Enter', 'Tab', 'Escape', 'Backspace']);
const JANELA_MS = 90_000;
const MAX_ALTERACOES = 5;

function dominioPermitido(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  const h = u.hostname.toLowerCase();
  return h === 'seller-br.tiktok.com' || /^affiliate(-[a-z0-9]+)?\.tiktok\.com$/.test(h);
}

function validarAcao(a) {
  if (!a || typeof a !== 'object') return { ok: false, erro: 'ação ausente' };
  const inteiro = (v, max) => Number.isInteger(v) && v >= 0 && v < max;
  switch (a.tipo) {
    case 'clicar':
      return inteiro(a.x, LARGURA) && inteiro(a.y, ALTURA) ? { ok: true, acao: { tipo: 'clicar', x: a.x, y: a.y } } : { ok: false, erro: 'coordenada fora da tela' };
    case 'digitar':
      return typeof a.texto === 'string' && a.texto.length > 0 && a.texto.length <= 500 ? { ok: true, acao: { tipo: 'digitar', texto: a.texto } } : { ok: false, erro: 'texto inválido' };
    case 'tecla':
      return TECLAS.has(a.nome) ? { ok: true, acao: { tipo: 'tecla', nome: a.nome } } : { ok: false, erro: 'tecla não permitida' };
    case 'rolar':
      return a.direcao === 'cima' || a.direcao === 'baixo' ? { ok: true, acao: { tipo: 'rolar', direcao: a.direcao } } : { ok: false, erro: 'direção inválida' };
    case 'esperar':
      return { ok: true, acao: { tipo: 'esperar' } };
    default:
      return { ok: false, erro: 'ação não permitida' };
  }
}

/**
 * Na aba de publicação a trava vale para TODO host do TikTok (Seller Center, Affiliate Center, APIs),
 * não só para os hosts da loja como na leitura — a colaboração direcionada é criada no Affiliate Center.
 */
function hostTravado(host) {
  return seller.HOST_TIKTOK.test(host) && !seller.SUBDOMINIO_INFRA.test(host);
}

/** Trava de rede da aba de publicação. PURA (relógio injetável). */
function criarTrava({ agora = Date.now } = {}) {
  let abertaAte = 0;
  let usadas = 0;
  const modo = () => (agora() < abertaAte && usadas < MAX_ALTERACOES ? 'publicacao' : 'leitura');
  return {
    modo,
    abrirPublicacao() { abertaAte = agora() + JANELA_MS; usadas = 0; },
    fecharPublicacao() { abertaAte = 0; },
    permitir({ metodo = 'GET', url = '' } = {}) {
      const d = seller.decidir({ metodo, url, modo: 'leitura', loja: hostTravado });
      if (d.permitir) return d;
      if (modo() === 'publicacao' && dominioPermitido(url)) {
        usadas += 1;
        return { permitir: true, motivo: `publicação aprovada (${usadas}/${MAX_ALTERACOES})` };
      }
      return { permitir: false, motivo: d.motivo || 'alteração bloqueada até a aprovação do admin' };
    },
  };
}

const pausa = (min, max) => new Promise(r => setTimeout(r, min + Math.random() * (max - min)));
function semConsulta(url) { try { const u = new URL(url); return `${u.protocol}//${u.host}${u.pathname}`; } catch { return ''; } }

function criarExecutor({ env = process.env } = {}) {
  let s = null; // { browser, page, trava, fluxo, encerrada, motivo }

  async function encerrar() {
    if (!s) return { ok: true };
    const atual = s; s = null;
    if (atual.page) await atual.page.close().catch(() => {});
    try { atual.browser.disconnect(); } catch { /* ok */ }
    return { ok: true };
  }

  function exigirSessao() {
    if (!s) { const e = new Error('sem sessão'); e.status = 409; throw e; }
    if (s.encerrada) { const e = new Error(s.motivo || 'sessão encerrada'); e.status = 409; throw e; }
  }

  return {
    ativo: () => Boolean(s),
    async iniciar({ perfil, fluxo }) {
      if (s) { const e = new Error('já existe uma sessão de publicação'); e.status = 409; throw e; }
      const base = adspower.adsBase(env);
      const { ws } = await adspower.abrirPerfil({ base, chave: env.ADSPOWER_API_KEY || '', id: perfil });
      const puppeteer = require('puppeteer-core');
      const browser = await puppeteer.connect({ browserWSEndpoint: ws, defaultViewport: null });
      const page = await browser.newPage();
      const trava = criarTrava();
      s = { browser, page, trava, fluxo, encerrada: false, motivo: '' };
      await page.setViewport({ width: LARGURA, height: ALTURA });
      await page.setRequestInterception(true);
      page.on('request', req => {
        if (req.isInterceptResolutionHandled && req.isInterceptResolutionHandled()) return;
        const d = trava.permitir({ metodo: req.method(), url: req.url() });
        if (!d.permitir) {
          seller.registrar({ tipo: 'bloqueado', origem: 'publicacao', metodo: req.method(), url: req.url(), motivo: d.motivo });
          return req.abort('blockedbyclient').catch(() => {});
        }
        if (/publicação aprovada/.test(d.motivo || '')) seller.registrar({ tipo: 'alteracao-aprovada', url: req.url() });
        return req.continue().catch(() => {});
      });
      page.on('framenavigated', f => {
        if (!s || f !== page.mainFrame()) return;
        const url = f.url();
        if (url && url !== 'about:blank' && !dominioPermitido(url)) {
          s.encerrada = true;
          s.motivo = `a aba saiu do Seller Center (${semConsulta(url)})`;
          seller.registrar({ tipo: 'publicacao-fora', url: semConsulta(url) });
        }
      });
      // networkidle2 pode estourar em páginas com conexões longas: o critério é onde a aba ficou.
      await page.goto(FLUXOS[fluxo], { waitUntil: 'networkidle2', timeout: 45_000 }).catch(() => {});
      if (!dominioPermitido(page.url()) || s.encerrada) {
        const motivo = s.encerrada ? s.motivo : 'o Seller Center não carregou';
        await encerrar();
        const e = new Error(motivo); e.status = 502; throw e;
      }
      seller.registrar({ tipo: 'publicacao-inicio', fluxo, url: semConsulta(page.url()) });
      return { endereco: semConsulta(page.url()) };
    },
    async print() {
      exigirSessao();
      const imagem = await s.page.screenshot({ type: 'jpeg', quality: 70, encoding: 'base64' });
      return { imagem, endereco: semConsulta(s.page.url()), titulo: String(await s.page.title().catch(() => '')).slice(0, 200) };
    },
    async agir(acao) {
      exigirSessao();
      const p = s.page;
      if (acao.tipo === 'clicar') await p.mouse.click(acao.x, acao.y, { delay: 40 + Math.random() * 80 });
      else if (acao.tipo === 'digitar') await p.keyboard.type(acao.texto, { delay: 40 + Math.random() * 50 });
      else if (acao.tipo === 'tecla') await p.keyboard.press(acao.nome);
      else if (acao.tipo === 'rolar') await p.mouse.wheel({ deltaY: acao.direcao === 'baixo' ? 600 : -600 });
      seller.registrar({ tipo: 'publicacao-acao', acao: acao.tipo });
      await pausa(1000, 3000);
      if (s.encerrada) { const e = new Error(s.motivo); e.status = 409; throw e; }
      return { endereco: semConsulta(p.url()) };
    },
    async publicar() {
      exigirSessao();
      s.trava.abrirPublicacao();
      seller.registrar({ tipo: 'publicacao-aprovada', fluxo: s.fluxo });
      return { ok: true, janelaSegundos: JANELA_MS / 1000, maxAlteracoes: MAX_ALTERACOES };
    },
    encerrar,
  };
}

module.exports = { TELA, tokensVisuais, FLUXOS, dominioPermitido, validarAcao, criarTrava, criarExecutor };
