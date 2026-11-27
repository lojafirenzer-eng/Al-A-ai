import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Brain, Clock, Download, LogIn, Play, RefreshCw, Zap } from 'lucide-react';
import { PageHeader, StatusText } from '../ui/MansoryUI.tsx';
import {
  agent,
  AgentError,
  getSavedAgentToken,
  saveAgentToken,
  type AgentLogEvent,
  type AgentStatus,
} from '../../lib/sellerAgent.ts';
import { parseSellerExport } from '../../lib/sellerImport.ts';
import { importSellerExport } from '../../lib/sellerImportService.ts';
import { supabase } from '../../lib/supabase.ts';
import { AdminCaptureSection } from './AdminCaptureSection.tsx';
import { AdminPublishSection } from './AdminPublishSection.tsx';

type Conn = 'checking' | 'online' | 'offline' | 'unauthorized' | 'no-token';

const fmt = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('pt-BR') : '—');
const btn =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed';

const EVENT_LABEL: Record<string, string> = {
  pagina: 'Página aberta',
  bloqueado: 'Pedido bloqueado (proteção)',
  consulta: 'Lista de vídeos lida',
  'consulta-anuncios': 'Anúncios lidos',
  'consulta-erro': 'Falha numa leitura',
  leitura: 'Leitura iniciada',
  'leitura-fim': 'Leitura concluída',
  captcha: 'Captcha não resolvido',
  'janela-login': 'Janela de login aberta',
  'janela-fechada': 'Janela de login fechada',
  recarregar: 'Página recarregada',
  captura: 'Print tirado (Intelligence)',
};

/**
 * Admin control of the "cérebro" (Leitor do Seller) running on this computer:
 * status, Seller login, readings, daily schedule, activity log and import to the database.
 */
export function AdminBrainTab() {
  const [token, setToken] = useState(getSavedAgentToken());
  const [tokenInput, setTokenInput] = useState('');
  const [conn, setConn] = useState<Conn>(token ? 'checking' : 'no-token');
  const [status, setStatus] = useState<AgentStatus | null>(null);
  const [events, setEvents] = useState<AgentLogEvent[]>([]);
  const [schedule, setSchedule] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [stores, setStores] = useState<Array<{ id: string; name: string }>>([]);
  const [storeId, setStoreId] = useState('');
  const [importing, setImporting] = useState(false);
  const timer = useRef<number | null>(null);

  async function refresh(t = token) {
    if (!t) {
      setConn('no-token');
      return;
    }
    try {
      const st = await agent.status(t);
      setStatus(st);
      setConn('online');
      setSchedule((prev) => prev || st.agendamento.horario || '');
      const log = await agent.log(t, 40);
      setEvents(log.eventos.slice().reverse());
    } catch (e) {
      setConn(e instanceof AgentError && e.kind === 'unauthorized' ? 'unauthorized' : 'offline');
    }
  }

  // Poll fast while a task runs, slowly otherwise (local calls, no cloud cost).
  useEffect(() => {
    void refresh();
    const tick = () => {
      void refresh();
      timer.current = window.setTimeout(tick, status?.rodando ? 4000 : 30000);
    };
    timer.current = window.setTimeout(tick, status?.rodando ? 4000 : 30000);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [token, status?.rodando]);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    void supabase
      .from('stores')
      .select('id, name')
      .order('name')
      .limit(500)
      .then(({ data }) => setStores((data || []) as Array<{ id: string; name: string }>));
  }, [session?.user.id]);

  function connect() {
    const t = tokenInput.trim();
    if (!t) return;
    saveAgentToken(t);
    setToken(t);
    setTokenInput('');
    setConn('checking');
    void refresh(t);
  }

  async function act(label: string, fn: () => Promise<unknown>) {
    setNotice(null);
    try {
      await fn();
      setNotice({ ok: true, text: label });
      void refresh();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Falha ao falar com o agente.' });
    }
  }

  async function saveSchedule(value: string | null) {
    await act(value ? `Leitura diária agendada para ${value} (horário de Brasília).` : 'Agendamento desligado.', async () => {
      const r = await agent.schedule(token, value);
      setSchedule(r.horario || '');
    });
  }

  async function importLatest() {
    if (!session) return;
    setImporting(true);
    setNotice(null);
    try {
      const data = await agent.exportData(token);
      const parsed = parseSellerExport(JSON.stringify(data));
      if (!parsed.rows.length) throw new Error('A última leitura não tem números de vídeos ainda.');
      const n = await importSellerExport({
        parsed,
        storeId: storeId || null,
        userId: session.user.id,
        fileName: `agente-${new Date().toISOString().slice(0, 16)}`,
      });
      setNotice({ ok: true, text: `${n} linhas enviadas ao banco (${parsed.organicCount} de vídeos, ${parsed.adCount} de anúncios). Reenviar não duplica.` });
    } catch (e) {
      setNotice({
        ok: false,
        text: e instanceof Error && !/^\{/.test(e.message) ? e.message : 'Não foi possível enviar ao banco.',
      });
    } finally {
      setImporting(false);
    }
  }

  const running = Boolean(status?.rodando);
  const online = conn === 'online';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cérebro · Leitor do Seller"
        description="Comande daqui o leitor que roda neste computador: login no Seller, leituras, agendamento, registro e envio dos números de vídeos para o banco da Mansory."
        secondaryAction={
          <button type="button" onClick={() => void refresh()} className={`${btn} border border-[#EEDCFA] bg-white hover:bg-[#F8F2FC]`}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Atualizar
          </button>
        }
      />

      {/* 1. Connection */}
      <section className="rounded-2xl border border-[#EEDCFA] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Brain className="h-4 w-4 text-[#A82BEF]" aria-hidden="true" /> Conexão com o agente
          </h3>
          {conn === 'online' && <StatusText tone="success" label="Conectado" />}
          {conn === 'checking' && <StatusText tone="neutral" label="Verificando…" />}
          {conn === 'offline' && <StatusText tone="warning" label="Agente desligado" />}
          {conn === 'unauthorized' && <StatusText tone="danger" label="Código inválido" />}
          {conn === 'no-token' && <StatusText tone="neutral" label="Não pareado" />}
        </div>

        {(conn === 'offline' || conn === 'no-token' || conn === 'unauthorized') && (
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-xs text-[#4A4B57]">
            <li>Neste computador, abra a pasta do Leitor do Seller e dê dois cliques em <strong>5 - Ligar agente do painel.bat</strong>.</li>
            <li>Deixe a janela aberta e copie o <strong>código de pareamento</strong> que aparece nela.</li>
            <li>Cole abaixo e clique em Conectar (só na primeira vez neste navegador).</li>
          </ol>
        )}
        {conn !== 'online' && (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label className="flex-1 text-xs font-semibold">
              <span className="sr-only">Código de pareamento</span>
              <input
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Código de pareamento"
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-xl border border-[#EEDCFA] px-3 py-2.5 font-mono text-xs"
              />
            </label>
            <button type="button" onClick={connect} className={`${btn} bg-[#111111] text-white`}>
              Conectar
            </button>
          </div>
        )}
        {online && (
          <p className="mt-2 text-[11px] text-[#6E7080]">
            O agente só aceita comandos deste site e com o código de pareamento. Ele só lê o Seller: não clica, não altera
            a loja e não envia o seu login para ninguém.{' '}
            <button type="button" className="underline" onClick={() => { saveAgentToken(''); setToken(''); setConn('no-token'); }}>
              Desparear
            </button>
          </p>
        )}
      </section>

      {online && status && (
        <>
          {/* 2. Situation + actions */}
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#EEDCFA] bg-white p-4 text-xs">
              <h3 className="mb-3 text-sm font-bold">Situação</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                <dt className="text-[#6E7080]">Login no Seller</dt>
                <dd>{status.logadoEm ? `Ok desde ${fmt(status.logadoEm)}` : <span className="text-amber-800">Não feito</span>}</dd>
                <dt className="text-[#6E7080]">Última leitura</dt>
                <dd>{fmt(status.ultimaLeitura)}</dd>
                <dt className="text-[#6E7080]">Tarefa agora</dt>
                <dd>{running ? `${status.rodando} (desde ${fmt(status.desde)})` : 'Nenhuma'}</dd>
                <dt className="text-[#6E7080]">Último resultado</dt>
                <dd>
                  {status.ultimaTarefa
                    ? status.ultimaTarefa.resultado.erro
                      ? <span className="text-red-700">{String(status.ultimaTarefa.resultado.erro)}</span>
                      : `${status.ultimaTarefa.tipo}: ${String(status.ultimaTarefa.resultado.videos ?? 0)} vídeos, ${String(status.ultimaTarefa.resultado.anuncios ?? 0)} anúncios`
                    : '—'}
                </dd>
                {status.ultimoErro && (
                  <>
                    <dt className="text-[#6E7080]">Último erro</dt>
                    <dd className="text-red-700">{status.ultimoErro.msg} · {fmt(status.ultimoErro.em)}</dd>
                  </>
                )}
              </dl>
            </div>

            <div className="space-y-3 rounded-2xl border border-[#EEDCFA] bg-white p-4">
              <h3 className="text-sm font-bold">Ações</h3>
              <div className="grid gap-2 sm:grid-cols-3">
                <button type="button" disabled={running} onClick={() => void act('Janela de login aberta no computador. Entre no Seller e feche a janela ao terminar.', () => agent.openLogin(token))} className={`${btn} border border-[#EEDCFA] bg-white hover:bg-[#F8F2FC]`}>
                  <LogIn className="h-4 w-4" aria-hidden="true" /> Login no Seller
                </button>
                <button type="button" disabled={running || !status.logadoEm} onClick={() => void act('Leitura completa iniciada (alguns minutos, janela minimizada).', () => agent.read(token, true))} className={`${btn} bg-[#111111] text-white`}>
                  <Play className="h-4 w-4" aria-hidden="true" /> Ler agora
                </button>
                <button type="button" disabled={running || !status.logadoEm} onClick={() => void act('Leitura rápida iniciada.', () => agent.read(token, false))} className={`${btn} border border-[#EEDCFA] bg-white hover:bg-[#F8F2FC]`}>
                  <Zap className="h-4 w-4" aria-hidden="true" /> Leitura rápida
                </button>
              </div>
              <p className="text-[11px] text-[#6E7080]">
                Se o Seller pedir captcha, a janela aparece na tela deste computador e espera você resolver.
              </p>

              <div className="border-t border-[#F3E8FB] pt-3">
                <label className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <Clock className="h-4 w-4 text-[#A82BEF]" aria-hidden="true" /> Leitura diária às
                  <input type="time" value={schedule} onChange={(e) => setSchedule(e.target.value)} className="rounded-lg border border-[#EEDCFA] px-2 py-1.5 font-mono" />
                  <button type="button" onClick={() => void saveSchedule(schedule || null)} className={`${btn} min-h-[36px] bg-[#111111] text-white`}>
                    Salvar
                  </button>
                  {status.agendamento.horario && (
                    <button type="button" onClick={() => void saveSchedule(null)} className={`${btn} min-h-[36px] border border-[#EEDCFA]`}>
                      Desligar
                    </button>
                  )}
                </label>
                <p className="mt-1 text-[11px] text-[#6E7080]">
                  Roda uma vez por dia enquanto o agente estiver ligado neste computador
                  {status.agendamento.ultimoDia ? ` · última execução agendada: ${status.agendamento.ultimoDia}` : ''}.
                </p>
              </div>
            </div>
          </section>

          {/* 3. Send to database */}
          <section className="rounded-2xl border border-[#EEDCFA] bg-white p-4">
            <h3 className="text-sm font-bold">Enviar números para o banco da Mansory</h3>
            {!session ? (
              <p className="mt-2 text-xs text-[#4A4B57]">
                Para gravar no banco, entre também na conta do novo banco (Supabase):{' '}
                <a className="font-semibold text-[#70219A] underline" href="/?supabase-auth=1" target="_blank" rel="noopener noreferrer">
                  entrar
                </a>
                . Depois volte e clique em Atualizar.
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                <label className="flex-1 text-xs font-semibold">
                  Loja
                  <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className="mt-1 w-full rounded-xl border border-[#EEDCFA] bg-white px-3 py-2.5 text-sm">
                    <option value="">Sem loja vinculada (admin)</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" disabled={importing || running} onClick={() => void importLatest()} className={`${btn} bg-[#A82BEF] text-white`}>
                  <Download className="h-4 w-4" aria-hidden="true" /> {importing ? 'Enviando…' : 'Enviar última leitura'}
                </button>
                <a href="/?importar-seller=1" target="_blank" rel="noopener noreferrer" className={`${btn} border border-[#EEDCFA]`}>
                  Ver ranking de vídeos
                </a>
              </div>
            )}
          </section>

          {/* 3b. Mansory Intelligence: AdsPower profiles and screenshot captures */}
          {session && <AdminCaptureSection token={token} stores={stores} busy={running} />}

          {/* 3c. Mansory Intelligence: publication of collaborations and coupons (admin approves) */}
          {session && <AdminPublishSection token={token} stores={stores} busy={running} />}

          {notice && (
            <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl px-4 py-3 text-xs ${notice.ok ? 'bg-[#F8F2FC]' : 'bg-red-50 text-red-800'}`}>
              {notice.text}
            </p>
          )}

          {/* 4. Activity log */}
          <section className="rounded-2xl border border-[#EEDCFA] bg-white p-4">
            <h3 className="text-sm font-bold">Registro do agente</h3>
            <p className="mb-2 text-[11px] text-[#6E7080]">Cada página aberta e cada pedido bloqueado pela proteção de só-leitura.</p>
            {events.length === 0 ? (
              <p className="text-xs text-[#6E7080]">Nenhuma atividade ainda.</p>
            ) : (
              <ul className="max-h-80 divide-y divide-[#F3E8FB] overflow-y-auto text-xs">
                {events.map((ev, i) => (
                  <li key={`${ev.em}-${i}`} className="flex flex-wrap gap-x-3 py-1.5">
                    <span className="font-mono text-[#6E7080]">{fmt(ev.em)}</span>
                    <span className={ev.tipo === 'bloqueado' || ev.tipo === 'consulta-erro' || ev.tipo === 'captcha' ? 'text-amber-800' : ''}>
                      {EVENT_LABEL[ev.tipo] || ev.tipo}
                    </span>
                    {typeof ev.videos === 'number' && <span>{ev.videos} vídeos</span>}
                    {ev.url && <span className="truncate text-[#6E7080]">{ev.url.replace(/^https:\/\//, '')}</span>}
                    {ev.motivo && <span className="text-[#6E7080]">({ev.motivo})</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
