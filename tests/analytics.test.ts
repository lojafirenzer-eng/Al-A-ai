import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankEntities, usersPerEvent, type RecentEvent } from '../src/lib/analyticsAggregate.ts';

const ev = (uid: string, name: RecentEvent['name'], entityId = ''): RecentEvent => ({
  uid, name, surface: 'creator', page: '', entityType: 'product', entityId, createdAt: new Date(),
});

test('rankEntities ordena por usuários únicos e depois por total', () => {
  const events = [
    ev('a', 'product_viewed', 'p1'), ev('a', 'product_viewed', 'p1'), ev('a', 'product_viewed', 'p1'),
    ev('b', 'product_viewed', 'p2'), ev('c', 'product_viewed', 'p2'),
    ev('d', 'tiktok_link_clicked', 'p1'),
  ];
  const r = rankEntities(events, 'product_viewed');
  assert.deepEqual(r.map((x) => x.entityId), ['p2', 'p1']);
  assert.equal(r[0].uniqueUsers, 2);
  assert.equal(r[1].total, 3);
  assert.equal(r[1].uniqueUsers, 1);
});

test('usersPerEvent conta usuários distintos, não cliques', () => {
  const u = usersPerEvent([ev('a', 'search_performed'), ev('a', 'search_performed'), ev('b', 'search_performed')]);
  assert.equal(u.search_performed, 2);
});
