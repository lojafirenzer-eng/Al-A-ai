/**
 * Account administration (admin-only, enforced by firestore.rules):
 * user directory (from userActivity) and account blocking (accountStatus).
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  startAfter,
  Timestamp,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db, sanitizeDocId } from './firebase.ts';

export type AccountStatusValue = 'active' | 'blocked';

export interface AccountStatusRecord {
  uid: string;
  status: AccountStatusValue;
  reason: string;
  updatedAt: string;
  updatedByEmail: string;
}

export interface UserActivityRecord {
  uid: string;
  firstSeenAt: string;
  lastSeenAt: string;
  sessionsCount: number;
  lastSurface: string;
}

const tsToIso = (v: unknown): string =>
  v instanceof Timestamp ? v.toDate().toISOString() : typeof v === 'string' ? v : '';

export const USER_PAGE_SIZE = 50;

/** Most recently active users first, paginated (no full-collection reads). */
export async function fetchUserActivityPage(
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<{ rows: UserActivityRecord[]; cursor: QueryDocumentSnapshot<DocumentData> | null }> {
  const base = query(collection(db, 'userActivity'), orderBy('lastSeenAt', 'desc'), limit(USER_PAGE_SIZE));
  const snap = await getDocs(cursor ? query(base, startAfter(cursor)) : base);
  const rows = snap.docs.map((d) => {
    const data = d.data();
    return {
      uid: d.id,
      firstSeenAt: tsToIso(data.firstSeenAt),
      lastSeenAt: tsToIso(data.lastSeenAt),
      sessionsCount: Number(data.sessionsCount || 0),
      lastSurface: String(data.lastSurface || ''),
    };
  });
  return {
    rows,
    cursor: snap.docs.length === USER_PAGE_SIZE ? snap.docs[snap.docs.length - 1] : null,
  };
}

/** Small collection: only accounts that were ever blocked/unblocked. */
export async function fetchAccountStatuses(): Promise<Record<string, AccountStatusRecord>> {
  const snap = await getDocs(collection(db, 'accountStatus'));
  const out: Record<string, AccountStatusRecord> = {};
  for (const d of snap.docs) {
    const data = d.data();
    out[d.id] = {
      uid: d.id,
      status: data.status === 'blocked' ? 'blocked' : 'active',
      reason: String(data.reason || ''),
      updatedAt: tsToIso(data.updatedAt),
      updatedByEmail: String(data.updatedByEmail || ''),
    };
  }
  return out;
}

/** Blocks or reactivates an account and writes the audit log in the same batch. */
export async function setAccountStatus(params: {
  uid: string;
  status: AccountStatusValue;
  reason: string;
  adminEmail: string;
  displayName: string;
}): Promise<void> {
  const reason = params.reason.trim().slice(0, 400);
  if (params.status === 'blocked' && reason.length < 5) {
    throw new Error('Informe o motivo do bloqueio (mínimo 5 caracteres).');
  }
  const batch = writeBatch(db);
  const now = serverTimestamp();
  batch.set(doc(db, 'accountStatus', params.uid), {
    uid: params.uid,
    status: params.status,
    reason,
    updatedAt: now,
    updatedByEmail: params.adminEmail,
  });
  batch.set(doc(db, 'adminAuditLogs', sanitizeDocId('audit')), {
    actorEmail: params.adminEmail.slice(0, 160),
    action: params.status === 'blocked' ? 'Conta bloqueada' : 'Conta reativada',
    details: `${params.displayName.slice(0, 200) || params.uid}${reason ? ` · Motivo: ${reason}` : ''}`.slice(0, 600),
    targetId: params.uid.slice(0, 128),
    createdAt: now,
  });
  await batch.commit();
}

/** Live status of the signed-in user (1 listener per session). */
export function watchMyAccountStatus(
  uid: string,
  onChange: (status: AccountStatusRecord | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'accountStatus', uid),
    (snap) => {
      if (!snap.exists()) return onChange(null);
      const data = snap.data();
      onChange({
        uid,
        status: data.status === 'blocked' ? 'blocked' : 'active',
        reason: String(data.reason || ''),
        updatedAt: tsToIso(data.updatedAt),
        updatedByEmail: '',
      });
    },
    () => onChange(null)
  );
}
