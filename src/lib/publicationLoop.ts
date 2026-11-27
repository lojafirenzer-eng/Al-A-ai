/**
 * The publication loop, with every side effect injected (unit-testable, no Supabase/agent imports).
 * Per step: screenshot → store it (required) → Claude decides ONE action → record the step (required) → act.
 * A step without stored evidence or without a record stops the job BEFORE anything is executed.
 */
import { historyLines, nextStatus, type ActionType, type JobStatus, type Phase } from './publicationFlow.ts';

export interface LoopAction {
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

export type ScreenAction =
  | { tipo: 'clicar'; x: number; y: number }
  | { tipo: 'digitar'; texto: string }
  | { tipo: 'tecla'; nome: 'Enter' | 'Tab' | 'Escape' | 'Backspace' }
  | { tipo: 'rolar'; direcao: 'cima' | 'baixo' }
  | { tipo: 'esperar' };

export interface LoopJob {
  id: string;
  storeId: string;
  status: string;
  stepsCount: number;
  inputTokens: number;
  outputTokens: number;
}

export interface LoopStep {
  n: number;
  phase: Phase;
  action: LoopAction;
  evidencePath: string;
}

export interface LoopDeps<J extends LoopJob> {
  previousSteps: () => Promise<Array<{ n: number; phase: Phase; action: { tipo: string; motivo?: string } }>>;
  shot: () => Promise<{ imagem: string }>;
  /** Stores the screenshot; false = not stored. */
  upload: (path: string, imagemBase64: string) => Promise<boolean>;
  decide: (history: string[], imagemBase64: string) => Promise<{ action: LoopAction; usage: { input_tokens: number; output_tokens: number } }>;
  /** Records the step; false = not recorded. */
  saveStep: (s: LoopStep) => Promise<boolean>;
  patch: (fields: Record<string, unknown>) => Promise<J>;
  act: (a: ScreenAction) => Promise<void>;
  onStep?: (s: LoopStep) => void;
}

export function toScreenAction(a: LoopAction): ScreenAction | null {
  if (a.tipo === 'clicar' && typeof a.x === 'number' && typeof a.y === 'number') return { tipo: 'clicar', x: a.x, y: a.y };
  if (a.tipo === 'digitar' && a.texto) return { tipo: 'digitar', texto: a.texto };
  if (a.tipo === 'tecla' && a.nome) return { tipo: 'tecla', nome: a.nome };
  if (a.tipo === 'rolar' && a.direcao) return { tipo: 'rolar', direcao: a.direcao };
  if (a.tipo === 'esperar') return { tipo: 'esperar' };
  return null;
}

export async function runSteps<J extends LoopJob>(
  p: { job: J; phase: Phase; maxSteps: number; deadline: number },
  d: LoopDeps<J>,
): Promise<{ job: J; last: LoopAction | null }> {
  let job = p.job;
  // Whole history of the job (fill + publish), so the publish phase knows what was filled in.
  const history = historyLines(await d.previousSteps());
  let n = job.stepsCount;
  const stop = async (error: string) => ({ job: await d.patch({ status: 'precisa_humano', error }), last: null });

  for (let i = 0; i < p.maxSteps; i += 1) {
    if (Date.now() > p.deadline) return stop('Tempo limite da tarefa atingido.');
    const shot = await d.shot();
    n += 1;
    const path = `${job.storeId}/jobs/${job.id}/${n}.jpg`;
    if (!(await d.upload(path, shot.imagem))) return stop(`O print do passo ${n} não foi salvo; tarefa parada sem agir.`);
    const { action, usage } = await d.decide(history, shot.imagem);
    const step: LoopStep = { n, phase: p.phase, action, evidencePath: path };
    if (!(await d.saveStep(step))) return stop(`O passo ${n} não foi registrado; tarefa parada sem agir.`);
    d.onStep?.(step);
    history.push(...historyLines([step]));
    job = await d.patch({
      steps_count: n,
      input_tokens: job.inputTokens + usage.input_tokens,
      output_tokens: job.outputTokens + usage.output_tokens,
    });
    const status = nextStatus(job.status as JobStatus, action.tipo, p.phase);
    if (status) {
      const fields: Record<string, unknown> = { status };
      if (action.tipo === 'formulario_pronto') fields.summary = (action.resumo || '').slice(0, 1500);
      if (action.tipo === 'publicado_confirmado') {
        fields.result_external_id = (action.id_externo || '').slice(0, 128);
        fields.result_link = /^https:\/\//i.test(action.link || '') ? (action.link || '').slice(0, 600) : '';
      }
      if (status === 'precisa_humano' || status === 'falhou') fields.error = (action.motivo || 'Parado pelo executor.').slice(0, 500);
      return { job: await d.patch(fields), last: action };
    }
    const exec = toScreenAction(action);
    if (exec) await d.act(exec);
  }
  return stop(`Limite de ${p.maxSteps} passos atingido.`);
}
