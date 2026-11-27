/**
 * Supabase authentication flows: Google OAuth, e-mail + password with
 * confirmation, password recovery. See docs/SUPABASE.md for dashboard setup.
 */
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase.ts';
import { isValidEmail, translateAuthError, validatePassword } from './supabaseAuthErrors.ts';

export type AuthResult = { ok: true; message?: string } | { ok: false; message: string };

/** Where Supabase sends the user back after Google / e-mail links. */
function returnUrl(extra = ''): string {
  return `${window.location.origin}/?supabase-auth=1${extra}`;
}

export async function signInWithGoogleSupabase(): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: returnUrl(), queryParams: { prompt: 'select_account' } },
  });
  return error ? { ok: false, message: translateAuthError(error) } : { ok: true };
}

export async function signUpWithEmail(email: string, password: string, fullName: string): Promise<AuthResult> {
  if (!isValidEmail(email)) return { ok: false, message: 'Informe um e-mail válido.' };
  const pwError = validatePassword(password);
  if (pwError) return { ok: false, message: pwError };
  const { error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { emailRedirectTo: returnUrl(), data: { full_name: fullName.trim().slice(0, 160) } },
  });
  if (error) return { ok: false, message: translateAuthError(error) };
  // Same message whether or not the e-mail already existed (no account enumeration).
  return {
    ok: true,
    message: 'Enviamos um link de confirmação para o seu e-mail. Abra-o para ativar a conta.',
  };
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  if (!isValidEmail(email) || !password) return { ok: false, message: 'Informe e-mail e senha.' };
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  return error ? { ok: false, message: translateAuthError(error) } : { ok: true };
}

export async function requestPasswordReset(email: string): Promise<AuthResult> {
  if (!isValidEmail(email)) return { ok: false, message: 'Informe um e-mail válido.' };
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: returnUrl('&recovery=1'),
  });
  if (error) return { ok: false, message: translateAuthError(error) };
  return { ok: true, message: 'Se houver uma conta com esse e-mail, você receberá um link para criar uma nova senha.' };
}

export async function updatePassword(newPassword: string): Promise<AuthResult> {
  const pwError = validatePassword(newPassword);
  if (pwError) return { ok: false, message: pwError };
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  return error ? { ok: false, message: translateAuthError(error) } : { ok: true, message: 'Senha atualizada.' };
}

export async function signOutSupabase(): Promise<void> {
  await supabase.auth.signOut();
}

export async function getSupabaseSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

/** Access token to send to /api/* (verified server-side in phase 4). */
export async function getSupabaseAccessToken(): Promise<string | null> {
  return (await getSupabaseSession())?.access_token ?? null;
}
