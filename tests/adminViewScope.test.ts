import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CREATOR_WRITE_ACTIONS,
  SELLER_WRITE_ACTIONS,
  guardAdminView,
  pickActiveCreatorId,
} from '../src/lib/adminViewScope.ts';

const creators = [{ id: 'a' }, { id: 'b' }, { id: 'me' }];

test('admin escolhe qual criador ver', () => {
  assert.equal(pickActiveCreatorId({ isAdmin: true, requestedId: 'b', creators, myCreatorId: 'me', userUid: 'me' }), 'b');
});

test('admin sem escolha válida vê o próprio perfil, ou o primeiro criador', () => {
  assert.equal(pickActiveCreatorId({ isAdmin: true, requestedId: 'x', creators, myCreatorId: 'me', userUid: 'me' }), 'me');
  assert.equal(pickActiveCreatorId({ isAdmin: true, requestedId: '', creators, myCreatorId: null, userUid: 'u' }), 'a');
});

test('quem não é admin sempre vê só o próprio perfil, mesmo pedindo outro', () => {
  assert.equal(pickActiveCreatorId({ isAdmin: false, requestedId: 'b', creators, myCreatorId: 'me', userUid: 'me' }), 'me');
  assert.equal(pickActiveCreatorId({ isAdmin: false, requestedId: 'b', creators, myCreatorId: null, userUid: 'u' }), 'u');
});

const actions = () => ({
  submitVideo: () => ({ ok: true, message: 'enviado' }),
  redeemCoupon: () => ({ ok: true, message: 'resgatado' }),
  createCommissionCampaign: () => ({ ok: true, message: 'criada' }),
  triageCreator: () => ({ ok: true, message: 'aprovado' }),
  setMode: () => 'modo',
});

test('admin vendo outro criador: ações de criador viram aviso; o resto segue normal', () => {
  const blocked: string[] = [];
  const g = guardAdminView(actions(), { creator: true, seller: false }, (m) => blocked.push(m));
  assert.equal((g.submitVideo() as { ok: boolean }).ok, false);
  assert.equal((g.redeemCoupon() as { ok: boolean }).ok, false);
  assert.equal((g.createCommissionCampaign() as { ok: boolean }).ok, true);
  assert.equal((g.triageCreator() as { ok: boolean }).ok, true);
  assert.equal(g.setMode(), 'modo');
  assert.equal(blocked.length, 2);
});

test('admin vendo loja de outro dono: ações de lojista viram aviso', () => {
  const g = guardAdminView(actions(), { creator: false, seller: true }, () => {});
  assert.equal((g.createCommissionCampaign() as { ok: boolean }).ok, false);
  assert.equal((g.submitVideo() as { ok: boolean }).ok, true);
});

test('sem bloqueio, nada muda', () => {
  const a = actions();
  const g = guardAdminView(a, { creator: false, seller: false }, () => {});
  assert.equal(g.submitVideo, a.submitVideo);
});

test('listas de ações não se cruzam e não incluem ações do admin', () => {
  const both = CREATOR_WRITE_ACTIONS.filter((x) => (SELLER_WRITE_ACTIONS as readonly string[]).includes(x));
  assert.deepEqual(both, []);
  for (const adminAction of ['triageCreator', 'triageStore', 'reviewHumanVideo', 'setMode', 'setActiveCreatorId', 'setActiveSellerStoreId']) {
    assert.ok(!(CREATOR_WRITE_ACTIONS as readonly string[]).includes(adminAction));
    assert.ok(!(SELLER_WRITE_ACTIONS as readonly string[]).includes(adminAction));
  }
});
