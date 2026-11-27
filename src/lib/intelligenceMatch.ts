/** Pure helpers of the Mansory Intelligence capture flow (no Supabase imports → unit-testable). */

function normalize(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Does the store name shown on screen match the chosen store? `null` = name not visible. */
export function storeMatches(expected: string, visible: string): boolean | null {
  const v = normalize(visible || '');
  if (!v) return null;
  const e = normalize(expected || '');
  if (!e) return null;
  return v.includes(e) || e.includes(v);
}

/** SHA-256 (hex) of the decoded bytes of a base64 image. */
export async function sha256Hex(base64: string): Promise<string> {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
