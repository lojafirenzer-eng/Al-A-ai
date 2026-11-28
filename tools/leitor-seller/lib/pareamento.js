'use strict';
/**
 * Pareamento automático: ao ligar, o agente abre o painel da Mansory no navegador padrão com o código
 * no fragmento da URL (#parear=...). O fragmento fica só no navegador (não vai ao servidor); o painel
 * guarda o código, apaga o fragmento e abre a aba Cérebro. Só o endereço fixo do painel é aberto.
 */
const PAINEL = 'https://al-a-ai.vercel.app/admin';
const CODIGO = /^[A-Za-z0-9_-]{16,64}$/;

/** PURA. */
function urlPareamento(codigo) {
  if (!CODIGO.test(String(codigo || ''))) throw new Error('código de pareamento inválido');
  return `${PAINEL}#parear=${codigo}`;
}

/** Programa que abre a URL no navegador padrão, por sistema. PURA (sem shell: argumentos separados). */
function comandoAbrir(plataforma, url) {
  if (!String(url).startsWith(`${PAINEL}#parear=`)) throw new Error('só abre o painel da Mansory');
  if (plataforma === 'win32') return { cmd: 'rundll32', args: ['url.dll,FileProtocolHandler', url] };
  if (plataforma === 'darwin') return { cmd: 'open', args: [url] };
  return { cmd: 'xdg-open', args: [url] };
}

/** Abre o painel já pareado. Falhar aqui não derruba o agente (o código continua na janela). */
function abrirPainel(codigo, { plataforma = process.platform, spawn = require('child_process').spawn } = {}) {
  try {
    const { cmd, args } = comandoAbrir(plataforma, urlPareamento(codigo));
    const p = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    p.on('error', () => {});
    p.unref();
    return true;
  } catch {
    return false;
  }
}

module.exports = { PAINEL, urlPareamento, comandoAbrir, abrirPainel };
