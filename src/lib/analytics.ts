/**
 * Mansory product analytics (first-party, Supabase). See docs/ANALYTICS.md.
 *
 *  - public.user_activity: one row per user, bumped by the touch_user_activity()
 *    RPC at most once per browser session → DAU/WAU/MAU/retention.
 *  - public.analytics_events: allow-listed product events, no PII, no free text
 *    (checks, rate limit and 180-day purge live in the database).
 *
 * All writes are fire-and-forget: analytics must never break the product.
 */
import { supabase } from './supabase.ts';
import type { RecentEvent } from './analyticsAggregate.ts';
export { rankEntities, usersPerEvent } from './analyticsAggregate.ts';
export type { EntityRanking, RecentEvent } from './analyticsAggregate.ts';

/** Keep in sync with the name check of public.analytics_events and docs/ANALYTICS.md. */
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

/** Records that the signed-in user is active (at most once per browser session). */
export async function touchUserActivity(uid: string, surface: AnalyticsSurface): Promise<void> {
  const sessionId = getAnalyticsSessionId();
  const key = `${uid}:${sessionId}`;
  if (!uid || activityTouched.has(key)) return;
  activityTouched.add(key);
  try {
    await supabase.rpc('touch_user_activity', { p_surface: surface });
  } catch {
    // Offline: never break the app for analytics.
  }
}

/**
 * Tracks an allow-listed event. Duplicates of the same (name, entity) within
 * 30 s are dropped client-side; the database rejects a second session_started
 * for the same session (unique index).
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

  const payload: Record<string, unknown> = {
    user_id: uid,
    session_id: sessionId,
    name,
    surface: ctx.surface,
  };
  if (ctx.page) payload.page = safeKey(ctx.page);
  if (ctx.entityType) payload.entity_type = safeKey(ctx.entityType, 32);
  if (ctx.entityId) payload.entity_id = safeKey(ctx.entityId, 120);

  // Duplicate session_started / rate limit / offline: ignored.
  void supabase.from('analytics_events').insert(payload).then(
    () => undefined,
    () => undefined
  );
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

/** Admin-only (the RPC checks private.is_admin()). Aggregated in the database. */
export async function fetchUsageMetrics(): Promise<UsageMetrics> {
  const { data, error } = await supabase.rpc('admin_usage_metrics');
  if (error) throw new Error(error.message);
  const d = (data || {}) as Record<string, unknown>;
  const n = (k: string) => Number(d[k] || 0);
  return {
    totalUsers: n('total_users'),
    dau: n('dau'),
    wau: n('wau'),
    mau: n('mau'),
    newLast7d: n('new_last_7d'),
    newLast30d: n('new_last_30d'),
    singleSessionUsers: n('single_session_users'),
    computedAt: d.computed_at ? new Date(String(d.computed_at)) : new Date(),
  };
}

/** Hard cap per refresh (rows read by the admin panel). */
export const RECENT_EVENTS_CAP = 3000;

/**
 * Admin-only (RLS). Most recent events in the window; aggregation in the browser.
 * `truncated` = the cap was hit, so older events of the window are not counted.
 */
export async function fetchRecentEvents(days = 30): Promise<{ events: RecentEvent[]; truncated: boolean }> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('analytics_events')
    .select('user_id, name, surface, page, entity_type, entity_id, created_at')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(RECENT_EVENTS_CAP);
  if (error) throw new Error(error.message);
  const rows = (data || []) as Array<Record<string, unknown>>;
  const events = rows.map((x) => ({
    uid: String(x.user_id || ''),
    name: x.name as RecentEvent['name'],
    surface: String(x.surface || ''),
    page: String(x.page || ''),
    entityType: String(x.entity_type || ''),
    entityId: String(x.entity_id || ''),
    createdAt: x.created_at ? new Date(String(x.created_at)) : new Date(0),
  }));
  return { events, truncated: rows.length >= RECENT_EVENTS_CAP };
}
