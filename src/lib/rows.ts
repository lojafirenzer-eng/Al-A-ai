/**
 * Postgres rows (snake_case) <-> app objects (camelCase).
 * The app's mappers were written for camelCase documents; converting rows here
 * lets them be reused unchanged.
 */

/** DB column -> app field, where the plain camelCase conversion is not enough. */
const FROM_DB_ALIASES: Record<string, string> = {
  owner_id: 'ownerUid',
  creator_id: 'creatorUid',
  user_id: 'uid',
  upgraded_15_confirmed: 'upgraded15Confirmed',
  followers_count: 'followers',
};

const snakeToCamel = (k: string) => k.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());

export function fromDb(row: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!row) return out;
  for (const [k, v] of Object.entries(row)) out[FROM_DB_ALIASES[k] || snakeToCamel(k)] = v;
  return out;
}

const TO_DB_ALIASES: Record<string, string> = {
  ownerUid: 'owner_id',
  upgraded15Confirmed: 'upgraded_15_confirmed',
};

const camelToSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/**
 * App object -> row, keeping ONLY the listed columns (anything else, such as
 * legacy fields, is dropped). Empty strings become null for date/uuid columns.
 */
export function toDb(
  obj: Record<string, unknown>,
  allowed: readonly string[],
  nullable: readonly string[] = []
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    const col = TO_DB_ALIASES[k] || camelToSnake(k);
    if (!allowed.includes(col)) continue;
    out[col] = nullable.includes(col) && (v === '' || v === null) ? null : v;
  }
  return out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuidOrNull = (v: unknown): string | null => (typeof v === 'string' && UUID.test(v) ? v : null);
export const dateOrNull = (v: unknown): string | null =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
export const isoOrNull = (v: unknown): string | null =>
  typeof v === 'string' && v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null;

export function rowIso(value: unknown): string {
  if (typeof value === 'string' && value) return value;
  return new Date().toISOString();
}
