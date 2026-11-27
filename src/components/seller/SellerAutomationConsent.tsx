import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../state/AuthContext.tsx';
import { getStoreAutomationConsent, setStoreAutomationConsent } from '../../lib/platformService.ts';

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * The store owner authorizes (or withdraws) the Mansory agent to create collaborations and coupons
 * in their Seller Center. Without it, the database refuses any publication job for the store.
 */
export function SellerAutomationConsent({ stores }: { stores: Array<{ id: string; name: string }> }) {
  const { user } = useAuth();
  const ids = stores.map((s) => s.id).filter((id) => UUID.test(id));
  const [consent, setConsent] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!user || !ids.length) return;
    void getStoreAutomationConsent(ids).then(setConsent).catch(() => setConsent({}));
  }, [user?.uid, ids.join(',')]);

  if (!user || !ids.length) return null;

  async function toggle(storeId: string, on: boolean) {
    if (!user) return;
    setBusy(storeId);
    setMessage(null);
    try {
      await setStoreAutomationConsent(storeId, user.uid, on);
      setConsent(await getStoreAutomationConsent(ids));
      setMessage({ ok: true, text: on ? 'Aceite registrado.' : 'Aceite retirado. A Mansory não publica mais nada nesta loja.' });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Falha ao salvar.' });
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
      <div className="flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-indigo-700 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900">Publicação pela Mansory no seu Seller Center</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Com o seu aceite, a equipe da Mansory pode criar no seu Seller Center as colaborações com creators e os cupons
            que você cadastrar aqui. Cada publicação é revisada e aprovada por um administrador antes do clique final,
            e fica registrada com prints. Você pode retirar o aceite quando quiser.
          </p>
        </div>
      </div>
      <ul className="divide-y divide-slate-100">
        {stores
          .filter((s) => UUID.test(s.id))
          .map((s) => {
            const at = consent[s.id];
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{s.name}</p>
                  <p className="text-xs text-slate-500">{at ? `Aceite dado em ${new Date(at).toLocaleString('pt-BR')}` : 'Sem aceite'}</p>
                </div>
                <button
                  type="button"
                  disabled={busy === s.id}
                  onClick={() => void toggle(s.id, !at)}
                  className={`min-h-[44px] rounded-full px-4 text-xs font-semibold disabled:opacity-50 ${at ? 'border border-slate-300 text-slate-700' : 'bg-indigo-700 text-white'}`}
                >
                  {busy === s.id ? 'Salvando…' : at ? 'Retirar aceite' : 'Autorizar a Mansory'}
                </button>
              </li>
            );
          })}
      </ul>
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-xs ${message.ok ? 'text-emerald-700' : 'text-red-700'}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}
