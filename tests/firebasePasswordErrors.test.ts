import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translateFirebaseAuthError, validateAdminPassword } from '../src/lib/firebasePasswordErrors.ts';

test('senha fraca ou óbvia é recusada', () => {
  assert.ok(validateAdminPassword('admin123'));
  assert.ok(validateAdminPassword('curta1'));
  assert.ok(validateAdminPassword('somenteletrasaqui'));
  assert.ok(validateAdminPassword('mansory2026xyz'));
  assert.equal(validateAdminPassword('Girassol-Azul-47'), null);
});

test('erros não revelam se a conta existe', () => {
  assert.equal(translateFirebaseAuthError({ code: 'auth/user-not-found' }), translateFirebaseAuthError({ code: 'auth/wrong-password' }));
  assert.match(translateFirebaseAuthError({ code: 'auth/operation-not-allowed' }), /Sign-in method/);
});
