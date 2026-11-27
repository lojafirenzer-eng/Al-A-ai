import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256Hex, storeMatches } from '../src/lib/intelligenceMatch.ts';

test('storeMatches ignores case, accents and extra words', () => {
  assert.equal(storeMatches('Lemon Caps', 'LEMON CAPS Oficial'), true);
  assert.equal(storeMatches('Loja Ação', 'loja acao'), true);
});

test('storeMatches flags a different store and unknown names', () => {
  assert.equal(storeMatches('Lemon Caps', 'Magike'), false);
  assert.equal(storeMatches('x', ''), null);
});

test('sha256Hex hashes the decoded image bytes', async () => {
  assert.equal(await sha256Hex(Buffer.from('abc').toString('base64')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
