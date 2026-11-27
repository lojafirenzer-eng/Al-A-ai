import { useEffect, useState, type ChangeEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase.ts';
import { MAX_IMPORT_BYTES, parseSellerExport, type ParsedSellerExport } from '../../lib/sellerImport.ts';

interface StoreOption {
  id: string;
  name: string;
}

interface TopVideo {
  tiktok_video_id: string;
  kind: 'organic' | 'ad';
  collected_on: string;
  gmv_brl: number | null;
  orders: number | null;
  views: number | null;
  clicks: number | null;
  ctr: number | null;
  ad_cost_brl: number | null;
  ad_roi: number | null;
  title: string | null;
}

const brl = (n: number | null) =>
  n == null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const int = (n: number | null) => (n == null ? '—' : n.toLocaleString('pt-BR'));
const CHUNK = 500;

/**
 * Import of the "Leitor do Seller" export + ranking of best-selling videos (Supabase).
 * Reachable at /?importar-seller=1. Numbers come from TikTok Seller Center, read on the
 * seller's own computer, and are always shown with their source and reading date.
 */
export function SellerDataImportPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [storeId, setStoreId] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedSellerExport | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [period, setPeriod] = useState<'28d' | '7d'>('28d');
  const [kind, setKind] = useState<'organic' | 'ad'>('organic');
  const [top, setTop] = useState<TopVideo[]>([]);
  const [loadingTop, setLoadingTop] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    void (async () => {
      const { data: admin } = await supabase.from('admin_users').select('user_id').eq('user_id', session.user.id).maybeSingle();
      setIsAdmin(Boolean(admin));
      // RLS returns the user's own stores (and, for admins, all of them).
      const { data } = await supabase.from('stores').select('id, name').order('name').limit(500);
      const list = (data || []) as StoreOption[];
      setStores(list);
      if (list.length === 1) setStoreId(list[0].id);
    })();
  }, [session?.user.id]);

  async function loadTop() {
    setLoadingTop(true);
    const { data, error } = await supabase.rpc('top_videos', {
      p_store_id: storeId || null,
      p_period: period,
      p_limit: 50,
    });
    setTop(error ? [] : ((data || []) as TopVideo[]).filter((v) => v.kind === kind).slice(0, 20));
    setLoadingTop(false);
  }

  useEffect(() => {
    if (session) void loadTop();
  }, [session?.user.id, storeId, period, kind]);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    setMessage(null);
    setParsed(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setMessage({ ok: false, text: 'Arquivo grande demais (máximo 5 MB).' });
      return;
    }
    try {
      setParsed(parseSellerExport(await file.text()));
      setFileName(file.name.slice(0, 200));
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Arquivo inválido.' });
    }
  }

  async function runImport() {
    if (!parsed || !session) return;
    if (!storeId && !isAdmin) {
      setMessage({ ok: false, text: 'Escolha a loja desses dados.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const { data: batch, error: batchErr } = await supabase
        .from('metric_import_batches')
        .insert({
          store_id: storeId || null,
          source: 'tiktok_seller_center_local',
          file_name: fileName,
          format: 'mansory.seller-video-metrics.v1',
          rows_count: parsed.rows.length,
          read_at: parsed.readAt,
          imported_by: session.user.id,
        })
        .select('id')
        .single();
      if (batchErr || !batch) throw batchErr || new Error('batch');
      for (let i = 0; i < parsed.rows.length; i += CHUNK) {
        const chunk = parsed.rows.slice(i, i + CHUNK).map((r) => ({
          ...r,
          store_id: storeId || null,
          batch_id: batch.id,
          imported_by: session.user.id,
        }));
        const { error } = await supabase
          .from('video_metrics')
          .upsert(chunk, { onConflict: 'store_id,tiktok_video_id,kind,period,collected_on,source' });
        if (error) throw error;
      }
      setMessage({
        ok: true,
        text: `${parsed.rows.length} linhas importadas (${parsed.organicCount} de vídeos, ${parsed.adCount} de anúncios). Reimportar o mesmo arquivo não duplica nada.`,
      });
      setParsed(null);
      void loadTop();
    } catch {
      setMessage({
        ok: false,
        text: 'Não foi possível importar. Confira se você está logado com a conta dona da loja e tente de novo.',
      });
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <main className="min-h-screen bg-white" aria-busy="true" />;

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-4 text-[#111111]">
        <div className="max-w-sm rounded-2xl border border-[#EEDCFA] p-6 text-center">
          <h1 className="font-display text-lg font-bold">Importar dados do Seller</h1>
          <p className="mt-2 text-sm text-[#4A4B57]">Entre na sua conta para importar os números dos seus vídeos.</p>
          <a href="/?supabase-auth=1" className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-[#111111] px-5 text-sm font-semibold text-white">
            Entrar
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white px-4 py-8 text-[#111111]">
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A82BEF]">Dados de vídeos · TikTok Shop</p>
          <h1 className="mt-1 font-display text-2xl font-bold">Importar dados do Seller</h1>
          <p className="mt-1 text-sm text-[#4A4B57]">
            Números lidos pelo <strong>Leitor do Seller</strong> no seu computador (vendas, pedidos, views e funil por vídeo e
            criativos de anúncio). A Mansory não acessa sua conta do TikTok.
          </p>
        </header>

        <section className="rounded-2xl border border-[#EEDCFA] p-5">
          <h2 className="text-sm font-bold">1. Escolha a loja e o arquivo</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              Loja
              <select
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#EEDCFA] bg-white px-3 py-2.5 text-sm"
              >
                <option value="">{isAdmin ? 'Sem loja vinculada (admin)' : 'Selecione…'}</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {!isAdmin && stores.length === 0 && (
                <span className="mt-1 block text-[11px] font-normal text-[#6E7080]">
                  Nenhuma loja sua no novo banco ainda. Ela aparece aqui depois do cadastro da loja.
                </span>
              )}
            </label>
            <label className="text-xs font-semibold">
              Arquivo <span className="font-normal text-[#6E7080]">(mansory-videos.json)</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void onFile(e)}
                className="mt-1 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#F8F2FC] file:px-4 file:py-2 file:text-xs file:font-semibold"
              />
            </label>
          </div>

          {parsed && (
            <div className="mt-4 rounded-xl bg-[#F8F2FC] px-4 py-3 text-xs">
              <p>
                <strong>{parsed.organicCount}</strong> linhas de vídeos e <strong>{parsed.adCount}</strong> de anúncios
                {parsed.readAt ? ` · lidas em ${new Date(parsed.readAt).toLocaleString('pt-BR')}` : ''}
                {parsed.skipped ? ` · ${parsed.skipped} linhas inválidas ignoradas` : ''}.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runImport()}
                className="mt-3 min-h-[44px] rounded-full bg-[#111111] px-5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'Importando…' : 'Importar'}
              </button>
            </div>
          )}
          {message && (
            <p role={message.ok ? 'status' : 'alert'} className={`mt-3 rounded-xl px-3 py-2 text-xs ${message.ok ? 'bg-[#F8F2FC]' : 'bg-red-50 text-red-800'}`}>
              {message.text}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-[#EEDCFA] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">2. Vídeos que mais vendem</h2>
            <div className="flex gap-2 text-xs">
              <select value={kind} onChange={(e) => setKind(e.target.value as 'organic' | 'ad')} className="min-h-[36px] rounded-full border border-[#EEDCFA] px-3">
                <option value="organic">Vídeos</option>
                <option value="ad">Anúncios GMV Max</option>
              </select>
              <select value={period} onChange={(e) => setPeriod(e.target.value as '28d' | '7d')} className="min-h-[36px] rounded-full border border-[#EEDCFA] px-3">
                <option value="28d">28 dias</option>
                <option value="7d">7 dias</option>
              </select>
            </div>
          </div>

          {loadingTop && <div className="mt-4 h-32 animate-pulse rounded-xl bg-[#F8F2FC]" aria-hidden="true" />}
          {!loadingTop && top.length === 0 && (
            <p className="mt-4 text-xs text-[#6E7080]">Nenhum dado importado para este filtro ainda.</p>
          )}
          {!loadingTop && top.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="text-[#6E7080]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Vídeo</th>
                    <th className="py-2 pr-3 text-right font-medium">Vendas</th>
                    <th className="py-2 pr-3 text-right font-medium">Pedidos</th>
                    <th className="py-2 pr-3 text-right font-medium">{kind === 'ad' ? 'Custo' : 'Views'}</th>
                    <th className="py-2 pr-3 text-right font-medium">{kind === 'ad' ? 'ROI' : 'Cliques'}</th>
                    <th className="py-2 font-medium">Leitura</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3E8FB]">
                  {top.map((v) => (
                    <tr key={`${v.tiktok_video_id}-${v.kind}`}>
                      <td className="py-2 pr-3">
                        <a
                          href={`https://www.tiktok.com/video/${v.tiktok_video_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[#70219A] hover:underline"
                        >
                          {v.title || v.tiktok_video_id}
                        </a>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{brl(v.gmv_brl)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{int(v.orders)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{kind === 'ad' ? brl(v.ad_cost_brl) : int(v.views)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {kind === 'ad' ? (v.ad_roi == null ? '—' : v.ad_roi.toFixed(2)) : int(v.clicks)}
                      </td>
                      <td className="py-2 text-[#6E7080]">{new Date(`${v.collected_on}T12:00:00`).toLocaleDateString('pt-BR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-[11px] text-[#6E7080]">
            Fonte: TikTok Shop Seller Center, lido no computador do seller (inserção identificada, não é integração oficial).
            Vendas atribuídas pelo próprio TikTok no período.
          </p>
        </section>

        <a href="/" className="block text-center text-xs text-[#6E7080] hover:underline">
          Voltar para a Mansory
        </a>
      </div>
    </main>
  );
}
