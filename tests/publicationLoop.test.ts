import test from 'node:test';
import assert from 'node:assert/strict';
import { runSteps, type LoopDeps, type LoopAction } from '../src/lib/publicationLoop.ts';

type Job = { id: string; storeId: string; flow: 'cupom_vendedor'; status: string; stepsCount: number; inputTokens: number; outputTokens: number };

function harness(answers: LoopAction[], over: Partial<LoopDeps<Job>> = {}) {
  const log: string[] = [];
  const histories: string[][] = [];
  let job: Job = { id: 'j1', storeId: 's1', flow: 'cupom_vendedor', status: 'preenchendo', stepsCount: 0, inputTokens: 0, outputTokens: 0 };
  const deps: LoopDeps<Job> = {
    previousSteps: async () => [],
    shot: async () => ({ imagem: 'eA==' }),
    upload: async (path) => { log.push(`upload ${path}`); return true; },
    decide: async (h) => { histories.push([...h]); const a = answers.shift(); if (!a) throw new Error('sem resposta'); return { action: a, usage: { input_tokens: 10, output_tokens: 2 } }; },
    saveStep: async (s) => { log.push(`step ${s.n} ${s.action.tipo}`); return true; },
    patch: async (fields) => {
      const f = { ...fields } as Record<string, unknown>;
      // same mapping as fromRow() in publicationService
      if ('steps_count' in f) f.stepsCount = f.steps_count;
      if ('input_tokens' in f) f.inputTokens = f.input_tokens;
      if ('output_tokens' in f) f.outputTokens = f.output_tokens;
      job = { ...job, ...(f as Partial<Job>) }; log.push(`patch ${JSON.stringify(fields)}`); return job; },
    act: async (a) => { log.push(`act ${a.tipo}`); },
    ...over,
  };
  return { deps, log, histories, get job() { return job; } };
}

test('fill phase: acts on screen actions, stops at formulario_pronto with the summary', async () => {
  const h = harness([{ tipo: 'clicar', x: 10, y: 20, motivo: 'abre cupons' }, { tipo: 'digitar', texto: 'BF10', motivo: 'nome' }, { tipo: 'formulario_pronto', motivo: '', resumo: 'BF10 10%' }]);
  const r = await runSteps({ job: h.job, phase: 'preencher', maxSteps: 10, deadline: Date.now() + 60_000 }, h.deps);
  assert.equal(r.job.status, 'aguardando_aprovacao');
  assert.equal((r.job as unknown as { summary: string }).summary, 'BF10 10%');
  assert.deepEqual(h.log.filter((l) => l.startsWith('act')), ['act clicar', 'act digitar']);
  assert.equal(r.job.stepsCount, 3);
  assert.equal(r.job.inputTokens, 30);
});

test('a screenshot that is not stored stops the job before Claude or any action', async () => {
  const h = harness([{ tipo: 'clicar', x: 1, y: 1, motivo: '' }], { upload: async () => false });
  const r = await runSteps({ job: h.job, phase: 'preencher', maxSteps: 10, deadline: Date.now() + 60_000 }, h.deps);
  assert.equal(r.job.status, 'precisa_humano');
  assert.match(String((r.job as unknown as { error: string }).error), /print do passo 1 não foi salvo/);
  assert.equal(h.histories.length, 0, 'Claude not called');
  assert.equal(h.log.some((l) => l.startsWith('act')), false, 'nothing executed');
});

test('a step that is not recorded stops the job before acting', async () => {
  const h = harness([{ tipo: 'clicar', x: 1, y: 1, motivo: '' }], { saveStep: async () => false });
  const r = await runSteps({ job: h.job, phase: 'preencher', maxSteps: 10, deadline: Date.now() + 60_000 }, h.deps);
  assert.equal(r.job.status, 'precisa_humano');
  assert.equal(h.log.some((l) => l.startsWith('act')), false);
});

test('publish phase receives the fill history and numbering continues', async () => {
  const h = harness([{ tipo: 'clicar', x: 5, y: 5, motivo: 'botão Enviar' }, { tipo: 'publicado_confirmado', motivo: '', id_externo: 'CP-1', link: 'https://seller-br.tiktok.com/p/1' }], {
    previousSteps: async () => [{ n: 1, phase: 'preencher', action: { tipo: 'digitar', motivo: 'nome BF10' } }, { n: 2, phase: 'preencher', action: { tipo: 'formulario_pronto', motivo: '' } }],
  });
  const start = { ...h.job, status: 'publicando', stepsCount: 2 };
  const r = await runSteps({ job: start, phase: 'publicar', maxSteps: 5, deadline: Date.now() + 60_000 }, h.deps);
  assert.deepEqual(h.histories[0], ['1. [preencher] digitar: nome BF10', '2. [preencher] formulario_pronto']);
  assert.equal(h.histories[1][2], '3. [publicar] clicar: botão Enviar');
  assert.ok(h.log.includes('upload s1/jobs/j1/3.jpg'));
  assert.equal(r.job.status, 'concluida');
  assert.equal((r.job as unknown as { result_link: string }).result_link, 'https://seller-br.tiktok.com/p/1');
});

test('non-https link from Claude is dropped; step and time limits hand over to a human', async () => {
  const h = harness([{ tipo: 'publicado_confirmado', motivo: '', id_externo: 'X', link: 'javascript:alert(1)' }]);
  const r = await runSteps({ job: { ...h.job, status: 'publicando' }, phase: 'publicar', maxSteps: 5, deadline: Date.now() + 60_000 }, h.deps);
  assert.equal((r.job as unknown as { result_link: string }).result_link, '');

  const loop = harness([{ tipo: 'esperar', motivo: '' }, { tipo: 'esperar', motivo: '' }]);
  const r2 = await runSteps({ job: loop.job, phase: 'preencher', maxSteps: 2, deadline: Date.now() + 60_000 }, loop.deps);
  assert.equal(r2.job.status, 'precisa_humano');

  const late = harness([{ tipo: 'esperar', motivo: '' }]);
  const r3 = await runSteps({ job: late.job, phase: 'preencher', maxSteps: 5, deadline: Date.now() - 1 }, late.deps);
  assert.equal(r3.job.status, 'precisa_humano');
  assert.equal(late.histories.length, 0);
});
