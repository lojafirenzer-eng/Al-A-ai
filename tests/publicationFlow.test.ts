import test from 'node:test';
import assert from 'node:assert/strict';
import { campaignBrief, couponBrief, nextStatus } from '../src/lib/publicationFlow.ts';
import type { CommissionCampaign, OfficialTikTokCoupon, SampleTikTokCampaign } from '../src/state/types.ts';

const campaign = {
  productName: 'Sérum Vitamina C',
  campaignName: 'Black Friday',
  desiredCommissionPct: 20,
  targetCreatorNames: ['Ana', 'Bia'],
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  commercialRules: 'Vídeo de 30s',
} as unknown as CommissionCampaign;

test('campaignBrief carries commission, creators and samples when present', () => {
  const b = campaignBrief(campaign, { sampleQuantity: 15 } as unknown as SampleTikTokCampaign);
  assert.equal(b.comissao_pct, 20);
  assert.deepEqual(b.creators, ['Ana', 'Bia']);
  assert.equal(b.amostras, 15);
  assert.equal('amostras' in campaignBrief(campaign), false);
});

test('couponBrief carries discount, minimum and validity', () => {
  const b = couponBrief({ couponName: 'BF10', discountType: 'percentual', discountValue: 10, minPurchaseBrl: 50, availableQuantity: 100, validUntil: '2026-12-31', eligibleProducts: 'Sérum' } as unknown as OfficialTikTokCoupon);
  assert.equal(b.desconto, '10%');
  assert.equal(b.compra_minima_brl, 50);
  assert.equal(b.validade, '2026-12-31');
});

test('nextStatus maps terminal answers and keeps looping on screen actions', () => {
  assert.equal(nextStatus('preenchendo', 'formulario_pronto', 'preencher'), 'aguardando_aprovacao');
  assert.equal(nextStatus('preenchendo', 'precisa_humano', 'preencher'), 'precisa_humano');
  assert.equal(nextStatus('preenchendo', 'falhou', 'preencher'), 'falhou');
  assert.equal(nextStatus('publicando', 'publicado_confirmado', 'publicar'), 'concluida');
  assert.equal(nextStatus('publicando', 'nao_confirmado', 'publicar'), 'precisa_humano');
  assert.equal(nextStatus('preenchendo', 'clicar', 'preencher'), null);
});

test('nextStatus rejects answers from the wrong phase', () => {
  assert.equal(nextStatus('preenchendo', 'publicado_confirmado', 'preencher'), 'falhou');
  assert.equal(nextStatus('publicando', 'formulario_pronto', 'publicar'), null);
});

test('sameBrief ignores key order but catches any changed value', async () => {
  const { sameBrief, historyLines } = await import('../src/lib/publicationFlow.ts');
  assert.equal(sameBrief({ a: 1, b: ['x'] }, { b: ['x'], a: 1 }), true);
  assert.equal(sameBrief({ comissao_pct: 20 }, { comissao_pct: 25 }), false);
  assert.equal(sameBrief({ creators: ['Ana'] }, { creators: ['Ana', 'Bia'] }), false);
  assert.equal(sameBrief({}, { a: 1 }), false);
  assert.deepEqual(
    historyLines([{ n: 1, phase: 'preencher', action: { tipo: 'clicar', motivo: 'abre cupons' } }, { n: 2, phase: 'preencher', action: { tipo: 'formulario_pronto', motivo: '' } }]),
    ['1. [preencher] clicar: abre cupons', '2. [preencher] formulario_pronto'],
  );
});
