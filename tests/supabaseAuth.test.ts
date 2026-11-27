import test from 'node:test';
import assert from 'node:assert/strict';
import { identityFromSupabaseUser, looksLikeJwt } from '../src/server/supabaseAuth.ts';

const UID = '11111111-2222-3333-4444-555555555555';

test('confirmed user with admin row is admin', () => {
  const id = identityFromSupabaseUser({ id: UID, email: 'Adm@Mansory.com', email_confirmed_at: '2026-11-27T00:00:00Z' }, true);
  assert.deepEqual(id, { uid: UID, email: 'adm@mansory.com', emailVerified: true, isAdmin: true });
});

test('admin row without confirmed e-mail never grants admin', () => {
  const id = identityFromSupabaseUser({ id: UID, email: 'adm@mansory.com', email_confirmed_at: null }, true);
  assert.equal(id?.isAdmin, false);
  assert.equal(id?.emailVerified, false);
});

test('regular confirmed user is not admin', () => {
  const id = identityFromSupabaseUser({ id: UID, email: 'c@x.com', email_confirmed_at: '2026-11-27T00:00:00Z' }, false);
  assert.equal(id?.isAdmin, false);
});

test('rejects malformed payloads', () => {
  assert.equal(identityFromSupabaseUser(null, true), null);
  assert.equal(identityFromSupabaseUser({ id: 'abc' }, true), null);
  assert.equal(identityFromSupabaseUser({ id: 42 }, true), null);
});

test('token shape check', () => {
  assert.equal(looksLikeJwt('abc'), false);
  assert.equal(looksLikeJwt('a.b'), false);
  assert.equal(looksLikeJwt('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXZhbHVl'), true);
  assert.equal(looksLikeJwt('x.y.z<script>'), false);
});
