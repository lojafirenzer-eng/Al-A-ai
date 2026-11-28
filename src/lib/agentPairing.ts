/**
 * Automatic pairing with the local agent: "5 - Ligar agente" opens /admin#parear=<code>.
 * The fragment never reaches the server. Pure reader here; the side effects live in sellerAgent.ts.
 */
const CODE = /^[A-Za-z0-9_-]{16,64}$/;

export function readPairingFromHash(hash: string): string | null {
  const m = /^#parear=(.*)$/.exec(hash || '');
  return m && CODE.test(m[1]) ? m[1] : null;
}
