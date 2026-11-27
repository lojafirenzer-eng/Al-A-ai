/**
 * Account administration (admin-only, enforced by RLS in Supabase):
 * user directory (user_activity + profiles) and account blocking (account_status).
 */
import { supabase } from './supabase.ts';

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
  displayName?: string;
}

export const USER_PAGE_SIZE = 50;

/** Opaque pagination cursor: number of rows already loaded. */
export type UserPageCursor = number;

/** Most recently active users first, paginated. */
export async function fetchUserActivityPage(
  cursor?: UserPageCursor | null
): Promise<{ rows: UserActivityRecord[]; cursor: UserPageCursor | null }> {
  const from = cursor || 0;
  const { data, error } = await supabase
    .from('user_activity')
    .select('user_id, first_seen_at, last_seen_at, sessions_count, last_surface')
    .order('last_seen_at', { ascending: false })
    .range(from, from + USER_PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  const list = (data || []) as Array<Record<string, unknown>>;
  const ids = list.map((r) => String(r.user_id));
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profiles } = await supabase.from('profiles').select('id, display_name').in('id', ids);
    for (const p of (profiles || []) as Array<Record<string, unknown>>) names.set(String(p.id), String(p.display_name || ''));
  }
  const rows = list.map((r) => ({
    uid: String(r.user_id),
    firstSeenAt: String(r.first_seen_at || ''),
    lastSeenAt: String(r.last_seen_at || ''),
    sessionsCount: Number(r.sessions_count || 0),
    lastSurface: String(r.last_surface || ''),
    displayName: names.get(String(r.user_id)) || undefined,
  }));
  return { rows, cursor: list.length === USER_PAGE_SIZE ? from + USER_PAGE_SIZE : null };
}

/** Small table: only accounts that were ever blocked/unblocked. */
export async function fetchAccountStatuses(): Promise<Record<string, AccountStatusRecord>> {
  const { data, error } = await supabase.from('account_status').select('user_id, status, reason, updated_at');
  if (error) throw new Error(error.message);
  const out: Record<string, AccountStatusRecord> = {};
  for (const r of (data || []) as Array<Record<string, unknown>>) {
    const uid = String(r.user_id);
    out[uid] = {
      uid,
      status: r.status === 'blocked' ? 'blocked' : 'active',
      reason: String(r.reason || ''),
      updatedAt: String(r.updated_at || ''),
      updatedByEmail: '',
    };
  }
  return out;
}

/** Blocks or reactivates an account and writes the audit log. */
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
  const { data: s } = await supabase.auth.getSession();
  const adminId = s.session?.user.id;
  if (!adminId) throw new Error('Faça login novamente.');
  const { error } = await supabase.from('account_status').upsert({
    user_id: params.uid,
    status: params.status,
    reason,
    updated_at: new Date().toISOString(),
    updated_by: adminId,
  });
  if (error) throw new Error(error.code === '42501' ? 'Sem permissão para alterar esta conta.' : error.message);
  await supabase.from('admin_audit_logs').insert({
    actor_id: adminId,
    actor_email: params.adminEmail.slice(0, 160),
    action: params.status === 'blocked' ? 'Conta bloqueada' : 'Conta reativada',
    details: `${params.displayName.slice(0, 200) || params.uid}${reason ? ` · Motivo: ${reason}` : ''}`.slice(0, 600),
    target_type: 'user',
    target_id: params.uid.slice(0, 128),
  });
}

/** Status of the signed-in user, re-checked periodically and on focus. */
export function watchMyAccountStatus(
  uid: string,
  onChange: (status: AccountStatusRecord | null) => void
): () => void {
  let stopped = false;
  const check = async () => {
    const { data } = await supabase
      .from('account_status')
      .select('status, reason, updated_at')
      .eq('user_id', uid)
      .maybeSingle();
    if (stopped) return;
    if (!data) return onChange(null);
    const d = data as Record<string, unknown>;
    onChange({
      uid,
      status: d.status === 'blocked' ? 'blocked' : 'active',
      reason: String(d.reason || ''),
      updatedAt: String(d.updated_at || ''),
      updatedByEmail: '',
    });
  };
  void check().catch(() => onChange(null));
  const timer = window.setInterval(() => void check().catch(() => undefined), 120_000);
  const onFocus = () => void check().catch(() => undefined);
  window.addEventListener('focus', onFocus);
  return () => {
    stopped = true;
    window.clearInterval(timer);
    window.removeEventListener('focus', onFocus);
  };
}
