/**
 * Server-side verification of Firebase Auth ID tokens.
 *
 * The browser signs in with Firebase Auth (Google). Any Express endpoint that
 * mutates data or spends money (AI calls, outbound fetches) must know WHO is
 * calling. We verify the Firebase ID token ourselves (RS256, Google's public
 * x509 certs) so the server never trusts identity claims sent by the frontend.
 *
 * Deliberately dependency-free (node:crypto + fetch) so it does not require
 * firebase-admin or a service-account key.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

/** Must match src/lib/firebase.ts and firestore.rules (isBootstrapAdmin). */
export const FIREBASE_ADMIN_EMAILS: string[] = (
  process.env.FIREBASE_ADMIN_EMAILS || 'aloacaicolinas@gmail.com'
)
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export interface FirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

export interface FirebaseAuthRequest extends Request {
  firebaseUser?: FirebaseIdentity;
}

type CertMap = Record<string, string>;

let certCache: { certs: CertMap; expiresAt: number } | null = null;

function readProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) return process.env.FIREBASE_PROJECT_ID;
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return parsed.projectId || '';
  } catch {
    return '';
  }
}

const PROJECT_ID = readProjectId();

async function loadGoogleCerts(): Promise<CertMap> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) return certCache.certs;
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) throw new Error(`Falha ao obter certificados do Firebase (${res.status}).`);
  const certs = (await res.json()) as CertMap;
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
  certCache = { certs, expiresAt: now + Math.max(60, maxAge) * 1000 };
  return certs;
}

function b64urlJson<T>(segment: string): T {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T;
}

interface TokenHeader {
  alg?: string;
  kid?: string;
}

interface TokenClaims {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
}

/**
 * Pure verification given a cert map. Exported for unit tests.
 * Returns null for any invalid / expired / foreign token (never throws).
 */
export function verifyIdTokenWithCerts(
  token: string,
  certs: CertMap,
  projectId: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): FirebaseIdentity | null {
  if (!token || !projectId) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;

  let header: TokenHeader;
  let claims: TokenClaims;
  try {
    header = b64urlJson<TokenHeader>(h);
    claims = b64urlJson<TokenClaims>(p);
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) return null;
  const pem = certs[header.kid];
  if (!pem) return null;

  let signatureOk = false;
  try {
    const publicKey = new crypto.X509Certificate(pem).publicKey;
    signatureOk = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${h}.${p}`),
      publicKey,
      Buffer.from(s, 'base64url')
    );
  } catch {
    return null;
  }
  if (!signatureOk) return null;

  const skew = 60;
  if (claims.aud !== projectId) return null;
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (!claims.sub || typeof claims.sub !== 'string' || claims.sub.length > 128) return null;
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec - skew) return null;
  if (typeof claims.iat !== 'number' || claims.iat > nowSec + skew) return null;
  if (typeof claims.auth_time === 'number' && claims.auth_time > nowSec + skew) return null;

  const email = String(claims.email || '').toLowerCase();
  const emailVerified = claims.email_verified === true;
  return {
    uid: claims.sub,
    email,
    emailVerified,
    isAdmin: emailVerified && FIREBASE_ADMIN_EMAILS.includes(email),
  };
}

export async function verifyFirebaseIdToken(token: string): Promise<FirebaseIdentity | null> {
  try {
    const certs = await loadGoogleCerts();
    return verifyIdTokenWithCerts(token, certs, PROJECT_ID);
  } catch (err) {
    console.error('[auth] Firebase token verification unavailable:', err);
    return null;
  }
}

function bearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

/** Attaches req.firebaseUser when a valid token is present; never rejects. */
export async function optionalFirebaseUser(
  req: FirebaseAuthRequest,
  _res: Response,
  next: NextFunction
) {
  const token = bearer(req);
  if (token) {
    const identity = await verifyFirebaseIdToken(token);
    if (identity) req.firebaseUser = identity;
  }
  next();
}

/** Requires a signed-in Firebase user with a verified e-mail (same bar as firestore.rules). */
export async function requireFirebaseUser(
  req: FirebaseAuthRequest,
  res: Response,
  next: NextFunction
) {
  const token = bearer(req);
  if (!token) return res.status(401).json({ error: 'Faça login para continuar.' });
  const identity = await verifyFirebaseIdToken(token);
  if (!identity) return res.status(401).json({ error: 'Sessão inválida ou expirada. Entre novamente.' });
  if (!identity.emailVerified) {
    return res.status(403).json({ error: 'Confirme seu e-mail para usar este recurso.' });
  }
  req.firebaseUser = identity;
  next();
}

export function requireFirebaseAdmin(req: FirebaseAuthRequest, res: Response, next: NextFunction) {
  if (!req.firebaseUser) return res.status(401).json({ error: 'Faça login para continuar.' });
  if (!req.firebaseUser.isAdmin) return res.status(403).json({ error: 'Acesso restrito à administração.' });
  next();
}
