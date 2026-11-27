import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase.ts';
import {
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogleSupabase,
  signOutSupabase,
  signUpWithEmail,
  updatePassword,
  type AuthResult,
} from '../../lib/supabaseAuth.ts';

type View = 'login' | 'signup' | 'forgot' | 'recovery';

const inputClass =
  'mt-1 w-full rounded-xl border border-[#EEDCFA] bg-white px-3 py-2.5 text-sm text-[#111111] outline-none focus:border-[#A82BEF] focus:ring-2 focus:ring-[#A82BEF]/20';
const primaryBtn =
  'min-h-[44px] w-full rounded-full bg-[#111111] px-4 text-sm font-semibold text-white hover:bg-black disabled:opacity-60';

/**
 * Supabase login (phase 2 of the migration, docs/SUPABASE.md).
 * Reachable at /?supabase-auth=1 (the password-recovery e-mail links here).
 */
export function SupabaseAuthPanel() {
  const params = new URLSearchParams(window.location.search);
  const [view, setView] = useState<View>(params.get('recovery') === '1' ? 'recovery' : 'login');
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AuthResult | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setView('recovery');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function run(action: () => Promise<AuthResult>) {
    setBusy(true);
    setResult(null);
    try {
      setResult(await action());
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (view === 'login') void run(() => signInWithEmail(email, password));
    if (view === 'signup') void run(() => signUpWithEmail(email, password, name));
    if (view === 'forgot') void run(() => requestPasswordReset(email));
    if (view === 'recovery')
      void run(async () => {
        const r = await updatePassword(password);
        if (r.ok) setView('login');
        return r;
      });
  }

  const titles: Record<View, string> = {
    login: 'Entrar na Mansory',
    signup: 'Criar conta',
    forgot: 'Recuperar senha',
    recovery: 'Criar nova senha',
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-10 text-[#111111]">
      <div className="w-full max-w-sm rounded-2xl border border-[#EEDCFA] bg-white p-6 shadow-xs">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A82BEF]">Supabase · teste</p>
        <h1 className="mt-1 font-display text-xl font-bold">{session && view !== 'recovery' ? 'Você está conectado' : titles[view]}</h1>

        {!ready && <div className="mt-6 h-24 animate-pulse rounded-xl bg-[#F8F2FC]" aria-hidden="true" />}

        {ready && session && view !== 'recovery' && (
          <div className="mt-4 space-y-3 text-sm">
            <p className="text-[#4A4B57]">
              Conta: <strong className="text-[#111111]">{session.user.email}</strong>
            </p>
            <p className="text-xs text-[#6E7080]">
              Login pelo {session.user.app_metadata?.provider === 'google' ? 'Google' : 'e-mail'} funcionando. As telas da
              plataforma passam a usar esta conta na próxima etapa da migração.
            </p>
            <button type="button" className={primaryBtn} onClick={() => void signOutSupabase()}>
              Sair
            </button>
          </div>
        )}

        {ready && (!session || view === 'recovery') && (
          <>
            {(view === 'login' || view === 'signup') && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(signInWithGoogleSupabase)}
                  className="mt-5 min-h-[44px] w-full rounded-full border border-[#EEDCFA] bg-white px-4 text-sm font-semibold hover:bg-[#F8F2FC] disabled:opacity-60"
                >
                  Continuar com Google
                </button>
                <div className="my-4 flex items-center gap-3 text-[11px] text-[#6E7080]" aria-hidden="true">
                  <span className="h-px flex-1 bg-[#EEDCFA]" /> ou com e-mail <span className="h-px flex-1 bg-[#EEDCFA]" />
                </div>
              </>
            )}

            <form onSubmit={onSubmit} className="space-y-3" noValidate>
              {view === 'signup' && (
                <label className="block text-xs font-semibold">
                  Nome
                  <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={160} />
                </label>
              )}
              {view !== 'recovery' && (
                <label className="block text-xs font-semibold">
                  E-mail
                  <input
                    className={inputClass}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </label>
              )}
              {view !== 'forgot' && (
                <label className="block text-xs font-semibold">
                  {view === 'recovery' ? 'Nova senha' : 'Senha'}
                  <input
                    className={inputClass}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                    minLength={8}
                    maxLength={72}
                    required
                  />
                  {view !== 'login' && (
                    <span className="mt-1 block text-[11px] font-normal text-[#6E7080]">Mínimo de 8 caracteres, com letras e números.</span>
                  )}
                </label>
              )}

              {result && (
                <p
                  role={result.ok ? 'status' : 'alert'}
                  className={`rounded-xl px-3 py-2 text-xs ${result.ok ? 'bg-[#F8F2FC] text-[#111111]' : 'bg-red-50 text-red-800'}`}
                >
                  {result.message || (result.ok ? 'Pronto.' : '')}
                </p>
              )}

              <button type="submit" disabled={busy} className={primaryBtn}>
                {busy
                  ? 'Aguarde…'
                  : view === 'login'
                    ? 'Entrar'
                    : view === 'signup'
                      ? 'Criar conta'
                      : view === 'forgot'
                        ? 'Enviar link'
                        : 'Salvar nova senha'}
              </button>
            </form>

            <div className="mt-4 flex flex-col gap-1.5 text-xs">
              {view === 'login' && (
                <>
                  <button type="button" className="text-left text-[#70219A] hover:underline" onClick={() => { setView('signup'); setResult(null); }}>
                    Não tem conta? Criar conta
                  </button>
                  <button type="button" className="text-left text-[#70219A] hover:underline" onClick={() => { setView('forgot'); setResult(null); }}>
                    Esqueci minha senha
                  </button>
                </>
              )}
              {view !== 'login' && view !== 'recovery' && (
                <button type="button" className="text-left text-[#70219A] hover:underline" onClick={() => { setView('login'); setResult(null); }}>
                  Já tenho conta: entrar
                </button>
              )}
            </div>
          </>
        )}

        <a href="/" className="mt-6 block text-center text-xs text-[#6E7080] hover:underline">
          Voltar para a Mansory
        </a>
      </div>
    </main>
  );
}
