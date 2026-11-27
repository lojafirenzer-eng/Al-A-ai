import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectedOn, parseSellerExport, SELLER_EXPORT_FORMAT } from '../src/lib/sellerImport.ts';

const base = {
  format: SELLER_EXPORT_FORMAT,
  source: 'tiktok_seller_center_local',
  exported_at: '2026-11-27T11:00:00Z',
  last_read_at: '2026-11-27T02:30:00Z',
  videos: [
    { video_id: '7300000000000000001', period: '28d', gmv_brl: 10.5, orders: 2, views: 900, metrics: { video_vv: 900, nome: 'x' }, read_at: '2026-11-27T02:30:00Z' },
    { video_id: '7300000000000000001', period: '28d', gmv_brl: 12, orders: 3, read_at: '2026-11-27T02:30:00Z' },
    { video_id: 'invalido', period: '28d' },
    { video_id: '7300000000000000002', period: '7d', gmv_brl: -5, orders: 1.6 },
  ],
  ads: [{ video_id: '7300000000000000003', period: '28d', ad_cost_brl: 20, ad_roi: -0.5, title: 'Criativo', metrics: { cost: 20 } }],
};

test('valida, deduplica e só guarda números', () => {
  const r = parseSellerExport(JSON.stringify(base));
  assert.equal(r.organicCount, 2);
  assert.equal(r.adCount, 1);
  assert.equal(r.skipped, 1);
  const v1 = r.rows.find((x) => x.tiktok_video_id === '7300000000000000001')!;
  assert.equal(v1.gmv_brl, 12, 'última linha repetida vale');
  const v2 = r.rows.find((x) => x.tiktok_video_id === '7300000000000000002')!;
  assert.equal(v2.gmv_brl, null, 'valor negativo é descartado');
  assert.equal(v2.orders, 2, 'pedidos arredondados');
  const ad = r.rows.find((x) => x.kind === 'ad')!;
  assert.equal(ad.ad_roi, -0.5);
  assert.equal(ad.title, 'Criativo');
  for (const row of r.rows) for (const v of Object.values(row.metrics)) assert.equal(typeof v, 'number');
});

test('dia da coleta no fuso de Brasília', () => {
  assert.equal(collectedOn('2026-11-27T02:30:00Z'), '2026-11-26');
  assert.equal(collectedOn('2026-11-27T15:00:00Z'), '2026-11-27');
});

test('recusa arquivos que não são do Leitor', () => {
  assert.throws(() => parseSellerExport('não é json'), /JSON válido/);
  assert.throws(() => parseSellerExport(JSON.stringify({ format: 'outro' })), /Formato/);
});
