import { useEffect, useState } from 'react';
import { CheckCircle2, Megaphone, RefreshCw, Send, XCircle } from 'lucide-react';
import { useAuth } from '../../state/AuthContext.tsx';
import { useCreatorRewardsStore } from '../../state/useCreatorRewardsStore.tsx';
import { campaignBrief, couponBrief, type Brief, type JobStatus } from '../../lib/publicationFlow.ts';
import {
  approveAndPublish,
  createJob,
  failJob,
  listJobs,
  listSteps,
  rejectJob,
  runFill,
  type PublicationJob,
  type StepEvent,
} from '../../lib/publicationService.ts';
import { evidenceUrl, listLinkedProfiles } from '../../lib/intelligenceService.ts';
import { getStoreAutomationConsent } from '../../lib/platformService.ts';
import { agent } from '../../lib/sellerAgent.ts';

const btn =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed';
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');

const STATUS: Record<JobStatus, { label: string; cls: string }> = {
  na_fila: { label: 'Na fila', cls: 'bg-slate-100 text-slate-700' },
  preenchendo: { label: 'Preenchendo', cls: 'bg-indigo-50 text-indigo-800' },
  aguardando_aprovacao: { label: 'Aguardando sua aprovação', cls: 'bg-amber-50 text-amber-900' },
  publicando: { label: 'Publicando', cls: 'bg-indigo-50 text-indigo-800' },
  concluida: { label: 'Publicada e confirmada', cls: 'bg-emerald-50 text-emerald-800' },
  recusada: { label: 'Recusada', cls: 'bg-slate-100 text-slate-700' },
  precisa_humano: { label: 'Precisa de você', cls: 'bg-red-50 text-red-800' },
  falhou: { label: 'Falhou', cls: 'bg-red-50 text-red-800' },
};

type Item = { kind: 'campanha' | 'cupom'; id: string; title: string; brief: Brief; sampleId: string | null };

/**
 * Mansory Intelligence (second delivery): Claude fills the collaboration/coupon form in the
 * seller's Seller Center with the network lock closed; the admin reviews the screenshot and
 * approves the final click; the result is verified on screen and lands on the seller's record.
 */
export function AdminPublishSection({ token, stores, busy }: { token: string; stores: Array<{ id: string; name: string }>; busy: boolean }) {
  const { user } = useAuth();
  const { state } = useCreatorRewardsStore();
  const [storeId, setStoreId] = useState('');
  const [consent, setConsent] = useState<Record<string, string | null>>({});
  const [linked, setLinked] = useState<Record<string, { profileId: string; label: string }>>({});
  const [jobs, setJobs] = useState<PublicationJob[]>([]);
  const [selected, setSelected] = useState<PublicationJob | null>(null);
  const [steps, setSteps] = useState<StepEvent[]>([]);
  const [shotUrl, setShotUrl] = useState('');
  const [running, setRunning] = useState(false);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const link = storeId ? linked[storeId] : undefined;
  const hasConsent = Boolean(storeId && consent[storeId]);

  const items: Item[] = storeId
    ? [
        ...state.commissionCampaigns
          .filter((c) => c.storeId === storeId)
          .map((c) => {
            const samples = state.sampleCampaigns.find((s) => s.storeId === storeId && s.productId && s.productId === c.productId) || null;
            return { kind: 'campanha' as const, id: c.id, title: `${c.campaignName} · ${c.desiredCommissionPct}%`, brief: campaignBrief(c, samples), sampleId: samples?.id || null };
          }),
        ...state.officialCoupons
          .filter((c) => c.storeId === storeId)
          .map((c) => ({ kind: 'cupom' as const, id: c.id, title: `Cupom ${c.couponName}`, brief: couponBrief(c), sampleId: null })),
      ]
    : [];
  const itemFor = (job: PublicationJob) => items.find((i) => i.id === job.referenceId);

  async function reload() {
    try {
      setJobs(await listJobs());
      setLinked(await listLinkedProfiles());
      if (stores.length) setConsent(await getStoreAutomationConsent(stores.map((s) => s.id)));
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Falha ao carregar.' });
    }
  }

  useEffect(() => {
    void reload();
  }, [stores.length]);

  useEffect(() => {
    if (!selected) return setSteps([]);
    void listSteps(selected.id).then(setSteps).catch(() => setSteps([]));
  }, [selected?.id, selected?.status]);

  const lastShot = steps.length ? steps[steps.length - 1].evidencePath : '';
  useEffect(() => {
    if (!lastShot) return setShotUrl('');
    void evidenceUrl(lastShot).then(setShotUrl);
  }, [lastShot]);

  const onStep = (s: StepEvent) => setSteps((prev) => [...prev, s]);

  async function finish(job: PublicationJob) {
    setSelected(job);
    setJobs(await listJobs());
    setMessage({ ok: job.status !== 'falhou' && job.status !== 'precisa_humano', text: `${STATUS[job.status].label}${job.error ? ` — ${job.error}` : ''}` });
  }

  async function start(item: Item) {
    if (!link || !storeId) return;
    setRunning(true);
    setMessage(null);
    setSteps([]);
    try {
      const job = await createJob({
        storeId,
        flow: item.kind === 'campanha' ? 'colaboracao_direcionada' : 'cupom_vendedor',
        referenceType: item.kind === 'campanha' ? 'commission_campaign' : 'official_coupon',
        referenceId: item.id,
        sampleCampaignId: item.sampleId,
      });
      setSelected(job);
      await finish(await runFill({ job, token, profileId: link.profileId, brief: item.brief, onStep }));
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Falha ao iniciar.' });
    } finally {
      setRunning(false);
    }
  }

  async function retry(job: PublicationJob) {
    const item = itemFor(job);
    const profile = linked[job.storeId];
    if (!item || !profile) return setMessage({ ok: false, text: 'Campanha ou perfil não encontrado para refazer.' });
    setRunning(true);
    await agent.execEnd(token).catch(() => undefined);
    try {
      await finish(await runFill({ job, token, profileId: profile.profileId, brief: item.brief, onStep }));
    } finally {
      setRunning(false);
    }
  }

  async function approve(job: PublicationJob) {
    const item = itemFor(job);
    if (!item || !user) return;
    setRunning(true);
    try {
      await finish(await approveAndPublish({ job, token, adminUid: user.uid, brief: item.brief, onStep }));
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Não foi possível publicar.' });
    } finally {
      setRunning(false);
    }
  }

  async function reject(job: PublicationJob) {
    setRunning(true);
    try {
      await finish(await rejectJob({ job, token, reason }));
      setReason('');
    } finally {
      setRunning(false);
    }
  }

  async function giveUp(job: PublicationJob) {
    setRunning(true);
    try {
      await finish(await failJob({ job, token, reason: reason || 'Encerrada pelo admin.' }));
    } finally {
      setRunning(false);
    }
  }

  const locked = busy || running || !token;
  const storeName = (id: string) => stores.find((s) => s.id === id)?.name || 'Loja';

  return (
    <section className="rounded-2xl border border-[#EEDCFA] bg-white p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Megaphone className="h-4 w-4 text-[#A82BEF]" aria-hidden="true" /> Publicar no Seller Center (colaborações e cupons)
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            O Claude preenche o formulário com a rede travada. Nada é salvo no TikTok até você aprovar o print final.
          </p>
        </div>
        <button type="button" onClick={() => void reload()} className={`${btn} border border-[#EEDCFA]`} aria-label="Atualizar lista">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <label className="block text-xs font-semibold">
        Loja
        <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className="mt-1 w-full rounded-xl border border-[#EEDCFA] bg-white px-3 py-2.5 text-sm">
          <option value="">Escolha a loja</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>

      {storeId && (
        <div className="space-y-2 text-xs">
          <p className={hasConsent ? 'text-emerald-700' : 'text-amber-800'}>
            {hasConsent ? `Lojista autorizou em ${fmt(consent[storeId])}.` : 'O lojista ainda não autorizou a publicação pela Mansory (aba da loja no painel do seller).'}
          </p>
          <p className={link ? 'text-emerald-700' : 'text-amber-800'}>
            {link ? `Perfil do AdsPower: ${link.label}` : 'Ligue um perfil do AdsPower a esta loja na seção acima.'}
          </p>
          {items.length === 0 && <p className="text-slate-500">Esta loja não tem campanhas de comissão nem cupons cadastrados.</p>}
          <ul className="divide-y divide-slate-100">
            {items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-sm">{i.title}</span>
                <button type="button" disabled={locked || !hasConsent || !link} onClick={() => void start(i)} className={`${btn} bg-[#A82BEF] text-white`}>
                  <Send className="h-4 w-4" aria-hidden="true" /> Preencher no Seller Center
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {selected && (
        <div className="rounded-xl border border-[#EEDCFA] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {storeName(selected.storeId)} · {selected.flow === 'cupom_vendedor' ? 'Cupom' : 'Colaboração'}
            </p>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS[selected.status].cls}`}>{STATUS[selected.status].label}</span>
          </div>
          {Object.keys(selected.brief).length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer font-semibold">Dados enviados ao preenchimento</summary>
              <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-2">{JSON.stringify(selected.brief, null, 2)}</pre>
            </details>
          )}
          {selected.summary && <p className="whitespace-pre-wrap rounded-lg bg-[#F8F2FC] p-3 text-xs">{selected.summary}</p>}
          {selected.error && <p className="text-xs text-red-700">{selected.error}</p>}
          {selected.resultLink && (
            <a href={selected.resultLink} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#A82BEF] underline">
              Abrir no TikTok Shop
            </a>
          )}
          {shotUrl && <img src={shotUrl} alt="Último print da tela do Seller Center" className="w-full rounded-lg border border-slate-200" />}
          {steps.length > 0 && (
            <ol className="max-h-48 overflow-auto text-xs text-slate-600 space-y-0.5">
              {steps.map((s) => (
                <li key={`${s.n}`}>
                  {s.n}. [{s.phase}] {s.action.tipo}
                  {s.action.motivo ? ` — ${s.action.motivo}` : ''}
                </li>
              ))}
            </ol>
          )}
          {(selected.status === 'aguardando_aprovacao' || selected.status === 'precisa_humano') && (
            <div className="space-y-2">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                placeholder="Motivo (para recusar ou encerrar)"
                className="w-full rounded-xl border border-[#EEDCFA] px-3 py-2.5 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                {selected.status === 'aguardando_aprovacao' && (
                  <button type="button" disabled={locked} onClick={() => void approve(selected)} className={`${btn} bg-emerald-700 text-white`}>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Aprovar e publicar
                  </button>
                )}
                {selected.status === 'precisa_humano' && !selected.approvedAt && (
                  <button type="button" disabled={locked} onClick={() => void retry(selected)} className={`${btn} bg-[#A82BEF] text-white`}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" /> Preencher de novo
                  </button>
                )}
                <button type="button" disabled={locked} onClick={() => void reject(selected)} className={`${btn} border border-slate-300`}>
                  <XCircle className="h-4 w-4" aria-hidden="true" /> Recusar
                </button>
                {selected.status === 'precisa_humano' && (
                  <button type="button" disabled={locked} onClick={() => void giveUp(selected)} className={`${btn} border border-red-300 text-red-700`}>
                    Encerrar como falha
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {jobs.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-500">Histórico</p>
          <ul className="mt-1 divide-y divide-slate-100">
            {jobs.map((j) => (
              <li key={j.id}>
                <button type="button" onClick={() => setSelected(j)} className="flex w-full flex-wrap items-center justify-between gap-2 py-2 text-left text-xs">
                  <span>
                    {fmt(j.createdAt)} · {storeName(j.storeId)} · {j.flow === 'cupom_vendedor' ? 'Cupom' : 'Colaboração'}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS[j.status].cls}`}>{STATUS[j.status].label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`rounded-xl px-4 py-3 text-xs ${message.ok ? 'bg-[#F8F2FC]' : 'bg-red-50 text-red-800'}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}
