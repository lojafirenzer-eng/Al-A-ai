/**
 * Client for the local "Leitor do Seller" agent (tools/leitor-seller/lib/agente.js).
 * The agent listens only on 127.0.0.1 and requires the pairing code on every call.
 */
import { readPairingFromHash } from './agentPairing.ts';

export const AGENT_URL = 'http://127.0.0.1:47321';

const TOKEN_KEY = 'mansory.leitor.token';

export interface AgentStatus {
  agente: 'leitor-seller';
  versao: number;
  rodando: string | null;
  desde: string | null;
  ultimaTarefa: { tipo: string; em: string; resultado: Record<string, unknown> } | null;
  logadoEm: string | null;
  ultimaLeitura: string | null;
  ultimoErro: { em: string; msg: string } | null;
  agendamento: { horario: string | null; ultimoDia: string | null };
}

export interface AgentLogEvent {
  em: string;
  tipo: string;
  url?: string;
  motivo?: string;
  videos?: number;
  anuncios?: number;
  [k: string]: unknown;
}

export function getSavedAgentToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

/**
 * If the page was opened by the agent (/admin#parear=<code>), saves the code, removes it from the
 * address bar and returns true. Called once when the admin area mounts.
 */
export function consumePairingFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const code = readPairingFromHash(window.location.hash);
  if (!code) return false;
  saveAgentToken(code);
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    /* ignore */
  }
  return true;
}

export function saveAgentToken(token: string): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage unavailable: the code must be pasted again next time.
  }
}

export class AgentError extends Error {
  constructor(message: string, readonly kind: 'offline' | 'unauthorized' | 'busy' | 'other') {
    super(message);
  }
}

async function call<T>(token: string, method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${AGENT_URL}${path}`, {
      method,
      headers: { 'x-mansory-token': token, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      // Local agent: never cache, never send cookies.
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    throw new AgentError('Agente desligado ou inacessível neste computador.', 'offline');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401) throw new AgentError('Código de pareamento inválido.', 'unauthorized');
  if (res.status === 409) throw new AgentError(String(data.erro || 'Já existe uma tarefa em andamento.'), 'busy');
  if (!res.ok) throw new AgentError(String(data.erro || `Erro ${res.status}`), 'other');
  if (data.ok === false) throw new AgentError(String(data.erro || 'Já existe uma tarefa em andamento.'), 'busy');
  return data as T;
}

export interface AdsPowerProfile {
  id: string;
  nome: string;
  grupo: string;
}

/** Result of `POST /captura` (tools/leitor-seller/lib/captura.js). */
export interface CaptureResult {
  sessao: 'ok' | 'precisa_login';
  imagem?: string;
  texto?: string;
  endereco: string;
  titulo: string;
  capturadoEm: string;
}

export type ExecFlow = 'colaboracao_direcionada' | 'cupom_vendedor';
export type ExecAction =
  | { tipo: 'clicar'; x: number; y: number }
  | { tipo: 'digitar'; texto: string }
  | { tipo: 'tecla'; nome: 'Enter' | 'Tab' | 'Escape' | 'Backspace' }
  | { tipo: 'rolar'; direcao: 'cima' | 'baixo' }
  | { tipo: 'esperar' };

export const agent = {
  status: (t: string) => call<AgentStatus>(t, 'GET', '/status'),
  log: (t: string, n = 40) => call<{ eventos: AgentLogEvent[] }>(t, 'GET', `/registro?n=${n}`),
  exportData: (t: string) => call<Record<string, unknown>>(t, 'GET', '/exportacao'),
  openLogin: (t: string) => call<{ ok: true }>(t, 'POST', '/login'),
  read: (t: string, completa: boolean) => call<{ ok: true }>(t, 'POST', '/ler', { completa }),
  schedule: (t: string, horario: string | null) => call<{ horario: string | null }>(t, 'POST', '/agendamento', { horario }),
  listProfiles: async (t: string) => (await call<{ perfis: AdsPowerProfile[] }>(t, 'GET', '/adspower/perfis')).perfis,
  capture: (t: string, body: { perfil: string; pagina: 'produtos' }) => call<CaptureResult>(t, 'POST', '/captura', body),
  // Publication executor (tools/leitor-seller/lib/execucao.js)
  execStart: (t: string, body: { perfil: string; fluxo: ExecFlow }) => call<{ endereco: string }>(t, 'POST', '/execucao/iniciar', body),
  execShot: (t: string) => call<{ imagem: string; endereco: string; titulo: string }>(t, 'POST', '/execucao/print', {}),
  execAct: (t: string, acao: ExecAction) => call<{ endereco: string }>(t, 'POST', '/execucao/acao', { acao }),
  execPublish: (t: string) => call<{ ok: true }>(t, 'POST', '/execucao/publicar', {}),
  execEnd: (t: string) => call<{ ok: true }>(t, 'POST', '/execucao/encerrar', {}),
};
