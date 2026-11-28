import test from 'node:test';
import assert from 'node:assert/strict';
import { readPairingFromHash } from '../src/lib/agentPairing.ts';

test('reads a valid pairing code from the URL fragment', () => {
  assert.equal(readPairingFromHash('#parear=abcDEF0123456789xyz_-12'), 'abcDEF0123456789xyz_-12');
});

test('ignores anything that is not a well-formed pairing code', () => {
  assert.equal(readPairingFromHash(''), null);
  assert.equal(readPairingFromHash('#outra=coisa'), null);
  assert.equal(readPairingFromHash('#parear=curto'), null);
  assert.equal(readPairingFromHash('#parear=abc<script>0123456789'), null);
  assert.equal(readPairingFromHash('#parear=' + 'a'.repeat(65)), null);
});
