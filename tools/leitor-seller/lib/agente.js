'use strict';
/**
 * AGENTE LOCAL: deixa o painel admin da Mansory comandar o Leitor do Seller neste PC.
 *
 * Segurança:
 *  - Escuta SÓ em 127.0.0.1 (nada de fora do computador alcança o agente).
 *  - Toda chamada exige o CÓDIGO DE PAREAMENTO (mostrado ao abrir o agente; fica em dados/agente.json).
 *  - Só aceita chamadas vindas do site da Mansory (lista fixa de origens).
 *  - Comandos FIXOS: status, abrir login, ler, exportação, registro, agendamento, perfis do AdsPower e
 *    captura de tela de uma página da LISTA FIXA (lib/captura.js). Não existe comando para abrir endereço
 *    qualquer, rodar programa ou ler arquivo arbitrário.
 *  - Executor de publicação (lib/execucao.js): fluxos FIXOS, ações validadas, trava de leitura até o admin
 *    aprovar; a aprovação abre só uma janela curta de alterações.
 *  - O login do TikTok (dados/navegador) nunca é enviado: só números saem daqui.
 */

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');

const PORTA_PADRAO = 47321;
const ORIGENS_FIXAS = new Set(['https://al-a-ai.vercel.app', 'http://localhost:3000', 'http://127.0.0.1:3000']);
const ORIGEM_PREVIEW = /^https:\/\/al-a-ai-[a-z0-9-]{1,80}-mansory4\.vercel\.app$/;
const MAX_CORPO = 4 * 1024;

// ── Funções PURAS (testadas) ────────────────────────────────────────────────────────────────────
function origemPermitida(origem) {
  if (!origem || typeof origem !== 'string') return false;
  return ORIGENS_FIXAS.has(origem) || ORIGEM_PREVIEW.test(origem);
}

function horarioValido(h) {
  return h === null || h === '' || (typeof h === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(h));
}

/** HH:MM e AAAA-MM-DD no fuso de Brasília. */
function agoraBR(ms = Date.now()) {
  const iso = new Date(ms - 3 * 3600_000).toISOString();
  return { dia: iso.slice(0, 10), hora: iso.slice(11, 16) };
}

/** Hora de rodar a leitura agendada? (uma vez por dia, a partir do horário marcado) */
function deveRodarAgendada({ horario, ultimoDia, ms = Date.now() }) {
  if (!horario || !horarioValido(horario)) return false;
  const { dia, hora } = agoraBR(ms);
  return ultimoDia !== dia && hora >= horario;
}

function tokensIguais(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// ── Estado do agente ────────────────────────────────────────────────────────────────────────────
function criarAgente({ seller, montarExportacao, captura = null, adspower = null, executor = null, porta = PORTA_PADRAO, log = console.log } = {}) {
  const arqAgente = () => path.join(seller.dir(), 'agente.json');
  function lerAgente() {
    try { return JSON.parse(fs.readFileSync(arqAgente(), 'utf8')); } catch { return {}; }
  }
  function gravarAgente(mudancas) {
    const atual = { ...lerAgente(), ...mudancas };
    fs.mkdirSync(seller.dir(), { recursive: true });
    fs.writeFileSync(arqAgente(), JSON.stringify(atual, null, 1));
    return atual;
  }
  let cfg = lerAgente();
  if (!cfg.token) cfg = gravarAgente({ token: crypto.randomBytes(18).toString('base64url') });

  const tarefa = { rodando: null, desde: null, ultimo: null };

  async function executar(tipo, fn) {
    if (tarefa.rodando) return { ok: false, erro: `já está rodando: ${tarefa.rodando}` };
    tarefa.rodando = tipo;
    tarefa.desde = new Date().toISOString();
    (async () => {
      try {
        const r = await fn();
        tarefa.ultimo = { tipo, em: new Date().toISOString(), resultado: r };
      } catch (e) {
        tarefa.ultimo = { tipo, em: new Date().toISOString(), resultado: { erro: String(e && e.message || e).slice(0, 200) } };
      } finally {
        tarefa.rodando = null;
        tarefa.desde = null;
      }
    })();
    return { ok: true, iniciado: tipo };
  }

  function status() {
    const c = seller.lerConfig();
    const a = lerAgente();
    return {
      agente: 'leitor-seller', versao: 1,
      rodando: tarefa.rodando, desde: tarefa.desde, ultimaTarefa: tarefa.ultimo,
      logadoEm: c.logadoEm, ultimaLeitura: c.ultimaLeitura, ultimoErro: c.ultimoErro,
      agendamento: { horario: a.horarioDiario || null, ultimoDia: a.ultimoDiaAgendado || null },
    };
  }

  function ultimasLinhasLog(n = 40) {
    try {
      const linhas = fs.readFileSync(path.join(seller.dir(), 'acessos.log'), 'utf8').trim().split('\n');
      return linhas.slice(-Math.min(Math.max(n, 1), 200)).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    } catch { return []; }
  }

  // Leitura agendada (uma vez por dia).
  const relogio = setInterval(() => {
    const a = lerAgente();
    if (tarefa.rodando || !deveRodarAgendada({ horario: a.horarioDiario, ultimoDia: a.ultimoDiaAgendado })) return;
    gravarAgente({ ultimoDiaAgendado: agoraBR().dia });
    log('[agente] leitura agendada começando');
    void executar('leitura agendada', () => seller.lerVendas({ completa: true }));
  }, 60_000);
  relogio.unref && relogio.unref();

  function responder(res, codigo, corpo, origem) {
    const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    if (origem) { h['access-control-allow-origin'] = origem; h.vary = 'Origin'; }
    res.writeHead(codigo, h);
    res.end(JSON.stringify(corpo));
  }

  function lerCorpo(req) {
    return new Promise((resolve) => {
      let tam = 0; const partes = [];
      req.on('data', c => { tam += c.length; if (tam > MAX_CORPO) { req.destroy(); resolve(null); } else partes.push(c); });
      req.on('end', () => { try { resolve(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); } catch { resolve(null); } });
      req.on('error', () => resolve(null));
    });
  }

  const servidor = http.createServer(async (req, res) => {
    const origem = req.headers.origin;
    // Sem origem = chamada fora do navegador (curl, outro programa): recusada.
    if (!origemPermitida(origem)) return responder(res, 403, { erro: 'origem não permitida' });
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': origem,
        'access-control-allow-methods': 'GET, POST',
        'access-control-allow-headers': 'content-type, x-mansory-token',
        'access-control-allow-private-network': 'true',
        'access-control-max-age': '600',
        vary: 'Origin',
      });
      return res.end();
    }
    if (!tokensIguais(req.headers['x-mansory-token'], lerAgente().token)) {
      return responder(res, 401, { erro: 'código de pareamento inválido' }, origem);
    }
    const rota = `${req.method} ${(req.url || '').split('?')[0]}`;
    try {
      switch (rota) {
        case 'GET /status': return responder(res, 200, status(), origem);
        case 'GET /registro': return responder(res, 200, { eventos: ultimasLinhasLog(Number(new URL(req.url, 'http://x').searchParams.get('n')) || 40) }, origem);
        case 'GET /exportacao': return responder(res, 200, montarExportacao(seller.lerTudo()), origem);
        case 'POST /login': return responder(res, 202, await executar('login', () => seller.abrirLogin()), origem);
        case 'POST /ler': {
          const corpo = await lerCorpo(req);
          if (corpo === null) return responder(res, 400, { erro: 'corpo inválido' }, origem);
          const completa = corpo.completa !== false;
          return responder(res, 202, await executar(completa ? 'leitura completa' : 'leitura rápida', () => seller.lerVendas({ completa })), origem);
        }
        case 'POST /agendamento': {
          const corpo = await lerCorpo(req);
          if (!corpo || !horarioValido(corpo.horario)) return responder(res, 400, { erro: 'horário inválido (use HH:MM)' }, origem);
          const a = gravarAgente({ horarioDiario: corpo.horario || null });
          return responder(res, 200, { horario: a.horarioDiario || null }, origem);
        }
        case 'GET /adspower/perfis': {
          if (!adspower) return responder(res, 404, { erro: 'comando desconhecido' }, origem);
          const ads = require('./adspower');
          const perfis = await adspower.listarPerfis({ base: ads.adsBase(), chave: process.env.ADSPOWER_API_KEY || '' });
          return responder(res, 200, { perfis }, origem);
        }
        case 'POST /captura': {
          if (!captura) return responder(res, 404, { erro: 'comando desconhecido' }, origem);
          const corpo = await lerCorpo(req);
          const { PAGINAS } = require('./captura');
          const { perfilValido } = require('./adspower');
          if (!corpo || !perfilValido(corpo.perfil) || !Object.prototype.hasOwnProperty.call(PAGINAS, corpo.pagina)) {
            return responder(res, 400, { erro: 'perfil ou página inválidos' }, origem);
          }
          if (tarefa.rodando || (executor && executor.ativo())) return responder(res, 409, { erro: `já está rodando: ${tarefa.rodando || 'publicação'}` }, origem);
          tarefa.rodando = 'captura'; tarefa.desde = new Date().toISOString();
          try {
            const r = await captura.capturar({ perfil: corpo.perfil, pagina: corpo.pagina });
            tarefa.ultimo = { tipo: 'captura', em: new Date().toISOString(), resultado: { sessao: r.sessao, pagina: corpo.pagina } };
            return responder(res, 200, r, origem);
          } finally {
            tarefa.rodando = null; tarefa.desde = null;
          }
        }
        case 'POST /execucao/iniciar':
        case 'POST /execucao/print':
        case 'POST /execucao/acao':
        case 'POST /execucao/publicar':
        case 'POST /execucao/encerrar': {
          if (!executor) return responder(res, 404, { erro: 'comando desconhecido' }, origem);
          const corpo = await lerCorpo(req);
          if (corpo === null) return responder(res, 400, { erro: 'corpo inválido' }, origem);
          const { FLUXOS, validarAcao } = require('./execucao');
          const { perfilValido } = require('./adspower');
          const passo = rota.slice('POST /execucao/'.length);
          try {
            if (passo === 'iniciar') {
              if (!perfilValido(corpo.perfil) || !Object.prototype.hasOwnProperty.call(FLUXOS, corpo.fluxo)) {
                return responder(res, 400, { erro: 'perfil ou fluxo inválidos' }, origem);
              }
              if (executor.ativo() || tarefa.rodando) return responder(res, 409, { erro: 'já existe uma tarefa em andamento' }, origem);
              return responder(res, 200, await executor.iniciar({ perfil: corpo.perfil, fluxo: corpo.fluxo }), origem);
            }
            if (passo === 'encerrar') return responder(res, 200, await executor.encerrar(), origem);
            if (!executor.ativo()) return responder(res, 409, { erro: 'sem sessão de publicação' }, origem);
            if (passo === 'print') return responder(res, 200, await executor.print(), origem);
            if (passo === 'publicar') return responder(res, 200, await executor.publicar(), origem);
            const v = validarAcao(corpo.acao);
            if (!v.ok) return responder(res, 400, { erro: v.erro }, origem);
            return responder(res, 200, await executor.agir(v.acao), origem);
          } catch (e) {
            return responder(res, e && e.status === 409 ? 409 : 500, { erro: String(e && e.message || e).slice(0, 200) }, origem);
          }
        }
        default: return responder(res, 404, { erro: 'comando desconhecido' }, origem);
      }
    } catch (e) {
      return responder(res, 500, { erro: String(e && e.message || e).slice(0, 200) }, origem);
    }
  });

  return {
    token: () => lerAgente().token,
    iniciar: () => new Promise((resolve, reject) => {
      servidor.once('error', reject);
      servidor.listen(porta, '127.0.0.1', () => resolve(servidor.address().port));
    }),
    parar: () => new Promise(r => { clearInterval(relogio); servidor.close(() => r()); }),
  };
}

module.exports = { criarAgente, PORTA_PADRAO, _test: { origemPermitida, horarioValido, deveRodarAgendada, agoraBR, tokensIguais } };
