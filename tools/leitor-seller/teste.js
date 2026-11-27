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
