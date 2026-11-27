/**
 * Firestore security rules tests (run against the local emulator in CI).
 *   npx firebase emulators:exec --only firestore --project demo-mansory \
 *     "node --test tests/rules/firestore.rules.test.mjs"
 * Needs: @firebase/rules-unit-testing, firebase-tools, Java 21.
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import fs from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  getDocs,
  collection,
} from 'firebase/firestore';

const ADMIN = { uid: 'adminUid', email: 'aloacaicolinas@gmail.com' };
let env;

const ctx = (uid, email = `${uid}@example.com`, verified = true) =>
  env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
const adminDb = () => ctx(ADMIN.uid, ADMIN.email);

function storeDoc(ownerUid, overrides = {}) {
  return {
    id: 'store_1',
    ownerUid,
    name: 'Loja Teste',
    category: 'Beleza & Skincare',
    planId: 'starter',
    tiktokShopUrl: 'https://shop.tiktok.com/loja',
    avgCommissionPct: 15,
    agencyFeePct: 3,
    creatorNetCommissionPct: 12,
    sampleStockTotal: 0,
    minScoreRequired: 0,
    acceptsAiVideos: true,
    acceptsLives: true,
    verificationStatus: 'Em verificação pela equipe',
    active: false,
    isSponsoredHighlight: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seed(path, data) {
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), path), data);
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-mansory',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
  });
});
beforeEach(async () => env.clearFirestore());
after(async () => env?.cleanup());

describe('lojas: taxa da Mansory e plano só pelo admin', () => {
  test('seller cria loja com padrão (3% / starter)', async () => {
    await assertSucceeds(setDoc(doc(ctx('seller1'), 'stores/store_1'), storeDoc('seller1')));
  });

  test('seller NÃO cria loja com taxa 0%', async () => {
    await assertFails(
      setDoc(doc(ctx('seller1'), 'stores/store_1'),
        storeDoc('seller1', { agencyFeePct: 0, creatorNetCommissionPct: 15 }))
    );
  });

  test('seller NÃO cria loja já no plano pro', async () => {
    await assertFails(setDoc(doc(ctx('seller1'), 'stores/store_1'), storeDoc('seller1', { planId: 'pro' })));
  });

  test('seller NÃO dá ao creator mais que (comissão - taxa)', async () => {
    await assertFails(
      setDoc(doc(ctx('seller1'), 'stores/store_1'), storeDoc('seller1', { creatorNetCommissionPct: 14 }))
    );
  });

  test('seller NÃO altera taxa nem plano da própria loja', async () => {
    await seed('stores/store_1', { ...storeDoc('seller1'), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    const db = ctx('seller1');
    await assertFails(updateDoc(doc(db, 'stores/store_1'), { agencyFeePct: 0, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'stores/store_1'), { planId: 'enterprise', updatedAt: serverTimestamp() }));
  });

  test('seller altera a comissão mantendo a divisão consistente', async () => {
    await seed('stores/store_1', { ...storeDoc('seller1'), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    await assertSucceeds(
      updateDoc(doc(ctx('seller1'), 'stores/store_1'), {
        avgCommissionPct: 20, creatorNetCommissionPct: 17, updatedAt: serverTimestamp(),
      })
    );
  });

  test('admin define taxa e plano', async () => {
    await seed('stores/store_1', { ...storeDoc('seller1'), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    await assertSucceeds(
      updateDoc(doc(adminDb(), 'stores/store_1'), {
        agencyFeePct: 5, creatorNetCommissionPct: 10, planId: 'pro', updatedAt: serverTimestamp(),
      })
    );
  });

  test('outro seller NÃO altera loja alheia', async () => {
    await seed('stores/store_1', { ...storeDoc('seller1'), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    await assertFails(updateDoc(doc(ctx('seller2'), 'stores/store_1'), { name: 'Hack', updatedAt: serverTimestamp() }));
  });
});

describe('PII e carteira', () => {
  test('ninguém além do dono/admin lê o contato privado da loja', async () => {
    await seed('stores/store_1', { ...storeDoc('seller1'), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    await seed('stores/store_1/private/contact', { storeId: 'store_1', ownerUid: 'seller1', cnpj: '123' });
    await assertFails(getDoc(doc(ctx('creator1'), 'stores/store_1/private/contact')));
    await assertSucceeds(getDoc(doc(ctx('seller1'), 'stores/store_1/private/contact')));
    await assertSucceeds(getDoc(doc(adminDb(), 'stores/store_1/private/contact')));
  });

  test('creator NÃO altera o próprio saldo', async () => {
    await seed('creatorWallets/creator1', {
      creatorUid: 'creator1', creditBalanceCC: 0, walletVideosBrl: 0, walletReferralsLivesBrl: 0,
      totalWithdrawnBrl: 0, createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    });
    await assertFails(
      updateDoc(doc(ctx('creator1'), 'creatorWallets/creator1'), { creditBalanceCC: 99999, updatedAt: serverTimestamp() })
    );
  });

  test('e-mail não verificado do admin NÃO tem poder de admin', async () => {
    await seed('stores/store_1/private/contact', { storeId: 'store_1', ownerUid: 'seller1', cnpj: '123' });
    await assertFails(getDoc(doc(ctx('fake', ADMIN.email, false), 'stores/store_1/private/contact')));
  });
});

describe('analytics', () => {
  const sid = 'a'.repeat(24);
  const ev = (uid, extra = {}) => ({
    uid, sessionId: sid, name: 'dashboard_viewed', surface: 'creator', page: 'creator',
    createdAt: serverTimestamp(),
    expireAt: Timestamp.fromMillis(Date.now() + 180 * 86400000),
    ...extra,
  });

  test('usuário grava evento válido próprio', async () => {
    await assertSucceeds(setDoc(doc(ctx('u1'), 'analyticsEvents/ev_1'), ev('u1')));
  });

  test('aceita tiktok_link_clicked com loja', async () => {
    await assertSucceeds(setDoc(doc(ctx('u1'), 'analyticsEvents/ev_t1'),
      ev('u1', { name: 'tiktok_link_clicked', entityType: 'store', entityId: 'store_1' })));
  });

  test('NÃO grava evento em nome de outro, fora da lista ou com PII', async () => {
    const db = ctx('u1');
    await assertFails(setDoc(doc(db, 'analyticsEvents/ev_2'), ev('u2')));
    await assertFails(setDoc(doc(db, 'analyticsEvents/ev_3'), ev('u1', { name: 'purchase_completed' })));
    await assertFails(setDoc(doc(db, 'analyticsEvents/ev_4'), ev('u1', { email: 'x@y.com' })));
    await assertFails(setDoc(doc(db, 'analyticsEvents/ev_5'), ev('u1', { page: 'texto livre com espaço' })));
  });

  test('evento duplicado (mesmo id) é recusado; usuário não lê eventos', async () => {
    const db = ctx('u1');
    await assertSucceeds(setDoc(doc(db, 'analyticsEvents/ss_u1'), ev('u1', { name: 'session_started' })));
    await assertFails(setDoc(doc(db, 'analyticsEvents/ss_u1'), ev('u1', { name: 'session_started' })));
    await assertFails(getDocs(collection(db, 'analyticsEvents')));
    await assertSucceeds(getDocs(collection(adminDb(), 'analyticsEvents')));
  });

  test('userActivity: cria com 1 sessão e não infla a contagem', async () => {
    const db = ctx('u1');
    await assertSucceeds(setDoc(doc(db, 'userActivity/u1'), {
      uid: 'u1', firstSeenAt: serverTimestamp(), lastSeenAt: serverTimestamp(), sessionsCount: 1, lastSurface: 'creator',
    }));
    // Imediatamente depois (< 5 min): recusado
    await assertFails(updateDoc(doc(db, 'userActivity/u1'), {
      lastSeenAt: serverTimestamp(), sessionsCount: 2, lastSurface: 'creator',
    }));
    // Pular contagem: recusado mesmo após 5 min
    await seed('userActivity/u1', {
      uid: 'u1', firstSeenAt: Timestamp.fromMillis(Date.now() - 864e5),
      lastSeenAt: Timestamp.fromMillis(Date.now() - 600e3), sessionsCount: 1, lastSurface: 'creator',
    });
    await assertFails(updateDoc(doc(db, 'userActivity/u1'), {
      lastSeenAt: serverTimestamp(), sessionsCount: 50, lastSurface: 'creator',
    }));
    await assertSucceeds(updateDoc(doc(db, 'userActivity/u1'), {
      lastSeenAt: serverTimestamp(), sessionsCount: 2, lastSurface: 'creator',
    }));
    await assertFails(getDocs(collection(ctx('u2'), 'userActivity')));
  });
});

describe('bloqueio de conta', () => {
  const sid = 'b'.repeat(24);
  const ev = (uid) => ({
    uid, sessionId: sid, name: 'dashboard_viewed', surface: 'creator',
    createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + 180 * 86400000),
  });
  const status = (uid, s, email = ADMIN.email) => ({
    uid, status: s, reason: 'Teste', updatedAt: serverTimestamp(), updatedByEmail: email,
  });

  test('admin bloqueia; usuário bloqueado perde escrita e leitura de dados próprios', async () => {
    await seed('stores/store_1', { ...storeDoc('seller1'), createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    await assertSucceeds(setDoc(doc(adminDb(), 'accountStatus/seller1'), status('seller1', 'blocked')));
    const db = ctx('seller1');
    await assertFails(setDoc(doc(db, 'analyticsEvents/ev_b1'), ev('seller1')));
    await assertFails(updateDoc(doc(db, 'stores/store_1'), { name: 'Outra', updatedAt: serverTimestamp() }));
    await assertFails(getDoc(doc(db, 'stores/store_1')));
    // ...mas consegue ler o próprio status para ver a tela de bloqueio
    await assertSucceeds(getDoc(doc(db, 'accountStatus/seller1')));
  });

  test('usuário NÃO se desbloqueia nem bloqueia outro', async () => {
    await seed('accountStatus/u1', { uid: 'u1', status: 'blocked', reason: 'x', updatedAt: Timestamp.now(), updatedByEmail: ADMIN.email });
    await assertFails(setDoc(doc(ctx('u1'), 'accountStatus/u1'), status('u1', 'active', 'u1@example.com')));
    await assertFails(setDoc(doc(ctx('u2'), 'accountStatus/u3'), status('u3', 'blocked', 'u2@example.com')));
    await assertFails(getDoc(doc(ctx('u2'), 'accountStatus/u1')));
  });

  test('desbloqueio restaura o acesso', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'accountStatus/u1'), status('u1', 'blocked')));
    await assertFails(setDoc(doc(ctx('u1'), 'analyticsEvents/ev_c1'), ev('u1')));
    await assertSucceeds(setDoc(doc(adminDb(), 'accountStatus/u1'), status('u1', 'active')));
    await assertSucceeds(setDoc(doc(ctx('u1'), 'analyticsEvents/ev_c2'), ev('u1')));
  });

  test('admin não fica trancado para fora', async () => {
    await seed('accountStatus/adminUid', { uid: 'adminUid', status: 'blocked', reason: 'x', updatedAt: Timestamp.now(), updatedByEmail: ADMIN.email });
    await assertSucceeds(getDocs(collection(adminDb(), 'analyticsEvents')));
  });
});
