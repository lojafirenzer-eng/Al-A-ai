'use strict';
/**
 * Leitor do Seller do TikTok Shop — uso:
 *   node index.js login     abre o Chrome para você entrar no Seller (feche a janela quando terminar)
 *   node index.js ler       lê os números (janela minimizada; captcha → aparece para você resolver)
 *   node index.js planilha  gera as planilhas (.csv) na pasta "planilhas"
 *   node index.js exportar  gera planilhas/mansory-videos.json para importar no painel da Mansory
 *   node index.js agente    deixa o painel admin da Mansory comandar o leitor (deixe a janela aberta)
 *
 * Para usar dentro de outra ferramenta: const seller = require('./lib/seller');
 *   await seller.abrirLogin();  await seller.lerVendas();  seller.lerTudo();
 */

const fs = require('fs');
const path = require('path');
const seller = require('./lib/seller');
const { montarExportacao } = require('./lib/exportar');

function exportarMansory() {
  const dados = montarExportacao(seller.lerTudo());
  if (!dados.videos.length && !dados.ads.length) {
    console.log('Ainda não tem nada lido. Rode primeiro o login e depois a leitura.');
    return null;
  }
  const pasta = path.join(__dirname, 'planilhas');
  fs.mkdirSync(pasta, { recursive: true });
  const arq = path.join(pasta, 'mansory-videos.json');
  fs.writeFileSync(arq, JSON.stringify(dados, null, 1));
  console.log(`Arquivo para a Mansory: ${arq} (${dados.videos.length} linhas de vídeo, ${dados.ads.length} de anúncio)`);
  console.log('No painel da Mansory: Importar dados do Seller -> escolha este arquivo.');
  return arq;
}

function csv(nome, linhas) {
  if (!linhas.length) return null;
  const cols = [...new Set(linhas.flatMap(l => Object.keys(l)))];
  const cel = v => { const s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const pasta = path.join(__dirname, 'planilhas');
  fs.mkdirSync(pasta, { recursive: true });
  const arq = path.join(pasta, nome);
  // ";" e BOM: abre certinho no Excel em português
  fs.writeFileSync(arq, '﻿' + [cols.join(';'), ...linhas.map(l => cols.map(c => cel(l[c])).join(';'))].join('\r\n'));
  return arq;
}

function planilhas() {
  const t = seller.lerTudo();
  const link = id => `https://www.tiktok.com/video/${id}`;
  const feitos = [
    csv('videos-28-dias.csv', Object.entries(t.vendas.videos || {}).map(([id, v]) => ({ video: id, link: link(id), vendas: v.gmv, pedidos: v.pedidos, itens: v.itens, ...((t.funil.videos || {})[id] || {}), lidoEm: v.em }))
      .sort((a, b) => (b.vendas || 0) - (a.vendas || 0))),
    csv('videos-7-dias.csv', Object.entries(t.vendas7d.videos || {}).map(([id, v]) => ({ video: id, link: link(id), vendas: v.gmv, pedidos: v.pedidos, itens: v.itens, ...((t.funil7d.videos || {})[id] || {}) }))
      .sort((a, b) => (b.vendas || 0) - (a.vendas || 0))),
    csv('vendas-por-dia.csv', t.porDia),
    csv('loja.csv', Object.values(t.loja.periodos || {})),
    csv('produtos-7-dias.csv', Object.values(t.produtos.produtos || {}).sort((a, b) => (b.vendas || 0) - (a.vendas || 0))),
    csv('anuncios.csv', Object.entries(t.anuncios.videos || {}).map(([id, v]) => { const { metricas, ...resto } = v; return { video: id, link: link(id), ...resto, ...(metricas || {}) }; })
      .sort((a, b) => (b.gmv || 0) - (a.gmv || 0))),
  ].filter(Boolean);
  if (!feitos.length) console.log('Ainda não tem nada lido. Rode primeiro o login e depois a leitura.');
  else { console.log('Planilhas prontas:'); for (const f of feitos) console.log('  ' + f); }
}

(async () => {
  const cmd = String(process.argv[2] || '').toLowerCase();
  if (cmd === 'login') {
    console.log('Abrindo o Chrome. Entre no Seller, resolva o captcha se pedir,');
    console.log('abra "Análise de dados > Vídeos" e depois FECHE a janela.');
    const r = await seller.abrirLogin();
    console.log(r.logado ? `Pronto, login guardado. (${r.videos} vídeos vistos)` : 'A janela fechou, mas não vi o login. Tente de novo.');
  } else if (cmd === 'ler') {
    console.log('Lendo o Seller (demora uns minutos; a janela fica minimizada)...');
    const r = await seller.lerVendas({ completa: process.argv[3] !== 'rapido' });
    if (r.erro || r.pulou) { console.log('Não deu: ' + (r.erro || r.pulou)); process.exitCode = 1; }
    else { console.log(`Pronto: ${r.videos} vídeos, ${r.anuncios} criativos de anúncio, em ${r.duracaoS} s.`); planilhas(); exportarMansory(); }
  } else if (cmd === 'planilha') {
    planilhas();
  } else if (cmd === 'exportar') {
    exportarMansory();
  } else if (cmd === 'agente') {
    // Configuração opcional do AdsPower (ADSPOWER_URL, ADSPOWER_API_KEY) num .env AO LADO deste arquivo (nunca vai para o Git).
    try { process.loadEnvFile(require('path').join(__dirname, '.env')); } catch { /* sem .env: usa o padrão */ }
    const { criarAgente } = require('./lib/agente');
    const agente = criarAgente({ seller, montarExportacao, captura: require('./lib/captura'), adspower: require('./lib/adspower'), executor: require('./lib/execucao').criarExecutor() });
    const porta = await agente.iniciar();
    console.log('');
    console.log('  AGENTE DO LEITOR LIGADO (deixe esta janela aberta)');
    console.log(`  Endereço local: http://127.0.0.1:${porta}`);
    console.log(`  Código de pareamento: ${agente.token()}`);
    console.log('');
    // Abre o painel já pareado no navegador padrão (MANSORY_NAO_ABRIR_PAINEL=1 desliga).
    const abriu = !process.env.MANSORY_NAO_ABRIR_PAINEL && require('./lib/pareamento').abrirPainel(agente.token());
    if (abriu) {
      console.log('  O painel da Mansory foi aberto no navegador e já se conecta sozinho.');
      console.log('  (Se ele não abrir, no painel: Cérebro (Leitor) -> cole o código acima -> Conectar.)');
    } else {
      console.log('  No painel admin da Mansory: Cérebro (Leitor) -> cole o código acima -> Conectar.');
    }
    console.log('  Para desligar, feche esta janela.');
    await new Promise(() => {});
  } else {
    console.log('Use: node index.js login | ler | planilha | exportar | agente');
  }
})().catch(e => { console.error('Erro: ' + e.message); process.exitCode = 1; });
