'use strict';
/**
 * EXPORTAR PARA A MANSORY: junta o que as leituras guardaram em dados/ num único arquivo
 * `mansory-videos.json` (formato "mansory.seller-video-metrics.v1"), que o painel da Mansory importa.
 *
 * Só NÚMEROS por vídeo (ID do vídeo, vendas, pedidos, views, funil, anúncios). Nenhum dado
 * pessoal, nenhum cookie, nada da pasta dados/navegador. PURA: recebe o que `lerTudo()` devolve.
 */

const FORMATO = 'mansory.seller-video-metrics.v1';
const ID_VIDEO = /^\d{15,22}$/;
const CHAVE_OK = /^[a-z0-9_]{1,60}$/i;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Mantém só pares chave→número (o painel recusa qualquer outra coisa). */
function soNumeros(o, max = 60) {
  const out = {};
  for (const [k, v] of Object.entries(o || {}).slice(0, max)) if (CHAVE_OK.test(k) && num(v) != null) out[k] = v;
  return out;
}

/** Acha no funil a primeira métrica cujo nome bate com `re` (os nomes do Seller variam). */
function achar(funil, re) {
  for (const [k, v] of Object.entries(funil || {})) if (re.test(k) && num(v) != null) return v;
  return null;
}

function linhaDeVideo(id, v, funil, periodo, de) {
  return {
    video_id: id,
    period: periodo,
    gmv_brl: num(v && v.gmv),
    orders: num(v && v.pedidos),
    items_sold: num(v && v.itens),
    views: achar(funil, /(^|_)(vv|views?|play_?cnt|video_vv)$/i),
    impressions: achar(funil, /impression|show_?cnt/i),
    clicks: achar(funil, /click/i),
    ctr: achar(funil, /ctr/i),
    conversion_rate: achar(funil, /cvr|conversion|co_rate/i),
    metrics: soNumeros(funil),
    read_at: (v && v.em) || de || null,
  };
}

function montarExportacao(tudo, { agora = new Date().toISOString() } = {}) {
  const videos = [];
  const v28 = (tudo && tudo.vendas && tudo.vendas.videos) || {};
  const f28 = (tudo && tudo.funil && tudo.funil.videos) || {};
  for (const [id, v] of Object.entries(v28)) if (ID_VIDEO.test(id)) videos.push(linhaDeVideo(id, v, f28[id], '28d', tudo.funil && tudo.funil.em));
  const v7 = (tudo && tudo.vendas7d && tudo.vendas7d.videos) || {};
  const f7 = (tudo && tudo.funil7d && tudo.funil7d.videos) || {};
  for (const [id, v] of Object.entries(v7)) if (ID_VIDEO.test(id)) videos.push(linhaDeVideo(id, v, f7[id], '7d', tudo.vendas7d.em));

  const anuncios = [];
  for (const [id, a] of Object.entries((tudo && tudo.anuncios && tudo.anuncios.videos) || {})) {
    if (!ID_VIDEO.test(id)) continue;
    anuncios.push({
      video_id: id,
      period: '28d',
      gmv_brl: num(a.gmv), orders: num(a.pedidos), ad_cost_brl: num(a.custo), ad_roi: num(a.roi),
      impressions: num(a.impressoes), clicks: num(a.cliques), ctr: num(a.ctr), conversion_rate: num(a.cvr),
      metrics: soNumeros({ ...(a.metricas || {}), play_2s_rate: a.play2s, play_6s_rate: a.play6s }),
      title: typeof a.titulo === 'string' ? a.titulo.slice(0, 90) : null,
      posted_on: a.postadoEm || null,
      read_at: (tudo.anuncios && tudo.anuncios.em) || null,
    });
  }

  return {
    format: FORMATO,
    source: 'tiktok_seller_center_local',
    exported_at: agora,
    last_read_at: (tudo && tudo.config && tudo.config.ultimaLeitura) || null,
    videos,
    ads: anuncios,
  };
}

module.exports = { montarExportacao, FORMATO };
