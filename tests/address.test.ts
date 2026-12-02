import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyAddress,
  formatAddress,
  normalizeCep,
  parseViaCep,
  validateAddress,
  viaCepUrl,
} from '../src/lib/address.ts';

const OK = {
  cep: '01310-100',
  street: 'Avenida Paulista',
  number: '1578',
  complement: 'Apto 12',
  district: 'Bela Vista',
  city: 'São Paulo',
  uf: 'SP',
};

test('normalizeCep deixa só os 8 dígitos', () => {
  assert.equal(normalizeCep('01310-100'), '01310100');
  assert.equal(normalizeCep(' 01.310-100 '), '01310100');
  assert.equal(normalizeCep('0131'), '0131');
  assert.equal(normalizeCep('013101009999'), '01310100');
});

test('validateAddress aceita endereço completo (complemento é opcional)', () => {
  assert.deepEqual(validateAddress(OK), {});
  assert.deepEqual(validateAddress({ ...OK, complement: '' }), {});
});

test('validateAddress aponta cada campo obrigatório que falta', () => {
  const e = validateAddress(emptyAddress('SP'));
  assert.ok(e.cep && e.street && e.number && e.district && e.city);
  assert.equal(e.complement, undefined);
  assert.equal(e.uf, undefined);
});

test('validateAddress recusa CEP incompleto e UF inexistente', () => {
  assert.ok(validateAddress({ ...OK, cep: '0131010' }).cep);
  assert.ok(validateAddress({ ...OK, uf: 'XX' }).uf);
});

test('validateAddress aceita "S/N" como número e recusa número absurdo', () => {
  assert.deepEqual(validateAddress({ ...OK, number: 's/n' }), {});
  assert.ok(validateAddress({ ...OK, number: 'x'.repeat(30) }).number);
});

test('formatAddress monta a linha do resumo', () => {
  assert.equal(
    formatAddress(OK),
    'Avenida Paulista, 1578, Apto 12 · Bela Vista · São Paulo/SP · CEP 01310-100'
  );
  assert.equal(
    formatAddress({ ...OK, complement: '' }),
    'Avenida Paulista, 1578 · Bela Vista · São Paulo/SP · CEP 01310-100'
  );
});

test('viaCepUrl só monta URL com CEP de 8 dígitos', () => {
  assert.equal(viaCepUrl('01310-100'), 'https://viacep.com.br/ws/01310100/json/');
  assert.equal(viaCepUrl('0131'), null);
});

test('parseViaCep lê a resposta e trata CEP inexistente', () => {
  assert.deepEqual(parseViaCep({ logradouro: 'Avenida Paulista', bairro: 'Bela Vista', localidade: 'São Paulo', uf: 'SP' }), {
    street: 'Avenida Paulista',
    district: 'Bela Vista',
    city: 'São Paulo',
    uf: 'SP',
  });
  assert.equal(parseViaCep({ erro: true }), null);
  assert.equal(parseViaCep({ logradouro: 'x', uf: 'ZZ' })?.uf, undefined);
});

test('addressToRow / addressFromRow convertem para as colunas do banco', async () => {
  const { addressToRow, addressFromRow } = await import('../src/lib/address.ts');
  const row = addressToRow({ ...OK, street: '  Avenida   Paulista ' });
  assert.deepEqual(row, { cep: '01310100', street: 'Avenida Paulista', street_number: '1578', complement: 'Apto 12', district: 'Bela Vista', city: 'São Paulo', uf: 'SP' });
  assert.deepEqual(addressFromRow(row), { ...OK, cep: '01310100' });
  assert.equal(addressFromRow({ uf: 'SP' }), null);
});
