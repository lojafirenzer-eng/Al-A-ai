import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { verifyIdTokenWithCerts } from '../src/server/firebaseAuth.ts';

const PROJECT = 'test-project';
const NOW = 1_800_000_000;

function makeCert() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbauth-'));
  const keyPath = path.join(dir, 'k.pem');
  const certPath = path.join(dir, 'c.pem');
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyPath, '-out', certPath,
    '-days', '1', '-subj', '/CN=test',
  ], { stdio: 'ignore' });
  return { key: fs.readFileSync(keyPath, 'utf8'), cert: fs.readFileSync(certPath, 'utf8') };
}

const a = makeCert();
const b = makeCert();
const certs = { kidA: a.cert };

function sign(claims: Record<string, unknown>, opts: { key?: string; kid?: string; alg?: string } = {}) {
  const header = Buffer.from(JSON.stringify({ alg: opts.alg ?? 'RS256', kid: opts.kid ?? 'kidA' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), opts.key ?? a.key).toString('base64url');
  return `${header}.${payload}.${sig}`;
}

const good = {
  aud: PROJECT,
  iss: `https://securetoken.google.com/${PROJECT}`,
  sub: 'uid123',
  iat: NOW - 10,
  exp: NOW + 3000,
  auth_time: NOW - 10,
  email: 'User@Example.com',
  email_verified: true,
};

test('accepts a valid token and normalises email', () => {
  const id = verifyIdTokenWithCerts(sign(good), certs, PROJECT, NOW);
  assert.ok(id);
  assert.equal(id.uid, 'uid123');
  assert.equal(id.email, 'user@example.com');
  assert.equal(id.isAdmin, false);
});

test('flags configured admin only when email is verified', () => {
  const admin = verifyIdTokenWithCerts(sign({ ...good, email: 'aloacaicolinas@gmail.com' }), certs, PROJECT, NOW);
  assert.equal(admin?.isAdmin, true);
  const unverified = verifyIdTokenWithCerts(
    sign({ ...good, email: 'aloacaicolinas@gmail.com', email_verified: false }), certs, PROJECT, NOW);
  assert.equal(unverified?.isAdmin, false);
});

test('rejects token signed by another key', () => {
  assert.equal(verifyIdTokenWithCerts(sign(good, { key: b.key }), certs, PROJECT, NOW), null);
});

test('rejects unknown kid, alg none and tampered payload', () => {
  assert.equal(verifyIdTokenWithCerts(sign(good, { kid: 'other' }), certs, PROJECT, NOW), null);
  assert.equal(verifyIdTokenWithCerts(sign(good, { alg: 'none' }), certs, PROJECT, NOW), null);
  const [h, , s] = sign(good).split('.');
  const forged = Buffer.from(JSON.stringify({ ...good, sub: 'victim' })).toString('base64url');
  assert.equal(verifyIdTokenWithCerts(`${h}.${forged}.${s}`, certs, PROJECT, NOW), null);
});

test('rejects wrong audience / issuer / expired / future iat', () => {
  assert.equal(verifyIdTokenWithCerts(sign({ ...good, aud: 'evil' }), certs, PROJECT, NOW), null);
  assert.equal(verifyIdTokenWithCerts(sign({ ...good, iss: 'https://evil' }), certs, PROJECT, NOW), null);
  assert.equal(verifyIdTokenWithCerts(sign({ ...good, exp: NOW - 120 }), certs, PROJECT, NOW), null);
  assert.equal(verifyIdTokenWithCerts(sign({ ...good, iat: NOW + 600 }), certs, PROJECT, NOW), null);
});

test('rejects garbage input', () => {
  for (const t of ['', 'abc', 'a.b', 'a.b.c', '...']) {
    assert.equal(verifyIdTokenWithCerts(t, certs, PROJECT, NOW), null);
  }
});
