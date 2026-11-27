import { useState, type FormEvent } from 'react';
import { useFirebaseAuth } from '../../state/FirebaseAuthContext.tsx';

/** E-mail + password sign-in on the admin gate (works after the admin created a password). */
export function AdminPasswordLogin() {
  const { signInWithPassword, sendPasswordReset, authBusy } = useFirebaseAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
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

  return (
    <form onSubmit={onSubmit} className="space-y-2.5 text-left" noValidate>
      <div className="flex items-center gap-3 text-[11px] text-[#6E7080]" aria-hidden="true">
        <span className="h-px flex-1 bg-[#E2E8F0]" /> ou com e-mail e senha <span className="h-px flex-1 bg-[#E2E8F0]" />
      </div>
      <label className="block text-xs font-semibold text-[#0F1016]">
        E-mail
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className="mt-1 w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm font-normal" />
      </label>
      <label className="block text-xs font-semibold text-[#0F1016]">
        Senha
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="mt-1 w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm font-normal" />
      </label>
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`rounded-xl px-3 py-2 text-xs ${msg.ok ? 'bg-[#F8F2FC] text-[#0F1016]' : 'bg-red-50 text-red-800'}`}>
          {msg.text}
        </p>
      )}
      <button type="submit" disabled={authBusy || !email || !password} className="min-h-[48px] w-full rounded-full border border-[#0F1016] px-5 text-sm font-semibold text-[#0F1016] hover:bg-[#FAFAFA] disabled:opacity-50">
        {authBusy ? 'Entrando…' : 'Entrar com senha'}
      </button>
      <button type="button" onClick={() => void onForgot()} className="block text-xs text-[#4A4B57] underline">
        Esqueci minha senha
      </button>
      <p className="text-[11px] text-[#6E7080]">
        Primeiro acesso? Entre com o Google e crie a senha em Visão geral → "Senha de acesso ao painel".
      </p>
    </form>
  );
}

/** Lets the signed-in admin add a password to their Google account. */
export function AdminPasswordSetupCard() {
  const { user, linkPassword, hasPasswordLinked, sendPasswordReset } = useFirebaseAuth();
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
    <section aria-labelledby="admin-pw-title" className="rounded-2xl border border-[#EEDCFA] bg-white p-4">
      <h3 id="admin-pw-title" className="text-sm font-bold text-[#111111]">Senha de acesso ao painel</h3>
      {hasPasswordLinked ? (
        <div className="mt-1 space-y-2 text-xs text-[#4A4B57]">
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
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" className="mt-1 w-full rounded-xl border border-[#EEDCFA] px-3 py-2 text-sm font-normal" />
          </label>
          <label className="text-xs font-semibold">
            Repita a senha
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" className="mt-1 w-full rounded-xl border border-[#EEDCFA] px-3 py-2 text-sm font-normal" />
          </label>
          <button type="submit" disabled={busy || !pw} className="min-h-[40px] rounded-full bg-[#111111] px-4 text-xs font-semibold text-white disabled:opacity-50">
            {busy ? 'Salvando…' : 'Criar senha'}
          </button>
          <p className="text-[11px] text-[#6E7080] sm:col-span-3">Mínimo 10 caracteres, com letras e números. Evite senhas óbvias como "admin123".</p>
        </form>
      )}
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`mt-2 rounded-xl px-3 py-2 text-xs ${msg.ok ? 'bg-[#F8F2FC]' : 'bg-red-50 text-red-800'}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
