/**
 * Server-side verification of Supabase Auth access tokens.
 *
 * The browser signs in with Supabase Auth. Every endpoint that spends money
 * (AI calls, outbound fetches) or changes data must know WHO is calling, so the
 * token is verified with Supabase itself (GET /auth/v1/user) — identity never
 * comes from the request body. Admin = a row in public.admin_users (read with
 * the caller's own token, under RLS) + confirmed e-mail; no hardcoded e-mails.
 *
 * Dependency-free (fetch + node:crypto) and with no relative imports, so it runs
 * both in server.ts and in the Vercel Function (api/index.ts).
 */
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

// Public values (the same the browser receives). Never the service_role key.
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://vzxgvgvvxdfadodkrrcc.supabase.co').replace(/\/+$/, '');
const SUPABASE_PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_FEsbjjclmUNNARQ0dluMYQ_mIX-r58C';

export interface AuthIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthIdentity;
}

interface SupabaseUserPayload {
  id?: unknown;
  email?: unknown;
  email_confirmed_at?: unknown;
}

/** Pure mapping of the /auth/v1/user payload. Exported for unit tests. */
export function identityFromSupabaseUser(payload: SupabaseUserPayload | null, hasAdminRow: boolean): AuthIdentity | null {
  if (!payload || typeof payload.id !== 'string') return null;
  if (!/^[0-9a-f-]{36}$/i.test(payload.id)) return null;
  const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
  const emailVerified = typeof payload.email_confirmed_at === 'string' && payload.email_confirmed_at.length > 0;
  return { uid: payload.id, email, emailVerified, isAdmin: emailVerified && hasAdminRow };
}

/** Rough shape check before calling Supabase (a JWT has three base64url parts). */
export function looksLikeJwt(token: string): boolean {
  return token.length > 20 && token.length < 8192 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
}

const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 500;
const cache = new Map<string, { identity: AuthIdentity; expiresAt: number }>();

function cacheKey(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function verifySupabaseToken(token: string): Promise<AuthIdentity | null> {
  if (!looksLikeJwt(token)) return null;
  const key = cacheKey(token);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.identity;

  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` };
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers });
    if (!res.ok) return null;
    const payload = (await res.json()) as SupabaseUserPayload;
    let hasAdminRow = false;
    if (typeof payload.id === 'string') {
      const adminRes = await fetch(
        `${SUPABASE_URL}/rest/v1/admin_users?select=user_id&user_id=eq.${encodeURIComponent(payload.id)}`,
        { headers }
      );
      if (adminRes.ok) {
        const rows = (await adminRes.json()) as unknown[];
        hasAdminRow = Array.isArray(rows) && rows.length > 0;
      }
    }
    const identity = identityFromSupabaseUser(payload, hasAdminRow);
    if (identity) {
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
      cache.set(key, { identity, expiresAt: Date.now() + CACHE_TTL_MS });
    }
    return identity;
  } catch (err) {
    console.error('[auth] Supabase token verification unavailable:', err);
    return null;
  }
}

function bearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

/** Attaches req.authUser when a valid token is present; never rejects. */
export async function optionalUser(req: AuthRequest, _res: Response, next: NextFunction) {
  const token = bearer(req);
  if (token) {
    const identity = await verifySupabaseToken(token);
    if (identity) req.authUser = identity;
  }
  next();
}

/** Requires a signed-in user with a confirmed e-mail. */
export async function requireUser(req: AuthRequest, res: Response, next: NextFunction) {
  const token = bearer(req);
  if (!token) return res.status(401).json({ error: 'Faça login para continuar.' });
  const identity = await verifySupabaseToken(token);
  if (!identity) return res.status(401).json({ error: 'Sessão inválida ou expirada. Entre novamente.' });
  if (!identity.emailVerified) {
    return res.status(403).json({ error: 'Confirme seu e-mail para usar este recurso.' });
  }
  req.authUser = identity;
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser) return res.status(401).json({ error: 'Faça login para continuar.' });
  if (!req.authUser.isAdmin) return res.status(403).json({ error: 'Acesso restrito à administração.' });
  next();
}
