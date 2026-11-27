/**
 * Mansory Intelligence — publication in the Seller Center (admin only).
 * Loop: agent screenshot → private evidence → /api/intelligence/act (Claude picks ONE action) → agent executes.
 * The agent's network lock blocks any change until `approveAndPublish` (admin approval) opens a short window.
 */
import { supabase } from './supabase.ts';
import { authedFetch } from './api.ts';
import { agent, type ExecAction, type ExecFlow } from './sellerAgent.ts';
import { nextStatus, type ActionType, type Brief, type JobStatus, type Phase } from './publicationFlow.ts';
import { EVIDENCE_BUCKET } from './intelligenceService.ts';

export const FILL_MAX_STEPS = 40;
export const FILL_MAX_MS = 10 * 60 * 1000;
export const PUBLISH_MAX_STEPS = 15;

export interface PublicationJob {
  id: string;
  storeId: string;
  flow: ExecFlow;
  referenceType: 'commission_campaign' | 'official_coupon';
  referenceId: string;
  sampleCampaignId: string | null;
  status: JobStatus;
  summary: string;
  error: string;
  resultExternalId: string;
  resultLink: string;
  stepsCount: number;
  inputTokens: number;
  outputTokens: number;
  createdAt: string;
  approvedAt: string | null;
}

export interface ClaudeAction {
  tipo: ActionType;
  motivo: string;
  x?: number;
  y?: number;
  texto?: string;
  nome?: 'Enter' | 'Tab' | 'Escape' | 'Backspace';
  direcao?: 'cima' | 'baixo';
  resumo?: string;
  id_externo?: string;
  link?: string;
}

export interface StepEvent {
  n: number;
  phase: Phase;
  action: ClaudeAction;
  evidencePath: string;
}

type Row = Record<string, unknown>;

function fromRow(r: Row): PublicationJob {
  return {
    id: String(r.id),
    storeId: String(r.store_id),
    flow: r.flow as ExecFlow,
    referenceType: r.reference_type as PublicationJob['referenceType'],
    referenceId: String(r.reference_id),
    sampleCampaignId: r.sample_campaign_id ? String(r.sample_campaign_id) : null,
    status: r.status as JobStatus,
    summary: String(r.summary || ''),
    error: String(r.error || ''),
    resultExternalId: String(r.result_external_id || ''),
    resultLink: String(r.result_link || ''),
    stepsCount: Number(r.steps_count) || 0,
    inputTokens: Number(r.input_tokens) || 0,
    outputTokens: Number(r.output_tokens) || 0,
    createdAt: String(r.created_at || ''),
    approvedAt: r.approved_at ? String(r.approved_at) : null,
  };
}

const msg = (e: unknown) => (e instanceof Error ? e.message : 'erro desconhecido').slice(0, 300);

export async function listJobs(limit = 50): Promise<PublicationJob[]> {
  const { data, error } = await supabase.from('tiktok_publication_jobs').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error('Não foi possível ler as tarefas de publicação.');
  return ((data || []) as Row[]).map(fromRow);
}

export async function listSteps(jobId: string): Promise<StepEvent[]> {
  const { data } = await supabase.from('tiktok_publication_steps').select('*').eq('job_id', jobId).order('n');
  return ((data || []) as Row[]).map((r) => ({ n: Number(r.n), phase: r.phase as Phase, action: r.action as ClaudeAction, evidencePath: String(r.evidence_path || '') }));
}

export async function createJob(p: { storeId: string; flow: ExecFlow; referenceType: PublicationJob['referenceType']; referenceId: string; sampleCampaignId?: string | null }): Promise<PublicationJob> {
  const { data, error } = await supabase
    .from('tiktok_publication_jobs')
    .insert({ store_id: p.storeId, flow: p.flow, reference_type: p.referenceType, reference_id: p.referenceId, sample_campaign_id: p.sampleCampaignId || null })
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(error?.code === '42501' ? error.message || 'Sem aceite do lojista ou sem perfil do AdsPower.' : 'Não foi possível criar a tarefa.');
  }
  return fromRow(data as Row);
}

async function patchJob(id: string, fields: Row): Promise<PublicationJob> {
  const { data, error } = await supabase.from('tiktok_publication_jobs').update(fields).eq('id', id).select('*').single();
  if (error || !data) throw new Error(error?.message || 'Não foi possível atualizar a tarefa.');
  return fromRow(data as Row);
}

async function callAct(body: { imagem: string; fluxo: ExecFlow; fase: Phase; campanha: Brief; historico: string[] }) {
  const res = await authedFetch('/api/intelligence/act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const out = (await res.json().catch(() => ({}))) as { error?: string; action?: ClaudeAction; usage?: { input_tokens: number; output_tokens: number } };
  if (!res.ok || !out.action) throw new Error(out.error || `Falha ao decidir a ação (${res.status})`);
  return { action: out.action, usage: out.usage || { input_tokens: 0, output_tokens: 0 } };
}

function toExec(a: ClaudeAction): ExecAction | null {
  if (a.tipo === 'clicar' && typeof a.x === 'number' && typeof a.y === 'number') return { tipo: 'clicar', x: a.x, y: a.y };
  if (a.tipo === 'digitar' && a.texto) return { tipo: 'digitar', texto: a.texto };
  if (a.tipo === 'tecla' && a.nome) return { tipo: 'tecla', nome: a.nome };
  if (a.tipo === 'rolar' && a.direcao) return { tipo: 'rolar', direcao: a.direcao };
  if (a.tipo === 'esperar') return { tipo: 'esperar' };
  return null;
}

/**
 * Runs one phase of the loop. Returns the final job (status decided by `nextStatus`) or throws.
 */
async function runLoop(p: {
  job: PublicationJob;
  token: string;
  brief: Brief;
  phase: Phase;
  maxSteps: number;
  deadline: number;
  onStep?: (s: StepEvent) => void;
}): Promise<{ job: PublicationJob; last: ClaudeAction | null }> {
  let job = p.job;
  const history: string[] = [];
  let n = job.stepsCount;
  for (let i = 0; i < p.maxSteps; i += 1) {
    if (Date.now() > p.deadline) return { job: await patchJob(job.id, { status: 'precisa_humano', error: 'Tempo limite da tarefa atingido.' }), last: null };
    const shot = await agent.execShot(p.token);
    n += 1;
    const path = `${job.storeId}/jobs/${job.id}/${n}.jpg`;
    const bytes = Uint8Array.from(atob(shot.imagem), (c) => c.charCodeAt(0));
    await supabase.storage.from(EVIDENCE_BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
    const { action, usage } = await callAct({ imagem: shot.imagem, fluxo: job.flow, fase: p.phase, campanha: p.brief, historico: history });
    await supabase.from('tiktok_publication_steps').insert({ job_id: job.id, n, phase: p.phase, action, evidence_path: path });
    p.onStep?.({ n, phase: p.phase, action, evidencePath: path });
    history.push(`${n}. ${action.tipo}${action.motivo ? `: ${action.motivo}` : ''}`.slice(0, 200));
    job = await patchJob(job.id, {
      steps_count: n,
      input_tokens: job.inputTokens + usage.input_tokens,
      output_tokens: job.outputTokens + usage.output_tokens,
    });
    const status = nextStatus(job.status, action.tipo, p.phase);
    if (status) {
      const fields: Row = { status };
      if (action.tipo === 'formulario_pronto') fields.summary = (action.resumo || '').slice(0, 1500);
      if (action.tipo === 'publicado_confirmado') {
        fields.result_external_id = (action.id_externo || '').slice(0, 128);
        fields.result_link = /^https:\/\//i.test(action.link || '') ? (action.link || '').slice(0, 600) : '';
      }
      if (status === 'precisa_humano' || status === 'falhou') fields.error = (action.motivo || 'Parado pelo executor.').slice(0, 500);
      return { job: await patchJob(job.id, fields), last: action };
    }
    const exec = toExec(action);
    if (exec) await agent.execAct(p.token, exec);
  }
  return { job: await patchJob(job.id, { status: 'precisa_humano', error: `Limite de ${p.maxSteps} passos atingido.` }), last: null };
}

/** Phase A: fill the form with the network lock closed. Leaves the agent session open when awaiting approval. */
export async function runFill(p: { job: PublicationJob; token: string; profileId: string; brief: Brief; onStep?: (s: StepEvent) => void }): Promise<PublicationJob> {
  let job = await patchJob(p.job.id, { status: 'preenchendo', error: '' });
  try {
    await agent.execStart(p.token, { perfil: p.profileId, fluxo: job.flow });
    const r = await runLoop({ job, token: p.token, brief: p.brief, phase: 'preencher', maxSteps: FILL_MAX_STEPS, deadline: Date.now() + FILL_MAX_MS, onStep: p.onStep });
    job = r.job;
    if (job.status !== 'aguardando_aprovacao') await agent.execEnd(p.token).catch(() => undefined);
    return job;
  } catch (e) {
    await agent.execEnd(p.token).catch(() => undefined);
    return patchJob(job.id, { status: 'falhou', error: msg(e) });
  }
}

/**
 * Phase B: admin approved → open the short publication window, publish, verify on screen.
 * The campaign/coupon is updated by the database (private.apply_publication_result) when the job
 * reaches 'concluida' — admins never write the seller's records directly.
 */
export async function approveAndPublish(p: {
  job: PublicationJob;
  token: string;
  adminUid: string;
  brief: Brief;
  onStep?: (s: StepEvent) => void;
}): Promise<PublicationJob> {
  let job = await patchJob(p.job.id, { status: 'publicando', approved_by: p.adminUid });
  try {
    await agent.execPublish(p.token);
    const r = await runLoop({ job, token: p.token, brief: p.brief, phase: 'publicar', maxSteps: PUBLISH_MAX_STEPS, deadline: Date.now() + FILL_MAX_MS, onStep: p.onStep });
    return r.job;
  } catch (e) {
    return job.status === 'publicando' ? patchJob(job.id, { status: 'precisa_humano', error: msg(e) }) : job;
  } finally {
    await agent.execEnd(p.token).catch(() => undefined);
  }
}

export async function rejectJob(p: { job: PublicationJob; token: string; reason: string }): Promise<PublicationJob> {
  await agent.execEnd(p.token).catch(() => undefined);
  return patchJob(p.job.id, { status: 'recusada', rejection_reason: p.reason.slice(0, 300) || 'Recusada pelo admin.' });
}

export async function failJob(p: { job: PublicationJob; token: string; reason: string }): Promise<PublicationJob> {
  await agent.execEnd(p.token).catch(() => undefined);
  return patchJob(p.job.id, { status: 'falhou', error: p.reason.slice(0, 500) });
}
