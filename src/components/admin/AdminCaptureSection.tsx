import { useEffect, useState } from 'react';
import { Camera, Link2, RefreshCw } from 'lucide-react';
import { agent, AgentError, type AdsPowerProfile } from '../../lib/sellerAgent.ts';
import {
  evidenceUrl,
  linkProfile,
  listCaptures,
  listLinkedProfiles,
  runCapture,
  type CaptureRecord,
  type CaptureStatus,
} from '../../lib/intelligenceService.ts';

const btn =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed';
const fmt = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');

const STATUS: Record<CaptureStatus, { label: string; cls: string }> = {
  ok: { label: 'Lida', cls: 'bg-emerald-50 text-emerald-800' },
  precisa_login: { label: 'Perfil sem login', cls: 'bg-amber-50 text-amber-900' },
  loja_divergente: { label: 'Loja na tela é outra', cls: 'bg-red-50 text-red-800' },
  erro: { label: 'Erro', cls: 'bg-red-50 text-red-800' },
};

/**
 * Mansory Intelligence (first delivery): link each store to an AdsPower profile, capture the
 * Seller Center product list, show what Claude read next to the screenshot, keep the history.
 */
export function AdminCaptureSection({ token, stores, busy }: { token: string; stores: Array<{ id: string; name: string }>; busy: boolean }) {
  const [storeId, setStoreId] = useState('');
  const [profiles, setProfiles] = useState<AdsPowerProfile[]>([]);
  const [linked, setLinked] = useState<Record<string, { profileId: string; label: string }>>({});
  const [profileChoice, setProfileChoice] = useState('');
  const [capturing, setCapturing] = useState(false);
  const [current, setCurrent] = useState<CaptureRecord | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [history, setHistory] = useState<CaptureRecord[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const store = stores.find((s) => s.id === storeId);
  const link = storeId ? linked[storeId] : undefined;

  async function loadProfiles() {
    setMessage(null);
    try {
      setProfiles(await agent.listProfiles(token));
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'AdsPower não respondeu.' });
    }
  }

  useEffect(() => {
    void listLinkedProfiles().then(setLinked).catch(() => setLinked({}));
    if (token) void loadProfiles();
  }, [token]);

  useEffect(() => {
    setCurrent(null);
    setImageUrl('');
    setProfileChoice(storeId ? linked[storeId]?.profileId || '' : '');
    if (!storeId) return setHistory([]);
    void listCaptures(storeId).then(setHistory).catch(() => setHistory([]));
  }, [storeId, linked]);

  useEffect(() => {
    if (!current?.evidencePath) return setImageUrl('');
    void evidenceUrl(current.evidencePath).then(setImageUrl);
  }, [current?.id]);

  async function saveLink() {
    if (!storeId || !profileChoice) return;
    const p = profiles.find((x) => x.id === profileChoice);
    try {
      await linkProfile(storeId, profileChoice, p ? p.nome : profileChoice);
      setLinked(await listLinkedProfiles());
      setMessage({ ok: true, text: 'Perfil do AdsPower ligado à loja.' });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Falha ao ligar o perfil.' });
    }
  }

  async function capture() {
    if (!store || !link) return;
    setCapturing(true);
    setMessage(null);
    try {
      const rec = await runCapture({ token, storeId: store.id, storeName: store.name, profileId: link.profileId });
      setCurrent(rec);
      setHistory(await listCaptures(store.id));
      if (rec.reused) setMessage({ ok: true, text: 'A tela não mudou desde a última captura: mostrei a leitura anterior (sem gastar uma nova leitura do Claude).' });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof AgentError && e.kind === 'busy' ? 'O agente já está executando outra tarefa. Aguarde e tente de novo.' : e instanceof Error ? e.message : 'Falha na captura.' });
    } finally {
      setCapturing(false);
    }
  }

  const tokens = history.reduce((n, c) => n + c.inputTokens + c.outputTokens, 0);
  const ex = current?.extracted;

  return (
    <section className="rounded-2xl border border-[#EEDCFA] bg-white p-4" aria-labelledby="captura-titulo">
      <h3 id="captura-titulo" className="text-sm font-bold">Lojas e captura (AdsPower → Seller Center → Claude)</h3>
      <p className="mt-1 text-[11px] text-[#6E7080]">
        O agente abre o perfil do AdsPower ligado à loja, tira o print da lista de produtos (só leitura) e o Claude lê os dados. Cada captura fica registrada com o print como evidência.
      </p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-xs font-semibold">
          Loja
          <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className="mt-1 w-full rounded-xl border border-[#EEDCFA] bg-white px-3 py-2.5 text-sm">
            <option value="">Escolha a loja</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {linked[s.id] ? ' · perfil ligado' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <label className="flex-1 text-xs font-semibold">
            Perfil do AdsPower
            <select value={profileChoice} onChange={(e) => setProfileChoice(e.target.value)} disabled={!storeId} className="mt-1 w-full rounded-xl border border-[#EEDCFA] bg-white px-3 py-2.5 text-sm">
              <option value="">{profiles.length ? 'Escolha o perfil' : 'Nenhum perfil (AdsPower aberto?)'}</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                  {p.grupo ? ` · ${p.grupo}` : ''} ({p.id})
                </option>
              ))}
            </select>
          </label>
          <button type="button" aria-label="Recarregar perfis do AdsPower" onClick={() => void loadProfiles()} className={`${btn} border border-[#EEDCFA]`}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!storeId || !profileChoice || profileChoice === link?.profileId} onClick={() => void saveLink()} className={`${btn} border border-[#EEDCFA]`}>
          <Link2 className="h-4 w-4" aria-hidden="true" /> Ligar perfil à loja
        </button>
        <button type="button" disabled={!link || capturing || busy} onClick={() => void capture()} className={`${btn} bg-[#A82BEF] text-white`}>
          <Camera className="h-4 w-4" aria-hidden="true" /> {capturing ? 'Abrindo perfil e capturando…' : 'Capturar página de produtos'}
        </button>
      </div>
      {storeId && !link && <p className="mt-2 text-xs text-amber-900">Ligue um perfil do AdsPower a esta loja para poder capturar.</p>}

      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`mt-3 rounded-xl px-3 py-2 text-xs ${message.ok ? 'bg-[#F8F2FC]' : 'bg-red-50 text-red-800'}`}>
          {message.text}
        </p>
      )}

      {current && (
        <div className="mt-4 space-y-3" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-full px-2.5 py-1 font-semibold ${STATUS[current.status].cls}`}>{STATUS[current.status].label}</span>
            <span>Loja na tela: <strong>{current.visibleStoreName || '—'}</strong></span>
            {current.confidence != null && <span>Confiança: {Math.round(current.confidence * 100)}%</span>}
            <span className="text-[#6E7080]">{fmt(current.capturedAt)}</span>
          </div>
          {current.status === 'precisa_login' && (
            <p className="text-xs text-amber-900">Entre na loja do Seller Center dentro desse perfil no AdsPower e capture de novo.</p>
          )}
          {current.error && current.status === 'erro' && <p className="text-xs text-red-800">{current.error}</p>}
          {current.doubtfulFields.length > 0 && (
            <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Confira antes de usar:</strong> {current.doubtfulFields.join(' · ')}
            </div>
          )}
          {ex?.paginacao?.ha_mais && (
            <p className="text-xs text-amber-900">
              A lista tem mais páginas ({ex.paginacao.atual ?? '?'} de {ex.paginacao.total ?? '?'}): esta captura mostra só a página visível.
            </p>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {imageUrl ? (
              <a href={imageUrl} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-[#EEDCFA]">
                <img src={imageUrl} alt="Print da página de produtos do Seller Center" className="w-full" />
              </a>
            ) : (
              <div className="rounded-xl border border-dashed border-[#EEDCFA] p-6 text-center text-xs text-[#6E7080]">Sem print nesta captura.</div>
            )}
            <div className="space-y-3 overflow-x-auto">
              {(ex?.indicadores || []).length > 0 && (
                <ul className="grid grid-cols-2 gap-2 text-xs">
                  {ex!.indicadores!.map((i, k) => (
                    <li key={k} className="rounded-xl bg-[#F8F2FC] px-3 py-2">
                      <span className="block text-[#6E7080]">{i.nome}</span>
                      <strong>{i.valor} {i.unidade}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {(ex?.tabelas || []).map((t, k) => (
                <table key={k} className="w-full text-left text-xs">
                  <caption className="mb-1 text-left font-semibold">{t.titulo || 'Tabela'}</caption>
                  <thead>
                    <tr>{t.colunas.map((c, j) => <th key={j} scope="col" className="border-b border-[#EEDCFA] px-2 py-1">{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {t.linhas.map((l, j) => (
                      <tr key={j} className="border-b border-[#F3E8FB]">{l.map((c, m) => <td key={m} className="px-2 py-1">{c}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              ))}
              {ex?.observacoes && <p className="text-xs text-[#4A4B57]">{ex.observacoes}</p>}
            </div>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-bold">Histórico desta loja</h4>
          <p className="text-[11px] text-[#6E7080]">{history.length} capturas · {tokens.toLocaleString('pt-BR')} tokens do Claude usados</p>
          <ul className="mt-2 divide-y divide-[#F3E8FB] text-xs">
            {history.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setCurrent(c)} className="flex w-full flex-wrap items-center gap-x-3 py-1.5 text-left hover:bg-[#F8F2FC]">
                  <span className="font-mono text-[#6E7080]">{fmt(c.capturedAt)}</span>
                  <span className={`rounded-full px-2 py-0.5 ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
                  {c.confidence != null && <span>{Math.round(c.confidence * 100)}%</span>}
                  <span className="text-[#6E7080]">{(c.inputTokens + c.outputTokens).toLocaleString('pt-BR')} tokens</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
