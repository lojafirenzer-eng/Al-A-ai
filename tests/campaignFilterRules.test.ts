import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeFilterRules, mergeCreatorFilterProfiles } from '../src/lib/campaignFilterRules.ts';

test('sanitizeFilterRules mantém só chaves conhecidas, UFs válidas e números no limite', () => {
  const r = sanitizeFilterRules({
    allowedUfs: ['ma', 'PI', 'XX', 'MA'],
    cityQuery: '  Colinas  ',
    minScore: 5000,
    minVideosPosted: -3,
    minSamplesAccepted: 2,
    requireAvailableForSamples: 'sim',
    requireLiveHistory: true,
    minFollowers: 1000,
    extra: 'lixo',
  });
  assert.deepEqual(r, {
    allowedUfs: ['MA', 'PI'],
    cityQuery: 'Colinas',
    minScore: 1000,
    minVideosPosted: 0,
    minSamplesAccepted: 2,
    requireAvailableForSamples: false,
    requireLiveHistory: true,
    minFollowers: 1000,
  });
});

test('sanitizeFilterRules recusa o que não é objeto', () => {
  assert.equal(sanitizeFilterRules(null), null);
  assert.equal(sanitizeFilterRules(['MA']), null);
  assert.equal(sanitizeFilterRules('MA'), null);
});

const IND = { videoQuality: 50, consistency: 50, commercial: 50, compliance: 100, liveQuality: 50 };
const prof = (user_id: string, uf: string, city: string, q = 90) => ({ user_id, uf, city, video_quality: q, consistency: 80, commercial: 70, compliance: 100, live_quality: 60 });

test('mergeCreatorFilterProfiles põe cidade/UF e pontuação real; limpa UF inventada de quem não tem', () => {
  const creators = [
    { id: 'a', uf: 'SP', city: undefined, scoreIndicators: IND },
    { id: 'b', uf: 'SP', city: undefined, scoreIndicators: IND },
  ];
  const out = mergeCreatorFilterProfiles(creators, [prof('a', 'MA', 'Colinas')], 'me');
  assert.deepEqual(out.map((c) => [c.id, c.uf, c.city]), [['a', 'MA', 'Colinas'], ['b', '', undefined]]);
  assert.deepEqual(out[0].scoreIndicators, { videoQuality: 90, consistency: 80, commercial: 70, compliance: 100, liveQuality: 60 });
  assert.deepEqual(out[1].scoreIndicators, IND);
});

test('mergeCreatorFilterProfiles não mexe no próprio perfil (vem da área protegida do dono)', () => {
  const out = mergeCreatorFilterProfiles([{ id: 'me', uf: 'RJ', city: 'Niterói', scoreIndicators: IND }], [prof('me', 'SP', 'X')], 'me');
  assert.deepEqual([out[0].uf, out[0].city], ['RJ', 'Niterói']);
});
