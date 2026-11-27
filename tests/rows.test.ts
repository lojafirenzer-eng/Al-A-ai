import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateOrNull, fromDb, toDb, uuidOrNull } from '../src/lib/rows.ts';

test('fromDb converte snake_case e aliases', () => {
  const o = fromDb({ owner_id: 'u1', agency_fee_pct: 3, upgraded_15_confirmed: true, created_at: 'x' });
  assert.deepEqual(o, { ownerUid: 'u1', agencyFeePct: 3, upgraded15Confirmed: true, createdAt: 'x' });
});

test('toDb mantém só colunas permitidas e anula vazios', () => {
  const r = toDb({ ownerUid: 'u1', reviewedByEmail: 'x', startDate: '', name: 'A', extra: undefined },
    ['owner_id', 'start_date', 'name'], ['start_date']);
  assert.deepEqual(r, { owner_id: 'u1', start_date: null, name: 'A' });
});

test('uuid e data', () => {
  assert.equal(uuidOrNull('ccamp_x'), null);
  assert.equal(uuidOrNull('3f0e9c1a-0000-4000-8000-000000000000'), '3f0e9c1a-0000-4000-8000-000000000000');
  assert.equal(dateOrNull('2026-11-27T10:00'), '2026-11-27');
  assert.equal(dateOrNull(''), null);
});
