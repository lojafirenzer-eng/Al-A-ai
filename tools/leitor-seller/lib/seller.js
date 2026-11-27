'use strict';
/**
 * LEITOR DO SELLER (seller-br.tiktok.com): vendas e números por vídeo, totais da loja, análise de
 * produto e criativos dos anúncios GMV Max. Tudo lido do painel, no navegador deste computador.
 *
 * SÓ LEITURA. As travas:
 *  1. Navegador PRÓPRIO (perfil em dados/navegador), sem porta de controle aberta (pipe).
 *  2. Trava de rede: na leitura automática todo pedido passa por `decidir`. Nos dados da loja só passa
 *     consulta; qualquer coisa com cara de alteração (criar, editar, apagar, enviar, confirmar,
 *     reembolsar, sacar…) é BLOQUEADA, mesmo que o próprio site tente.
 *  3. A ferramenta NUNCA clica no Seller. Ela só abre a página e rola a tela.
 *  4. Guarda só números (ID do vídeo, vendas, pedidos, views…). Nada de nome, endereço, telefone ou
 *     e-mail de cliente. Tudo fica neste computador, na pasta dados/.
 *  5. Registro de acessos (dados/acessos.log): cada página aberta e cada pedido bloqueado.
 *  6. O login é feito por VOCÊ, na janela que a ferramenta abre.
 *
 * Como funciona: a página do Seller pede os dados ao servidor dele (respostas JSON). A ferramenta
 * escuta essas respostas e tira só os números. Para a lista de vídeos, repete a MESMA consulta que a
 * página fez (só leitura) para 28 e 7 dias, página por página.
 */

const fs = require('fs');
const path = require('path');

const DOMINIO = 'seller-br.tiktok.com';
const URL_INICIO = `https://${DOMINIO}/`;
const URL_VIDEOS = `https://${DOMINIO}/compass/video-analytics/video-details`;   // vendas por vídeo (igual em toda loja)
const URL_LOJA = `https://${DOMINIO}/homepage`;                                     // totais da loja
const URL_PRODUTOS = `https://${DOMINIO}/compass/product-analysis`;                 // análise de produto
const URL_CRIATIVOS = `https://${DOMINIO}/ads-creation/manage-analyze?reporting_type=video`;
const LOGIN_MAX_MS = 30 * 60_000;
const LOG_MAX_BYTES = 2 * 1024 * 1024;

let _dir = path.join(__dirname, '..', 'dados');
function dir() { return _dir; }
function usarPasta(p) { _dir = p; }
function lerJson(nome, padrao) { try { return JSON.parse(fs.readFileSync(path.join(dir(), nome), 'utf8')); } catch { return padrao; } }
function gravarJson(nome, v) {
  fs.mkdirSync(dir(), { recursive: true });
  const alvo = path.join(dir(), nome);
  const tmp = `${alvo}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(v, null, 1));
  fs.renameSync(tmp, alvo);
  return v;
}

const CONFIG_PADRAO = { paginaVideos: null, logadoEm: null, ultimaLeitura: null, ultimoErro: null };
function lerConfig() { return { ...CONFIG_PADRAO, ...lerJson('config.json', {}) }; }
function gravarConfig(mudancas) { return gravarJson('config.json', { ...lerConfig(), ...mudancas }); }

// ── Registro de acessos ─────────────────────────────────────────────────────────────────────────
function semConsulta(url) { try { const u = new URL(url); return `${u.protocol}//${u.host}${u.pathname}`; } catch { return String(url).split('?')[0].slice(0, 300); } }
function registrar(ev, { arquivo = path.join(dir(), 'acessos.log') } = {}) {
  try {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    try {
      if (fs.statSync(arquivo).size > LOG_MAX_BYTES) {
        const linhas = fs.readFileSync(arquivo, 'utf8').split('\n');
        fs.writeFileSync(arquivo, linhas.slice(Math.floor(linhas.length / 2)).join('\n'));
      }
    } catch { /* ainda não existe */ }
    const linha = { em: new Date().toISOString(), ...ev };
    if (linha.url) linha.url = semConsulta(linha.url);   // sem o "?…" (pode ter código de sessão)
    fs.appendFileSync(arquivo, JSON.stringify(linha) + '\n');
  } catch { /* registro nunca derruba a leitura */ }
}

// ── Trava de rede (PURA) ────────────────────────────────────────────────────────────────────────
const METODOS_LEITURA = new Set(['GET', 'HEAD', 'OPTIONS']);
const ESCRITA = /(create|update|delete|remove|edit|save|submit|cancel|confirm|ship|refund|withdraw|bind|publish|upload|apply|approve|reject|send|modify|change|operate|accept|reply|invite|pay(?!load)|transfer|import|export|activate|deactivate|enable|disable|(^|[/_-])set([/_-]|$)|(^|[/_-])add([/_-]|$))/i;
// Em GET (que por regra só lê) bloqueia só o que é claramente ação — a lista larga quebraria a
// página por engano ("credit" contém "edit", "exchange" contém "change").
const ESCRITA_GET = /(^|[/_-])(delete|remove|cancel|refund|withdraw|transfer|submit|confirm|ship|publish|create|update)/i;
const AUTENTICACAO = /(passport|login|captcha|verify|sso|account\/(info|check))/i;
const HOST_TIKTOK = /(^|\.)(tiktok\.com|tiktokshop\.com|tiktokglobalshop\.com|tiktokv\.com|tiktokv\.eu|tiktokv\.us|byteoversea\.com|ibytedtos\.com|byteintlapi\.com|tiktokw\.eu)$/i;
// Infraestrutura do TikTok (captcha, verificação, medição). Sem ela o captcha do login falha.
const SUBDOMINIO_INFRA = /^(mon|mcs|[a-z0-9]+-mcs|mon-[a-z0-9]+|verify[a-z0-9-]*|vcs[a-z0-9-]*|api-verification[a-z0-9-]*|analytics)\./i;
const CAMINHO_INFRA = /(\/captcha\/|\/verify\b|\/vc\/setting|\/webid\b|\/monitor_browser\/collect|\/api\/v2\/pixel)/i;

/** Endereço onde moram os DADOS DA LOJA (pedidos, produtos, finanças). Só aqui a trava age. PURA. */
function ehLoja(host) {
  if (host === DOMINIO) return true;
  return /(^|\.)(tiktokshop\.com|tiktokglobalshop\.com)$/i.test(host) && !SUBDOMINIO_INFRA.test(`${host}`);
}

/**
 * Este pedido pode sair do navegador? PURA. `modo`: 'login' | 'leitura'.
 * Na janela de login nada é bloqueado: é você mexendo, como num Chrome normal. Na leitura
 * automática a trava age nos dados da loja: lá passa só consulta.
 */
function decidir({ metodo = 'GET', url = '', modo = 'leitura', loja = ehLoja } = {}) {
  let u;
  try { u = new URL(url); } catch { return { permitir: false, motivo: 'endereço inválido' }; }
  if (u.protocol === 'data:' || u.protocol === 'blob:') return { permitir: true };
  if (!/^(https?|wss?):$/.test(u.protocol)) return { permitir: false, motivo: 'endereço fora da web' };
  if (modo === 'login') return { permitir: true, motivo: 'você no controle' };
  const m = String(metodo).toUpperCase();
  let caminho;
  try { caminho = decodeURIComponent(u.pathname); } catch { caminho = u.pathname; }
  if (!loja(u.hostname.toLowerCase())) return { permitir: true };
  const ehApi = /\/api\//i.test(caminho) || /^api/i.test(u.hostname);
  if (METODOS_LEITURA.has(m)) {
    if (ehApi && ESCRITA_GET.test(caminho)) return { permitir: false, motivo: 'pedido com cara de alteração' };
    return { permitir: true };
  }
  if (m !== 'POST') return { permitir: false, motivo: `${m} bloqueado` };       // PUT/PATCH/DELETE nunca
  if (CAMINHO_INFRA.test(caminho) || AUTENTICACAO.test(caminho) || /\/ttwid\//i.test(caminho)) return { permitir: true, motivo: 'segurança do site' };
  // A página faz muitas consultas por POST; bloqueia só o que tem nome de ALTERAÇÃO.
  if (ESCRITA.test(caminho)) return { permitir: false, motivo: 'alteração bloqueada' };
  return { permitir: true, motivo: 'consulta' };
}

// ── Extração (PURA) ─────────────────────────────────────────────────────────────────────────────
const CHAVE_ID = /^(video_?id|item_?id|aweme_?id|videoId|itemId|awemeId)$/i;
const CHAVE_GMV = /(gmv|revenue|sales_?amount|sale_?amount|valor)/i;
const CHAVE_PEDIDOS = /^((paid|sku|video|attributed)_?)?orders?(_?(cnt|count|num|number))?$|^pedidos$/i;
const CHAVE_ITENS = /^((video|attributed)_?)?(items?_?sold|units?_?sold|products?_?sold)(_?(cnt|count|num))?$|^sold_?(cnt|count|num|items?)$|^itens$/i;

/** "R$ 1.234,56" | "1234.56" | 1234.56 | {amount|value: …} → número. */
function numero(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'object') return numero(v.amount ?? v.value ?? v.val ?? v.format_amount ?? null);
  let s = String(v).replace(/[^\d.,-]/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Procura, no objeto e um nível abaixo, um campo cujo NOME bate com `re`. Só números saem daqui. */
function campo(o, re) {
  for (const [k, v] of Object.entries(o)) if (re.test(k)) { const n = numero(v); if (n != null) return n; }
  for (const v of Object.values(o)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [k, w] of Object.entries(v)) if (re.test(k)) { const n = numero(w); if (n != null) return n; }
    }
  }
  return null;
}

/**
 * Lista de vídeos da loja (Análise → Vídeo → Detalhes):
 * POST /api/v2/insights/seller/shop/video/analytics/video/list → data.segments[].timed_lists[].stats[]
 * Cada item: video_meta.id, revenue{amount}, sub_order_cnt (pedidos), sku_order_cnt (pedidos de SKU).
 * O item também traz @ do afiliado e nome do produto, que NÃO são guardados.
 */
function linhasDaListaDeVideos(json) {
  const out = [];
  const segs = (json && json.data && json.data.segments) || [];
  for (const seg of segs) for (const tl of (seg.timed_lists || [])) for (const st of (tl.stats || [])) {
    const vm = st && st.video_meta;
    const id = String((vm && (vm.id || (vm.video && vm.video.id))) || '');
    if (!/^\d{15,22}$/.test(id)) continue;
    const sku = numero(st.sku_order_cnt);
    out.push({ videoId: id, gmv: numero(st.revenue), pedidos: numero(st.sub_order_cnt) ?? sku, itens: sku, funil: numerosDoItem(st) });
  }
  return out;
}

/** FUNIL do vídeo: os NÚMEROS do item da lista (views, impressões e cliques do produto, CTR, conversão…). PURA. */
const CHAVE_NUMERO = /^[a-z0-9_]{2,60}$/i;
const CHAVE_PESSOAL = /(handle|nick|alias|avatar|user_?name|buyer|phone|email|address|creator_id|author_id|uid|open_id)/i;
function numerosDoItem(st) {
  const out = {};
  for (const [k, v] of Object.entries(st || {}).slice(0, 80)) {
    if (!CHAVE_NUMERO.test(k) || CHAVE_PESSOAL.test(k) || /_meta$|^meta$|^id$|_ids?$|_list$/.test(k)) continue;
    const n = typeof v === 'object' && v && !Array.isArray(v) && !('amount' in v) ? null : numero(v);
    if (n != null) out[k] = n;
  }
  return out;
}

/**
 * VISÃO DA LOJA (página inicial): …/ttp/seller_center/homepage/stats → data.segments[].interval
 * { start_date, end_date, stats: { gmv, orders_cnt, items_sold_cnt, visitors_cnt, customers_cnt, video_gmv, live_gmv, product_card_gmv } }. PURA.
 */
function totaisDaLoja(json) {
  const out = [];
  for (const seg of (json && json.data && json.data.segments) || []) {
    const it = seg && seg.interval; const st = it && it.stats;
    if (!st || !it.start_date) continue;
    const de = String(it.start_date).slice(0, 10), ate = String(it.end_date || it.start_date).slice(0, 10);
    out.push({ de, ate, dias: Math.round((Date.parse(ate) - Date.parse(de)) / 86400_000) + 1,
      vendas: numero(st.gmv), pedidos: numero(st.orders_cnt), itens: numero(st.items_sold_cnt), visitantes: numero(st.visitors_cnt),
      clientes: numero(st.customers_cnt), vendasVideo: numero(st.video_gmv), vendasLive: numero(st.live_gmv), vendasVitrine: numero(st.product_card_gmv) });
  }
  return out;
}

/**
 * ANÁLISE DE PRODUTO (Compass › Análise de produto): …/api/v3/insights/seller/ttp/product/list → data.items[]
 * { meta { product_id, product_name, product_status }, stats_v3.total { … } }. A página abre nos últimos
 * 7 dias, ordenada por venda, 10 por página. Só números e o nome do produto. PURA.
 */
function produtosDaLista(json) {
  const out = [];
  for (const it of (json && json.data && json.data.items) || []) {
    const m = it && it.meta; const t = it && it.stats_v3 && it.stats_v3.total;
    const id = String((m && m.product_id) || '');
    if (!/^\d{10,22}$/.test(id) || !t) continue;
    const n = k => numero(t[k]);
    out.push({ id, nome: String(m.product_name || '').slice(0, 120), ativo: m.product_status === 1,
      vendas: n('gmv'), pedidos: n('orders'), itens: n('items_sold'), clientes: n('customers'),
      impressoes: n('product_impression_pv'), cliques: n('product_click_pv'), ctr: n('product_ctr_pv'),
      carrinho: n('add_to_cart_cnt_pv'), taxaCarrinho: n('add_to_cart_rate_pv'), conversao: n('click_to_orders_rate_sku_pv'),
      vendasVideoProprio: n('self_video_gmv'), vendasAfiliado: n('affiliate_gmv'), vendasVideoAfiliado: n('affiliate_video_gmv'),
      vendasVitrine: n('product_card_gmv'), reembolsos: n('refunds'), visitasLoja: n('shop_tab_pv') });
  }
  return out;
}

/** Amostra de uma resposta SEM dado pessoal (para mapear campos novos). PURA. */
function semPessoal(v, prof = 0) {
  if (prof > 9) return null;
  if (Array.isArray(v)) return v.slice(0, 30).map(x => semPessoal(x, prof + 1));
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v).slice(0, 80)) if (!CHAVE_PESSOAL.test(k) && !/url|avatar|cover|thumb|image/i.test(k)) o[k] = semPessoal(x, prof + 1);
    return o;
  }
  return typeof v === 'string' ? v.slice(0, 120) : v;
}

/**
 * Criativos dos anúncios GMV Max (Marketing → Anúncios da loja → Criativos):
 * POST /oec_ads/shopping/v1/oec/stat/post_video_list → data.table[]. Só números por vídeo (+ legenda e capa para reconhecer).
 */
const METRICA_UTIL = /^[a-z0-9_]{1,60}$/i;
const METRICA_QUAL = /(cost|spend|roi|revenue|gmv|order|sku|show|impression|click|ctr|cvr|play|view|cpm|cpc)/i;
function linhasDosAnuncios(json) {
  const out = [];
  const tabela = (json && json.data && Array.isArray(json.data.table)) ? json.data.table : [];
  for (const t of tabela) {
    const id = String((t && t.item_id) || '');
    if (!/^\d{15,22}$/.test(id)) continue;
    const metricas = {};
    for (const m of (Array.isArray(t.metrics) ? t.metrics : []).slice(0, 40)) {
      const nome = m && String(m.name || '');
      const val = numero(m && m.data);
      if (METRICA_UTIL.test(nome) && METRICA_QUAL.test(nome) && val != null) metricas[nome] = val;
    }
    const achar = re => { const k = Object.keys(metricas).find(n => re.test(n)); return k ? metricas[k] : null; };
    out.push({
      videoId: id,
      gmv: numero(t.onsite_roi2_shopping_value) ?? achar(/gross_revenue|shopping_value/i),
      pedidos: numero(t.onsite_roi2_shopping_sku) ?? achar(/sku|order/i),
      custo: achar(/cost|spend/i),
      roi: achar(/^roi$|_roi$|^roas$|_roas$/i),
      impressoes: numero(t.roi2_show_cnt), cliques: numero(t.roi2_click_cnt), ctr: numero(t.roi2_ctr), cvr: numero(t.onsite_shopping_sku_cvr),
      play2s: numero(t.play_2s_rate), play6s: numero(t.play_6s_rate), postadoEm: /^\d{4}-\d{2}-\d{2}/.test(String(t.item_post_time || '')) ? String(t.item_post_time).slice(0, 10) : null,
      metricas,
      titulo: String(t.material_name || '').replace(/\s+/g, ' ').trim().slice(0, 90) || null,
      capaUrl: [t.video_material_thumbnail, t.video_poster_url].map(x => String(x || '')).find(x => /^https:\/\//.test(x)) || null,
    });
  }
  return out;
}

/** Troca o número da página em qualquer campo `page` do corpo da consulta. PURA. */
function trocarPagina(corpo, pagina) {
  if (Array.isArray(corpo)) return corpo.map(x => trocarPagina(x, pagina));
  if (!corpo || typeof corpo !== 'object') return corpo;
  const out = {};
  for (const [k, v] of Object.entries(corpo)) out[k] = (k === 'page' && typeof v === 'number') ? pagina : trocarPagina(v, pagina);
  return out;
}

/** Período da consulta (campos start…/end… com data). PURA. */
function periodoDoCorpo(corpo) {
  const p = {};
  (function andar(o, prof) {
    if (!o || typeof o !== 'object' || prof > 5) return;
    for (const [k, v] of Object.entries(o)) {
      let d = null;
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) d = v.slice(0, 10);
      else if (/start|end|^st$|^et$/i.test(k) && (typeof v === 'number' || /^\d{10,13}$/.test(String(v)))) { const n = Number(v); d = diaBR(n > 1e12 ? n : n * 1000); }
      if (d) { if (/start|^st$/i.test(k) && !p.inicio) p.inicio = d; if (/end|^et$/i.test(k) && !p.fim) p.fim = d; }
      else andar(v, prof + 1);
    }
  })(corpo, 0);
  return p.inicio || p.fim ? p : null;
}

/** Mesma consulta, mas para os últimos `dias` dias (puxa o início para trás). Sem par start/end → null. PURA. */
function corpoComDias(corpo, dias = 28) {
  let mudou = false;
  const DIA = 86400;
  function andar(o, prof) {
    if (Array.isArray(o)) return o.map(x => andar(x, prof + 1));
    if (!o || typeof o !== 'object' || prof > 6) return o;
    const out = {};
    for (const [k, v] of Object.entries(o)) out[k] = andar(v, prof + 1);
    for (const ks of Object.keys(out).filter(k => /start|^st$/i.test(k))) {
      const ke = Object.keys(out).find(k => k === (/^st$/i.test(ks) ? ks.replace(/s/i, m => (m === 'S' ? 'E' : 'e')) : ks.replace(/start/i, m => (m === 'START' ? 'END' : m === 'Start' ? 'End' : 'end'))));
      if (!ke) continue;
      const e = out[ke];
      if (typeof e === 'string' && /^\d{4}-\d{2}-\d{2}/.test(e)) {
        const d = new Date(Date.parse(e.slice(0, 10) + 'T12:00:00Z') - (dias - 1) * DIA * 1000).toISOString().slice(0, 10);
        out[ks] = d + String(out[ks]).slice(10); mudou = true;
      } else if (typeof e === 'number' || (typeof e === 'string' && /^\d{10,13}$/.test(e))) {
        const n = Number(e); const ms = n > 1e12; const novo = n - (dias - 1) * DIA * (ms ? 1000 : 1);
        const ini = Number(out[ks]);
        if (Number.isFinite(ini) && ini <= n) { out[ks] = typeof out[ks] === 'string' ? String(novo) : novo; mudou = true; }
      }
    }
    return out;
  }
  const novo = andar(corpo, 0);
  return mudou ? novo : null;
}

/** Só os campos de período/página do corpo (para ver o formato). Nunca ids nem nomes. PURA. */
function resumoDoCorpo(corpo, prof = 0) {
  if (Array.isArray(corpo)) return corpo.slice(0, 2).map(x => resumoDoCorpo(x, prof + 1));
  if (!corpo || typeof corpo !== 'object' || prof > 6) return typeof corpo;
  const out = {};
  for (const [k, v] of Object.entries(corpo)) {
    if (v && typeof v === 'object') out[k] = resumoDoCorpo(v, prof + 1);
    else out[k] = /time|date|start|end|^st$|^et$|page|limit|size|granular|period|range|type/i.test(k) && String(v).length <= 30 ? v : typeof v;
  }
  return out;
}

/** Histórico dos criativos: um retrato por dia (o último do dia vale). */
function lerAnunciosSalvos() { return lerJson('anuncios.json', { em: null, periodo: null, videos: {} }); }
function lerHistoricoAnuncios() { return lerJson('anuncios-historico.json', { leituras: [] }); }
function retratoAnuncios(em, periodo, videos) {
  const v = {};
  for (const [id, x] of Object.entries(videos || {})) v[id] = { gmv: x.gmv || 0, pedidos: x.pedidos || 0, impressoes: x.impressoes || 0 };
  return { em, dia: diaBR(Date.parse(em)), periodo: periodo || null, videos: v };
}
function guardarHistorico(em, periodo, videos) {
  const h = lerHistoricoAnuncios();
  const r = retratoAnuncios(em, periodo, videos);
  const leituras = (h.leituras || []).filter(x => x.dia !== r.dia);
  leituras.push(r);
  leituras.sort((a, b) => String(a.em).localeCompare(String(b.em)));
  gravarJson('anuncios-historico.json', { leituras: leituras.slice(-120) });
}

/** Procura vendas por vídeo em qualquer resposta JSON (genérico, para páginas sem leitor próprio). PURA. */
function extrairVendas(json, prof = 0, saida = []) {
  if (prof === 0) { const l = linhasDaListaDeVideos(json); if (l.length) return l; }
  if (!json || typeof json !== 'object' || prof > 9) return saida;
  if (Array.isArray(json)) { for (const x of json) extrairVendas(x, prof + 1, saida); return saida; }
  const chaveId = Object.keys(json).find(k => CHAVE_ID.test(k));
  const id = chaveId != null ? String(json[chaveId] ?? '') : '';
  if (/^\d{15,22}$/.test(id)) {
    const linha = { videoId: id, gmv: campo(json, CHAVE_GMV), pedidos: campo(json, CHAVE_PEDIDOS), itens: campo(json, CHAVE_ITENS) };
    if (linha.gmv != null || linha.pedidos != null || linha.itens != null) { saida.push(linha); return saida; }
  }
  for (const v of Object.values(json)) if (v && typeof v === 'object') extrairVendas(v, prof + 1, saida);
  return saida;
}

/** O FORMATO de uma resposta: só nomes de campos e tipos, nunca valores. PURA. */
function formatoDe(v, prof = 0) {
  if (prof > 6) return '…';
  if (Array.isArray(v)) return v.length ? [formatoDe(v[0], prof + 1)] : [];
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).slice(0, 60)) {
      const nome = /^\d+$/.test(k) || k.includes('@') || k.length > 60 ? '<chave>' : k;
      out[nome] = formatoDe(v[k], prof + 1);
    }
    return out;
  }
  return v === null ? 'null' : typeof v;
}

/** Junta as linhas lidas agora ao estado (por vídeo, o maior valor visto nesta leitura). PURA. */
function mesclarVendas(estado, linhas, em = new Date().toISOString()) {
  const agora = {};
  for (const l of linhas) {
    const a = agora[l.videoId] || { gmv: null, pedidos: null, itens: null };
    const max = (x, y) => (y == null ? x : x == null ? y : Math.max(x, y));
    agora[l.videoId] = { gmv: max(a.gmv, l.gmv), pedidos: max(a.pedidos, l.pedidos), itens: max(a.itens, l.itens) };
  }
  const videos = { ...((estado && estado.videos) || {}) };
  for (const [id, v] of Object.entries(agora)) videos[id] = { ...v, em };
  return { videos, coletas: [...((estado && estado.coletas) || []), { em, n: Object.keys(agora).length }].slice(-60), ultimaColeta: em };
}
function lerVendasSalvas() { return lerJson('vendas.json', { videos: {}, coletas: [] }); }

/** O que cada vídeo vendeu entre dois retratos de 28 dias (só o que subiu). PURA. */
function diferencaDeRetratos(antes = {}, depois = {}) {
  const out = {};
  for (const [id, v] of Object.entries(depois || {})) {
    const a = (antes || {})[id] || {};
    const pedidos = Math.max(0, (v.pedidos || 0) - (a.pedidos || 0));
    const gmv = Math.max(0, Math.round(((v.gmv || 0) - (a.gmv || 0)) * 100) / 100);
    const itens = Math.max(0, (v.itens || 0) - (a.itens || 0));
    if (pedidos || gmv) out[id] = { gmv, pedidos, itens };
  }
  return out;
}

/** Guarda as vendas de UM dia no histórico (até 120 dias). PURA. */
function guardarDia(hist, dia, videos, em) {
  const dias = { ...((hist && hist.dias) || {}) };
  const lista = Object.values(videos || {});
  dias[dia] = { em, videos, total: { videos: lista.length, pedidos: lista.reduce((s, v) => s + (v.pedidos || 0), 0), gmv: Math.round(lista.reduce((s, v) => s + (v.gmv || 0), 0) * 100) / 100 } };
  const manter = Object.keys(dias).sort().slice(-120);
  return { dias: Object.fromEntries(manter.map(d => [d, dias[d]])) };
}
function vendasPorDia() {
  const h = lerJson('vendas-diarias.json', { dias: {} });
  return Object.entries(h.dias || {}).sort(([a], [b]) => a.localeCompare(b)).map(([dia, d]) => ({ dia, ...d.total }));
}

// ── Navegador ───────────────────────────────────────────────────────────────────────────────────
let _sessao = null; // { browser, modo, ctx }

/** Acha o Chrome instalado no computador. */
function acharChrome() {
  const cands = process.platform === 'win32'
    ? [process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')]
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
      : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return cands.filter(Boolean).find(p => fs.existsSync(p)) || null;
}

async function protegerPagina(page, ctx) {
  // Na janela de login o navegador fica 100% normal: sem interceptar nada (só observa as respostas).
  if (ctx.modo !== 'login') {
    await page.setRequestInterception(true);
    page.on('request', req => {
      if (req.isInterceptResolutionHandled && req.isInterceptResolutionHandled()) return;
      const d = decidir({ metodo: req.method(), url: req.url(), modo: ctx.modo });
      if (!d.permitir) {
        ctx.bloqueados++;
        registrar({ tipo: 'bloqueado', metodo: req.method(), url: req.url(), motivo: d.motivo });
        return req.abort('blockedbyclient').catch(() => {});
      }
      return req.continue().catch(() => {});
    });
  }
  page.on('framenavigated', f => {
    if (f !== page.mainFrame()) return;
    const url = f.url();
    registrar({ tipo: 'pagina', url });
    try {
      const u = new URL(url);
      // A raiz "/" redireciona para o login: não conta como logado. A ÚLTIMA página não pode ser de login.
      ctx.ultimaPagina = u.hostname === DOMINIO ? u.pathname : ctx.ultimaPagina;
      if (u.hostname === DOMINIO && u.pathname !== '/' && !/login|register|signup|passport/i.test(u.pathname)) ctx.viuLogado = true;
    } catch { /* ok */ }
  });
  page.on('response', async r => {
    try {
      const u = new URL(r.url());
      if (!HOST_TIKTOK.test(u.hostname) || !/json/i.test(r.headers()['content-type'] || '')) return;
      const j = await r.json();
      const daLoja = /\/insights\/seller\/shop\//i.test(u.pathname);
      const linhas = daLoja ? extrairVendas(j) : [];
      // Quando a página pede a lista de vídeos, repete a MESMA consulta (só leitura) para 28 dias
      // e todos os autores (conta vinculada + afiliados), página por página.
      if (/\/v2\/insights\/seller\/shop\/video\/analytics\/video\/list/i.test(u.pathname) && !ctx.consultou) {
        ctx.consultou = true;
        const url = r.url();
        ctx.consulta = (async () => {
          const l = await consultarVideos(page, url, { completa: ctx.completa });
          ctx.linhas.push(...l);
          ctx.paginaComVendas = URL_VIDEOS;
          registrar({ tipo: 'consulta', url, videos: l.length });
          if (ctx.completa) {
            await calma(4000, 9000);
            try { ctx.periodos['7d'] = await consultarVideos(page, url, { dias: 7, completa: true }); registrar({ tipo: 'consulta', periodo: '7d', videos: ctx.periodos['7d'].length }); }
            catch (e) { registrar({ tipo: 'consulta-erro', periodo: '7d', motivo: String(e.message || e).slice(0, 160) }); }
          }
        })().catch(e => registrar({ tipo: 'consulta-erro', motivo: String(e.message || e).slice(0, 160) }));
      }
      // Criativos do GMV Max: guarda os números da página aberta e repete a MESMA consulta (só leitura)
      // para 28 dias e para as outras páginas (até 10).
      if (/\/oec_ads\/shopping\/v1\/oec\/stat\/post_video_list/i.test(u.pathname)) {
        for (const l of linhasDosAnuncios(j)) ctx.anuncios.set(l.videoId, l);
        let corpo = null;
        try { corpo = JSON.parse(r.request().postData() || 'null'); } catch { corpo = null; }
        if (corpo && !ctx.anunciosPeriodo) ctx.anunciosPeriodo = periodoDoCorpo(corpo);
        if (corpo) ctx.formatos['corpo:post_video_list'] = resumoDoCorpo(corpo);
        const pag = j && j.data && j.data.pagination;
        if (corpo && pag && !ctx.consultouAnuncios) {
          ctx.consultouAnuncios = true;
          const buscar = async body => page.evaluate(async (url, b) => {
            const resp = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: b });
            return resp.json();
          }, r.url(), JSON.stringify(body));
          ctx.consultaAnuncios = (async () => {
            const c28 = corpoComDias(corpo, 28);
            if (c28) {
              const m = new Map();
              let total = 1;
              for (let p = 1; p <= Math.min(total, 10); p++) {
                const jj = await buscar(trocarPagina(c28, p));
                for (const l of linhasDosAnuncios(jj)) m.set(l.videoId, l);
                const pg = jj && jj.data && jj.data.pagination;
                if (p === 1) total = (pg && pg.page_count) || 1;
                await new Promise(s => setTimeout(s, 900));
              }
              if (m.size) {
                ctx.anuncios = m;
                ctx.anunciosPeriodo = periodoDoCorpo(c28) || { dias: 28 };
                registrar({ tipo: 'consulta-anuncios', url: r.url(), videos: m.size, dias: 28 });
                return;
              }
            }
            let n = 0;
            for (let p = 1; p <= Math.min(pag.page_count || 1, 10); p++) {
              if (p === pag.page) continue;
              for (const l of linhasDosAnuncios(await buscar(trocarPagina(corpo, p)))) { ctx.anuncios.set(l.videoId, l); n++; }
              await new Promise(s => setTimeout(s, 900));
            }
            registrar({ tipo: 'consulta-anuncios', url: r.url(), videos: ctx.anuncios.size, paginasExtras: n });
          })().catch(e => registrar({ tipo: 'consulta-erro', motivo: String(e.message || e).slice(0, 160) }));
        }
      }
      if (linhas.length) {
        ctx.linhas.push(...linhas);
        const pag = new URL(page.url());
        if (pag.hostname === DOMINIO) ctx.paginaComVendas = `https://${pag.host}${pag.pathname}`;
      }
      if (/\/ttp\/seller_center\/homepage\/stats/i.test(u.pathname)) { for (const t of totaisDaLoja(j)) ctx.loja.push(t); }
      if (/\/ttp\/product\/list/i.test(u.pathname)) { for (const p of produtosDaLista(j)) ctx.produtos.set(p.id, p); }
      // Amostras (sem dado pessoal) das análises que ainda não têm leitor próprio — para mapear campos novos.
      if (/\/insights\/seller\/(shop|unified|ttp|product)/i.test(u.pathname) && !/video\/analytics\/video\/list|creator|affiliate|\/live|export|ab_experiment|available/i.test(u.pathname)
        && Object.keys(ctx.amostras).length < 25 && !ctx.amostras[u.pathname]) {
        let corpo = null; try { corpo = JSON.parse(r.request().postData() || 'null'); } catch { corpo = null; }
        ctx.amostras[u.pathname] = { em: new Date().toISOString(), corpo: semPessoal(corpo), resposta: semPessoal(j) };
      }
      const chave = `${u.host}${u.pathname}`;
      const analise = /compass|insight|video|content|creator/i.test(u.pathname);
      const anuncio = /oec_ads|creative|gmv_?max|manage.?analyze/i.test(u.pathname);
      const n = Object.keys(ctx.formatos).length;
      if ((/\/api\//i.test(u.pathname) || anuncio) && ((analise || anuncio) ? n < 300 : n < 40)) ctx.formatos[chave] = formatoDe(j);
    } catch { /* resposta sem json */ }
  });
}

/** Data AAAA-MM-DD no fuso de Brasília. PURA. */
function diaBR(ms) { return new Date(ms - 3 * 3600_000).toISOString().slice(0, 10); }

/** Corpo da consulta da lista de vídeos (o mesmo formato que a página usa). PURA. */
function corpoListaVideos({ dias = 28, pagina = 0, tamanho = 20, agora = Date.now(), ontem = false } = {}) {
  const inicio = ontem ? diaBR(agora - 86400_000) : diaBR(agora - dias * 86400_000);
  const fim = ontem ? diaBR(agora - 86400_000) : diaBR(agora);
  return { request: { params: [{
    time_descriptor: { start: inicio, end: fim, timezone_offset: -10800, scenario: 4, granularity: ontem ? '1D' : `${dias}D`, with_previous_period: false },
    filter: { author_type: [1, 2, 3, 4, 5], creator_ids: [], only_boost_video: false, get_only_accessible_videos: true, enable_violation_diagnosis: false },
    list_control: { rules: [{ direction: 2, field: 'SHOP_VIDEO_ANALYTICS_VIDEO_LIST_REVENUE' }], pagination: { size: tamanho, page: pagina } },
    stats_types: [2, 6, 3, 5, 8, 100, 80, 63, 65, 203, 20, 60, 61, 420],
  }] } };
}

/** Ritmo de gente: pausas sorteadas entre um passo e outro. */
const calma = (min, max) => new Promise(r => setTimeout(r, min + Math.random() * (max - min)));

/** Lista de vídeos com venda do período, todas as páginas (até 15). Só consulta. */
async function consultarVideos(page, url, { dias = 28, ontem = false, completa = false } = {}) {
  const linhas = [];
  for (let pagina = 0; pagina < 15; pagina++) {
    const j = await page.evaluate(async (url, corpo) => {
      const r = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
      return r.json();
    }, url, corpoListaVideos({ pagina, dias, ontem }));
    linhas.push(...linhasDaListaDeVideos(j));
    const seg = j && j.data && j.data.segments && j.data.segments[0];
    const pag = seg && seg.list_control && seg.list_control.next_pagination;
    if (!pag || !pag.has_more) break;
    await (completa ? calma(2000, 4500) : new Promise(r => setTimeout(r, 800)));
  }
  return linhas;
}

async function abrirNavegador(modo) {
  const puppeteer = require('puppeteer-core');
  const exe = acharChrome();
  if (!exe) throw new Error('não achei o Google Chrome neste computador — instale o Chrome e tente de novo');
  // Navegador NORMAL: sem a marca de automação (navigator.webdriver), que faz o TikTok pedir captcha sem parar.
  const perfil = path.join(dir(), 'navegador');
  fs.mkdirSync(perfil, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: exe,
    headless: false,
    pipe: true,                                 // sem porta de controle aberta no computador
    defaultViewport: null,
    ignoreDefaultArgs: true,
    args: [`--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check',
      '--disable-blink-features=AutomationControlled',
      // Sem estas três o Chrome congela a página minimizada e a lista de vendas nunca chega.
      '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
      ...(modo === 'login' ? ['--start-maximized'] : ['--start-minimized', '--window-size=1440,900'])],
  });
  const ctx = { modo, bloqueados: 0, linhas: [], formatos: {}, paginaComVendas: null, viuLogado: false, anuncios: new Map(), anunciosPeriodo: null, completa: false, periodos: {}, loja: [], amostras: {}, produtos: new Map() };
  for (const p of await browser.pages()) await protegerPagina(p, ctx);
  browser.on('targetcreated', async t => { try { const p = await t.page(); if (p) await protegerPagina(p, ctx); } catch { /* ok */ } });
  _sessao = { browser, modo, ctx };
  browser.on('disconnected', () => { if (_sessao && _sessao.browser === browser) _sessao = null; });
  return { browser, ctx };
}

/** Guarda o que a janela/leitura viu (só números). */
function guardarResultado(ctx, { em = new Date().toISOString() } = {}) {
  if (ctx.linhas.length) gravarJson('vendas.json', mesclarVendas(lerVendasSalvas(), ctx.linhas, em));
  const agrupar = l => { const o = {}; for (const [id, v] of Object.entries(mesclarVendas({}, l, em).videos)) o[id] = { gmv: v.gmv, pedidos: v.pedidos, itens: v.itens }; return o; };
  if (ctx.periodos && ctx.periodos['7d']) gravarJson('vendas-7d.json', { em, videos: agrupar(ctx.periodos['7d']) });
  // VENDAS DE ONTEM, vídeo por vídeo: a consulta de 1 dia volta vazia (o Seller só aceita janelas como 7 e
  // 28 dias). Então guarda o retrato de 28 dias de cada dia e ontem = hoje − o retrato anterior.
  if (ctx.linhas.length && ctx.completa) {
    const hoje = diaBR(Date.parse(em));
    const retratos = lerJson('vendas-retratos.json', { dias: {} });
    const anteriores = Object.keys(retratos.dias || {}).filter(d => d < hoje).sort();
    const atual = agrupar(ctx.linhas);
    if (anteriores.length) {
      const ultimo = anteriores[anteriores.length - 1];
      const dif = diferencaDeRetratos(retratos.dias[ultimo].videos, atual);
      gravarJson('vendas-diarias.json', guardarDia(lerJson('vendas-diarias.json', { dias: {} }), diaBR(Date.parse(em) - 86400_000), dif, em));
    }
    retratos.dias = retratos.dias || {};
    retratos.dias[hoje] = { em, videos: atual };
    retratos.dias = Object.fromEntries(Object.keys(retratos.dias).sort().slice(-40).map(d => [d, retratos.dias[d]]));
    gravarJson('vendas-retratos.json', retratos);
  }
  // FUNIL de cada vídeo: views, impressões/cliques do produto, CTR, conversão… (só números)
  const comFunil = (ctx.linhas || []).filter(l => l.funil && Object.keys(l.funil).length);
  if (comFunil.length) { const videos = {}; for (const l of comFunil) videos[l.videoId] = { ...(videos[l.videoId] || {}), ...l.funil }; gravarJson('funil.json', { em, periodo: '28d', videos }); }
  if (ctx.periodos && ctx.periodos['7d']) {
    const v7 = {}; for (const l of ctx.periodos['7d']) if (l.funil && Object.keys(l.funil).length) v7[l.videoId] = l.funil;
    if (Object.keys(v7).length) gravarJson('funil-7d.json', { em, periodo: '7d', videos: v7 });
  }
  if (ctx.loja && ctx.loja.length) {
    const h = lerJson('loja.json', { periodos: {} });
    for (const t of ctx.loja) h.periodos[`${t.de}|${t.ate}`] = { ...t, em };
    h.periodos = Object.fromEntries(Object.entries(h.periodos).sort().slice(-120));
    h.em = em;
    gravarJson('loja.json', h);
  }
  if (ctx.produtos && ctx.produtos.size) {
    const produtos = Object.fromEntries([...ctx.produtos.values()].map(p => [p.id, p]));
    const ant = lerJson('produtos.json', { historico: {} });
    const hist = ant.historico || {};
    hist[diaBR(Date.parse(em))] = Object.fromEntries([...ctx.produtos.values()].map(p => [p.id, { vendas: p.vendas, pedidos: p.pedidos, cliques: p.cliques, impressoes: p.impressoes }]));
    gravarJson('produtos.json', { em, periodo: '7d', produtos, historico: Object.fromEntries(Object.entries(hist).sort().slice(-60)) });
  }
  if (ctx.amostras && Object.keys(ctx.amostras).length) gravarJson('amostras.json', { em, respostas: { ...(lerJson('amostras.json', {}).respostas || {}), ...ctx.amostras } });
  if (Object.keys(ctx.formatos).length) gravarJson('formato.json', { em, respostas: { ...(lerJson('formato.json', {}).respostas || {}), ...ctx.formatos } });
  const muda = {};
  if (ctx.paginaComVendas) muda.paginaVideos = ctx.paginaComVendas;
  if (ctx.viuLogado && !/login|register|signup|passport/i.test(String(ctx.ultimaPagina || ''))) muda.logadoEm = lerConfig().logadoEm || em;
  if (Object.keys(muda).length) gravarConfig(muda);
  const anuncios = ctx.anuncios ? ctx.anuncios.size : 0;
  if (anuncios) {
    const videos = {};
    for (const [id, l] of ctx.anuncios) { const { videoId, ...resto } = l; videos[id] = resto; }
    gravarJson('anuncios.json', { em, periodo: ctx.anunciosPeriodo || null, videos });
    try { guardarHistorico(em, ctx.anunciosPeriodo || null, videos); } catch { /* histórico é extra */ }
  }
  return { videos: new Set(ctx.linhas.map(l => l.videoId)).size, anuncios, bloqueados: ctx.bloqueados };
}

/**
 * Abre a janela para VOCÊ fazer o login. Devolve uma promessa que termina quando você fecha a
 * janela (aí guarda o que a janela viu). Fecha sozinha depois de 30 min.
 */
async function abrirLogin() {
  if (_sessao) throw new Error('já tem uma janela do Seller aberta');
  const destino = lerConfig().paginaVideos || URL_INICIO;
  const { browser, ctx } = await abrirNavegador('login');
  registrar({ tipo: 'janela-login', url: destino });
  const [page] = await browser.pages();
  await (page || await browser.newPage()).goto(destino, { waitUntil: 'domcontentloaded', timeout: 90_000 }).catch(() => {});
  const limite = setTimeout(() => browser.close().catch(() => {}), LOGIN_MAX_MS);
  return new Promise(resolve => {
    browser.on('disconnected', async () => {
      clearTimeout(limite);
      const em = new Date().toISOString();
      if (ctx.consultaAnuncios) await Promise.race([ctx.consultaAnuncios, new Promise(s => setTimeout(s, 3000))]);
      const r = guardarResultado(ctx, { em });
      if (r.videos || r.anuncios) gravarConfig({ ultimaLeitura: em, ultimoErro: null });
      registrar({ tipo: 'janela-fechada', videos: r.videos, anuncios: r.anuncios, bloqueados: r.bloqueados });
      resolve({ ...r, logado: !!lerConfig().logadoEm });
    });
  });
}

/** A página mostra um captcha / verificação? Só OLHA; nunca mexe no captcha. */
async function temCaptcha(page) {
  try {
    return await page.evaluate(() => {
      const sel = '#captcha_container, #captcha-verify-container, .captcha_verify_container, .captcha-verify-container, [class*="captcha_verify"], [id*="captcha_verify"], iframe[src*="captcha"], iframe[src*="verify"]';
      // O quadro precisa estar VISÍVEL e com tamanho de captcha, e o texto tem de ser de desafio.
      const visivel = el => { const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return r.width >= 200 && r.height >= 120 && st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity || 1) > 0.1; };
      if ([...document.querySelectorAll(sel)].some(visivel)) return true;
      const txt = document.body ? document.body.innerText.slice(0, 6000) : '';
      return /(arraste o controle|deslize para (completar|verificar|encaixar|resolver)|complete o quebra|verifique para continuar|drag the slider|verify to continue|complete the puzzle|select 2 objects|selecione 2 objetos)/i.test(txt);
    });
  } catch { return false; }
}

/**
 * Leitura: abre (minimizada) a página de vendas por vídeo, rola, depois a página inicial, a análise
 * de produto e os criativos. Nunca clica. `completa` = devagar, com 7 dias e o histórico de ontem.
 */
async function lerVendas({ completa = true } = {}) {
  const cfg = lerConfig();
  if (_sessao) return { pulou: 'janela do Seller aberta' };
  let alvo;
  try { alvo = new URL(cfg.paginaVideos || URL_VIDEOS); } catch { return { pulou: 'página inválida' }; }
  if (alvo.hostname !== DOMINIO) return { pulou: 'página fora do Seller' };
  const { browser, ctx } = await abrirNavegador('leitura');
  ctx.completa = !!completa;
  const em = new Date().toISOString();
  const t0 = Date.now();
  const { esperarResolver } = require('./captcha-na-tela');
  const captchaResolvido = async (page, onde) => !(await temCaptcha(page)) || esperarResolver(page, { temCaptcha, onde });
  try {
    const page = (await browser.pages())[0] || await browser.newPage();
    registrar({ tipo: 'leitura', url: alvo.href });
    await page.goto(alvo.href, { waitUntil: 'networkidle2', timeout: 90_000 });
    if (!(await captchaResolvido(page, 'Seller'))) {
      registrar({ tipo: 'captcha' });
      const msg = 'o Seller pediu captcha e ninguém resolveu — a leitura parou sem tocar em nada';
      gravarConfig({ ultimoErro: { em, msg } });
      return { erro: msg, captcha: true };
    }
    if (/login|passport/i.test(new URL(page.url()).pathname)) {
      gravarConfig({ logadoEm: null, ultimoErro: { em, msg: 'o Seller pediu login de novo' } });
      return { erro: 'o Seller pediu login de novo — rode o "1 - Fazer login"' };
    }
    if (completa) await calma(6000, 12000);
    for (let i = 0; i < (completa ? 10 : 6); i++) {
      const passo = completa ? 900 + Math.round(Math.random() * 900) : 2500;
      await page.evaluate(p => { window.scrollBy(0, p); document.querySelectorAll('*').forEach(el => { if (el.scrollHeight > el.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTop += p; }); }, passo).catch(() => {});
      await (completa ? calma(3000, 6500) : new Promise(s => setTimeout(s, 2000)));
    }
    // A lista pode chegar tarde: espera aparecer (até 90 s, rolando de leve) e a consulta TERMINAR antes de sair.
    for (let t = 0; !ctx.consulta && t < 90; t += 5) {
      await new Promise(s => setTimeout(s, 5000));
      await page.evaluate(() => window.scrollBy(0, 600)).catch(() => {});
    }
    if (!ctx.consulta) {
      registrar({ tipo: 'recarregar', motivo: 'a lista de vendas por vídeo não veio em 90 s' });
      await calma(8000, 15000);
      await page.reload({ waitUntil: 'networkidle2', timeout: 90_000 }).catch(() => {});
      if (!(await captchaResolvido(page, 'Seller'))) return { erro: 'captcha não resolvido', captcha: true };
      for (let t = 0; !ctx.consulta && t < 90; t += 5) {
        await calma(4000, 6000);
        await page.evaluate(() => window.scrollBy(0, 500)).catch(() => {});
      }
    }
    if (!ctx.consulta) registrar({ tipo: 'consulta-erro', motivo: 'a página não pediu a lista de vendas por vídeo em 90 s' });
    if (ctx.consulta) await Promise.race([ctx.consulta, new Promise(s => setTimeout(s, 6 * 60_000))]);
    // Página inicial (totais da loja) e Análise de produto. Só abre, espera e rola.
    for (const destino of [URL_LOJA, URL_PRODUTOS]) {
      try {
        await calma(completa ? 5000 : 2500, completa ? 10000 : 5000);
        registrar({ tipo: 'leitura', url: destino });
        await page.goto(destino, { waitUntil: 'networkidle2', timeout: 90_000 });
        if (!(await captchaResolvido(page, 'Seller'))) { registrar({ tipo: 'captcha', onde: destino }); continue; }
        await calma(5000, 8000);
        await page.evaluate(() => window.scrollBy(0, 900)).catch(() => {});
        await calma(3000, 5000);
      } catch (e) { registrar({ tipo: 'consulta-erro', motivo: `${destino}: ${String(e.message || e).slice(0, 120)}` }); }
    }
    // Criativos do GMV Max. Só abre e lê.
    try {
      if (completa) await calma(5000, 10000);
      registrar({ tipo: 'leitura', url: URL_CRIATIVOS });
      await page.goto(URL_CRIATIVOS, { waitUntil: 'networkidle2', timeout: 90_000 });
      await new Promise(s => setTimeout(s, 5000));
      if (!(await captchaResolvido(page, 'Seller (criativos)'))) throw new Error('captcha na página de criativos');
      if (ctx.consultaAnuncios) await Promise.race([ctx.consultaAnuncios, new Promise(s => setTimeout(s, 60_000))]);
    } catch (e) { registrar({ tipo: 'consulta-erro', motivo: `criativos: ${String(e.message || e).slice(0, 140)}` }); }
    if (completa) await calma(4000, 8000);
    const r = guardarResultado(ctx, { em });
    r.duracaoS = Math.round((Date.now() - t0) / 1000);
    registrar({ tipo: 'leitura-fim', completa: !!completa, duracaoS: r.duracaoS, videos: r.videos, anuncios: r.anuncios });
    gravarConfig({ ultimaLeitura: em, ultimoErro: (r.videos || r.anuncios) ? null : { em, msg: 'a página abriu, mas não mostrou vendas por vídeo' } });
    return r;
  } catch (e) {
    gravarConfig({ ultimoErro: { em, msg: String(e.message || e).slice(0, 200) } });
    return { erro: e.message };
  } finally {
    await browser.close().catch(() => {});
  }
}

/** O que está guardado: tudo que as leituras juntaram. */
function lerTudo() {
  return {
    config: lerConfig(),
    vendas: lerVendasSalvas(), vendas7d: lerJson('vendas-7d.json', { em: null, videos: {} }), porDia: vendasPorDia(),
    funil: lerJson('funil.json', { em: null, videos: {} }), funil7d: lerJson('funil-7d.json', { em: null, videos: {} }),
    loja: lerJson('loja.json', { em: null, periodos: {} }), produtos: lerJson('produtos.json', { em: null, produtos: {} }),
    anuncios: lerAnunciosSalvos(), anunciosHistorico: lerHistoricoAnuncios(),
  };
}

module.exports = {
  HOST_TIKTOK,
  SUBDOMINIO_INFRA,
  abrirLogin, lerVendas, lerTudo, lerConfig, vendasPorDia, dir, usarPasta, URL_VIDEOS, decidir, registrar,
  _test: { decidir, extrairVendas, linhasDaListaDeVideos, linhasDosAnuncios, totaisDaLoja, produtosDaLista, numero, corpoComDias, trocarPagina, diferencaDeRetratos, mesclarVendas, semConsulta },
};
