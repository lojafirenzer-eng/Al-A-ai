import { useState, type FormEvent } from 'react';
import { useAuth } from '../../state/AuthContext.tsx';

/** Admin gate: e-mail + password only (sign in, first access, forgot password). */
export function AdminPasswordLogin() {
  const { signInWithPassword, sendPasswordReset, createPasswordAccount, authBusy } = useAuth();
  const [mode, setMode] = useState<'login' | 'first'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (mode === 'first') {
      if (password !== password2) {
        setMsg({ ok: false, text: 'As duas senhas não são iguais.' });
        return;
      }
      const r = await createPasswordAccount(email, password);
      setMsg({ ok: r.ok, text: r.message });
      return;
    }
    const r = await signInWithPassword(email, password);
    if (!r.ok) setMsg({ ok: false, text: r.message });
  }

  async function onForgot() {
    if (!email) {
      setMsg({ ok: false, text: 'Digite o e-mail acima e clique de novo em "Esqueci minha senha".' });
      return;
    }
    const r = await sendPasswordReset(email);
    setMsg({ ok: r.ok, text: r.message });
  }

  const input =
    'mt-1.5 h-11 w-full rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-normal text-ink placeholder:text-faint focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15 transition-colors';

  return (
    <form onSubmit={onSubmit} className="space-y-2.5 text-left" noValidate>
      <label className="block text-xs font-semibold text-ink">
        E-mail
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className={input} />
      </label>
      <label className="block text-xs font-semibold text-ink">
        {mode === 'first' ? 'Crie uma senha' : 'Senha'}
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === 'first' ? 'new-password' : 'current-password'}
          className={input}
        />
      </label>
      {mode === 'first' && (
        <label className="block text-xs font-semibold text-ink">
          Repita a senha
          <input type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" className={input} />
          <span className="mt-1 block text-[11px] font-normal text-faint">Mínimo 8 caracteres, com letras e números.</span>
        </label>
      )}
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`rounded-xl px-3 py-2 text-xs ${msg.ok ? 'bg-subtle text-ink' : 'bg-danger-soft text-danger'}`}>
          {msg.text}
        </p>
      )}
      <button
        type="submit"
        disabled={authBusy || !email || !password}
        className="min-h-[48px] w-full rounded-full bg-gradient-to-br from-ink to-ink px-5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {authBusy ? 'Aguarde…' : mode === 'first' ? 'Criar acesso' : 'Entrar'}
      </button>
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
        {mode === 'login' ? (
          <>
            <button type="button" onClick={() => void onForgot()} className="underline">
              Esqueci minha senha
            </button>
            <button type="button" onClick={() => { setMode('first'); setMsg(null); }} className="underline">
              Primeiro acesso
            </button>
          </>
        ) : (
          <button type="button" onClick={() => { setMode('login'); setMsg(null); }} className="underline">
            Já tenho senha: entrar
          </button>
        )}
      </div>
      {mode === 'first' && (
        <p className="text-[11px] text-faint">
          Use o e-mail de administração. Depois de criar, confirme pelo link enviado ao e-mail. Se aparecer que o e-mail já tem
          conta, use "Esqueci minha senha" para definir a senha.
        </p>
      )}
    </form>
  );
}

/** Lets the signed-in admin add a password to their Google account. */
export function AdminPasswordSetupCard() {
  const { user, linkPassword, hasPasswordLinked, sendPasswordReset } = useAuth();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pw !== pw2) {
      setMsg({ ok: false, text: 'As duas senhas não são iguais.' });
      return;
    }
    setBusy(true);
    const r = await linkPassword(pw);
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) {
      setPw('');
      setPw2('');
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="admin-pw-title" className="rounded-2xl border border-line bg-white p-4">
      <h3 id="admin-pw-title" className="text-sm font-bold text-ink">Senha de acesso ao painel</h3>
      {hasPasswordLinked ? (
        <div className="mt-1 space-y-2 text-xs text-muted">
          <p>
            Ativa: você pode entrar em <span className="font-mono">/admin</span> com <strong>{user?.email}</strong> e sua senha.
          </p>
          <button type="button" className="underline" onClick={() => user?.email && void sendPasswordReset(user.email).then((r) => setMsg({ ok: r.ok, text: r.message }))}>
            Trocar senha (enviamos um link por e-mail)
          </button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end" noValidate>
          <label className="text-xs font-semibold">
            Nova senha
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm font-normal" />
          </label>
          <label className="text-xs font-semibold">
            Repita a senha
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm font-normal" />
          </label>
          <button type="submit" disabled={busy || !pw} className="min-h-[40px] rounded-full bg-ink px-4 text-xs font-semibold text-white disabled:opacity-50">
            {busy ? 'Salvando…' : 'Criar senha'}
          </button>
          <p className="text-[11px] text-faint sm:col-span-3">Mínimo 8 caracteres, com letras e números. Evite senhas óbvias como "admin123".</p>
        </form>
      )}
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`mt-2 rounded-xl px-3 py-2 text-xs ${msg.ok ? 'bg-subtle' : 'bg-danger-soft text-danger'}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
