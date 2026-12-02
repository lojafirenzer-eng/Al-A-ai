import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldLandOnAdmin } from '../src/lib/adminEntry.ts';

const base = { isAdminEntry: true, authReady: true, isAdmin: true, alreadyLanded: false, mode: 'creator' as const };

test('ao chegar em /admin, o admin cai na visão Admin', () => {
  assert.equal(shouldLandOnAdmin(base), true);
});

test('depois de chegar, a escolha Criador/Lojista é respeitada', () => {
  assert.equal(shouldLandOnAdmin({ ...base, alreadyLanded: true, mode: 'creator' }), false);
  assert.equal(shouldLandOnAdmin({ ...base, alreadyLanded: true, mode: 'seller' }), false);
});

test('não força nada fora de /admin, antes do login ou para quem não é admin', () => {
  assert.equal(shouldLandOnAdmin({ ...base, isAdminEntry: false }), false);
  assert.equal(shouldLandOnAdmin({ ...base, authReady: false }), false);
  assert.equal(shouldLandOnAdmin({ ...base, isAdmin: false }), false);
});

test('se já está em Admin, não precisa trocar', () => {
  assert.equal(shouldLandOnAdmin({ ...base, mode: 'admin' }), false);
});
