/**
 * Mansory product analytics (first-party, Firestore). See docs/ANALYTICS.md.
 *
 * Two collections, both write-once from the client and readable only by admin:
 *  - userActivity/{uid}: one doc per user; lastSeenAt is bumped at most once per
 *    browser session → DAU/WAU/MAU/retention via cheap count() aggregations.
 *  - analyticsEvents/{eventId}: allow-listed product events, no PII, no free text.
 *
 * All writes are fire-and-forget: analytics must never break the product.
 */
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase.ts';
import type { RecentEvent } from './analyticsAggregate.ts';
export { rankEntities, usersPerEvent } from './analyticsAggregate.ts';
export type { EntityRanking, RecentEvent } from './analyticsAggregate.ts';

/** Keep in sync with isAnalyticsEventName() in firestore.rules and docs/ANALYTICS.md. */
export const ANALYTICS_EVENTS = [
  'session_started',
  'login_success',
  'logout',
  'dashboard_viewed',
  'product_viewed',
  'video_submitted',
  'video_link_clicked',
  'tiktok_link_clicked',
  'script_copied',
  'search_performed',
  'filter_applied',
] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export type AnalyticsSurface = 'creator' | 'seller' | 'admin' | 'institutional' | 'registration';

const SESSION_KEY = 'mansory.analytics.session';
const DEDUPE_WINDOW_MS = 30_000;
const MAX_EVENTS_PER_SESSION = 200;
const EVENT_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;

let sessionCache: string | null = null;
let eventsThisSession = 0;
const recent = new Map<string, number>();
const activityTouched = new Set<string>();

function randomId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Per-tab session id (sessionStorage) — not a cross-site identifier. */
export function getAnalyticsSessionId(): string {
  if (sessionCache) return sessionCache;
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && /^[a-f0-9]{24}$/.test(existing)) {
      sessionCache = existing;
      return existing;
    }
    const fresh = randomId();
    window.sessionStorage.setItem(SESSION_KEY, fresh);
    sessionCache = fresh;
    return fresh;
  } catch {
    sessionCache = randomId();
    return sessionCache;
  }
}

function safeKey(value: string | undefined, max = 64): string {
  return String(value || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, max);
}

/**
 * Records that the signed-in user is active. Writes at most once per session.
 * Creates userActivity/{uid} on first ever visit (firstSeenAt = signup proxy).
 */
export async function touchUserActivity(uid: string, surface: AnalyticsSurface): Promise<void> {
  const sessionId = getAnalyticsSessionId();
  const key = `${uid}:${sessionId}`;
  if (!uid || activityTouched.has(key)) return;
  activityTouched.add(key);
  const ref = doc(db, 'userActivity', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        firstSeenAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
        sessionsCount: 1,
        lastSurface: surface,
      });
    } else {
      const prev = Number(snap.data().sessionsCount || 0);
      await updateDoc(ref, {
        lastSeenAt: serverTimestamp(),
        sessionsCount: prev + 1,
        lastSurface: surface,
      });
    }
  } catch {
    // Rules not deployed / offline: never break the app for analytics.
  }
}

/**
 * Tracks an allow-listed event. Duplicates of the same (name, entity) within
 * 30 s are dropped client-side; session_started uses a deterministic id so the
 * database itself rejects duplicates (create-only rule).
 */
export function trackEvent(
  uid: string | null | undefined,
  name: AnalyticsEventName,
  ctx: { surface: AnalyticsSurface; page?: string; entityType?: string; entityId?: string } = {
    surface: 'institutional',
  }
): void {
  if (!uid) return; // Only signed-in users are tracked (privacy + rules).
  if (eventsThisSession >= MAX_EVENTS_PER_SESSION) return;
  const sessionId = getAnalyticsSessionId();
  const dedupeKey = `${name}:${ctx.entityId || ctx.page || ''}`;
  const now = Date.now();
  const last = recent.get(dedupeKey);
  if (last && now - last < DEDUPE_WINDOW_MS) return;
  recent.set(dedupeKey, now);
  eventsThisSession += 1;

  const eventId =
    name === 'session_started' ? `ss_${safeKey(uid, 64)}_${sessionId}` : `ev_${randomId()}`;

  const payload: Record<string, unknown> = {
    uid,
    sessionId,
    name,
    surface: ctx.surface,
    createdAt: serverTimestamp(),
    // Retention: Firestore TTL policy on expireAt deletes events after ~180 days.
    expireAt: Timestamp.fromMillis(now + EVENT_RETENTION_MS),
  };
  if (ctx.page) payload.page = safeKey(ctx.page);
  if (ctx.entityType) payload.entityType = safeKey(ctx.entityType, 32);
  if (ctx.entityId) payload.entityId = safeKey(ctx.entityId, 120);

  void setDoc(doc(db, 'analyticsEvents', eventId), payload).catch(() => {
    // Duplicate session_started or rules not deployed: ignore.
  });
}

export interface UsageMetrics {
  totalUsers: number;
  dau: number;
  wau: number;
  mau: number;
  newLast7d: number;
  newLast30d: number;
  /** Users with a single recorded session (signed up and never came back, incl. today's sign-ups). */
  singleSessionUsers: number;
  computedAt: Date;
}

/** Admin-only (rules). Uses count() aggregations: ~1 read per 1000 matching docs. */
export async function fetchUsageMetrics(): Promise<UsageMetrics> {
  const col = collection(db, 'userActivity');
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = (n: number) => Timestamp.fromMillis(now.getTime() - n * 24 * 60 * 60 * 1000);
  const count = async (q: ReturnType<typeof query> | typeof col) =>
    (await getCountFromServer(q)).data().count;

  const [totalUsers, dau, wau, mau, newLast7d, newLast30d, oneSession] = await Promise.all([
    count(col),
    count(query(col, where('lastSeenAt', '>=', Timestamp.fromDate(startOfToday)))),
    count(query(col, where('lastSeenAt', '>=', days(7)))),
    count(query(col, where('lastSeenAt', '>=', days(30)))),
    count(query(col, where('firstSeenAt', '>=', days(7)))),
    count(query(col, where('firstSeenAt', '>=', days(30)))),
    // Single-field filter only: no composite index needed.
    count(query(col, where('sessionsCount', '==', 1))),
  ]);

  return {
    totalUsers,
    dau,
    wau,
    mau,
    newLast7d,
    newLast30d,
    singleSessionUsers: oneSession,
    computedAt: now,
  };
}

/** Hard cap per refresh: each event read costs 1 Firestore read. */
export const RECENT_EVENTS_CAP = 3000;

/**
 * Admin-only. Most recent events in the window (single-field range on createdAt:
 * no composite index required). Aggregation happens in the browser.
 * `truncated` = the cap was hit, so older events of the window are not counted.
 */
export async function fetchRecentEvents(days = 30): Promise<{ events: RecentEvent[]; truncated: boolean }> {
  const since = Timestamp.fromMillis(Date.now() - days * 24 * 60 * 60 * 1000);
  const snap = await getDocs(
    query(
      collection(db, 'analyticsEvents'),
      where('createdAt', '>=', since),
      orderBy('createdAt', 'desc'),
      limit(RECENT_EVENTS_CAP)
    )
  );
  const events = snap.docs.map((d) => {
    const x = d.data();
    return {
      uid: String(x.uid || ''),
      name: x.name as RecentEvent['name'],
      surface: String(x.surface || ''),
      page: String(x.page || ''),
      entityType: String(x.entityType || ''),
      entityId: String(x.entityId || ''),
      createdAt: x.createdAt instanceof Timestamp ? x.createdAt.toDate() : new Date(0),
    };
  });
  return { events, truncated: snap.docs.length >= RECENT_EVENTS_CAP };
}

