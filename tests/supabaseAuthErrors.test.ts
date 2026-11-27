import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isValidEmail, translateAuthError, validatePassword } from '../src/lib/supabaseAuthErrors.ts';

test('traduz erros comuns sem revelar se o e-mail existe', () => {
  assert.equal(translateAuthError({ code: 'invalid_credentials', message: 'Invalid login credentials' }), 'E-mail ou senha incorretos.');
  assert.match(translateAuthError({ code: 'email_not_confirmed', message: '' }), /Confirme seu e-mail/);
  assert.match(translateAuthError({ code: 'over_request_rate_limit', message: '' }), /Muitas tentativas/);
  const exists = translateAuthError({ code: 'user_already_exists', message: 'User already registered' });
  assert.doesNotMatch(exists, /já|exist|cadastrad/i);
});

test('valida senha e e-mail', () => {
  assert.ok(validatePassword('curta1'));
  assert.ok(validatePassword('somenteletras'));
  assert.equal(validatePassword('senhaBoa123'), null);
  assert.ok(validatePassword('admin123'), 'senha óbvia deve ser recusada');
  assert.ok(isValidEmail('a@b.co'));
  assert.ok(!isValidEmail('sem-arroba'));
});
