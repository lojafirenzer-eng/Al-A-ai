/**
 * Pure aggregation helpers for analytics (no Firebase imports → unit-testable).
 */
import type { AnalyticsEventName } from './analytics.ts';

export interface RecentEvent {
  uid: string;
  name: AnalyticsEventName;
  surface: string;
  page: string;
  entityType: string;
  entityId: string;
  createdAt: Date;
}

export interface EntityRanking {
  entityId: string;
  total: number;
  uniqueUsers: number;
}

/** Ranks entities for one event name by unique users, then total occurrences. */
export function rankEntities(events: RecentEvent[], name: AnalyticsEventName, top = 10): EntityRanking[] {
  const map = new Map<string, { total: number; users: Set<string> }>();
  for (const e of events) {
    if (e.name !== name || !e.entityId) continue;
    const cur = map.get(e.entityId) || { total: 0, users: new Set<string>() };
    cur.total += 1;
    cur.users.add(e.uid);
    map.set(e.entityId, cur);
  }
  return Array.from(map.entries())
    .map(([entityId, v]) => ({ entityId, total: v.total, uniqueUsers: v.users.size }))
    .sort((a, b) => b.uniqueUsers - a.uniqueUsers || b.total - a.total)
    .slice(0, top);
}

/** Unique users per event name (feature adoption). */
export function usersPerEvent(events: RecentEvent[]): Record<string, number> {
  const out: Record<string, Set<string>> = {};
  for (const e of events) (out[e.name] ||= new Set()).add(e.uid);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.size]));
}
