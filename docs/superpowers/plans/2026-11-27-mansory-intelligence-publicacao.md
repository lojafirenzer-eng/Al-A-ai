# Mansory Intelligence — publicar no Seller Center: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o admin leva uma campanha (colaboração direcionada + amostras) ou um cupom da Mansory para o Seller Center da loja: o Claude conduz a tela, a trava impede publicar antes da aprovação, o admin aprova, o robô publica e confirma na tela.

**Architecture:** o painel admin orquestra um laço print → `POST /api/intelligence/act` (Claude escolhe UMA ação) → agente executa. O agente mantém uma sessão (aba) por vez; a trava de rede fica em leitura até `POST /execucao/publicar`, que abre uma janela curta de alterações. Tarefas e passos ficam no Supabase (só admin); o consentimento do lojista fica na loja.

**Tech Stack:** Node + puppeteer-core (agente), Express/Vercel (`publicApi.ts`), Claude via `fetch` com ferramenta própria de ação, Supabase (RLS + guards + pgTAP), React 19.

**Spec:** `docs/superpowers/specs/2026-11-27-mansory-intelligence-publicacao-design.md`

## Global Constraints
- Fluxos só da lista fixa: `colaboracao_direcionada`, `cupom_vendedor`; ambos começam em `https://seller-br.tiktok.com/homepage` (o Claude navega pelo menu).
- Domínios permitidos na aba da tarefa: `seller-br.tiktok.com` e hosts que terminam em `.tiktok.com` com prefixo `affiliate` (ex.: `affiliate.tiktok.com`, `affiliate-br.tiktok.com`). Navegação principal para fora → tarefa encerrada (`precisa_humano`).
- Ações aceitas pelo agente: `clicar {x,y}` (0 ≤ x < 1440, 0 ≤ y < 900), `digitar {texto}` (≤ 500 caracteres), `tecla {nome}` ∈ {Enter, Tab, Escape, Backspace}, `rolar {direcao}` ∈ {cima, baixo}, `esperar`. Pausa de 1–3 s entre ações.
- Trava: modo **leitura** (`decidir`) desde o início; `POST /execucao/publicar` abre modo **publicação** por **90 s** com no máximo **5** requisições de alteração, só nos domínios permitidos; depois volta para leitura sozinha.
- Limites da tarefa: **40 passos** e **10 min** por fase de preenchimento; 15 passos na fase de publicar/confirmar.
- Respostas do Claude para o painel (`/api/intelligence/act`): uma de `clicar | digitar | tecla | rolar | esperar | formulario_pronto | publicado_confirmado | nao_confirmado | precisa_humano | falhou`, com `motivo` (≤ 300) e, em `formulario_pronto`, `resumo` (≤ 1500); em `publicado_confirmado`, `id_externo?` (≤ 128) e `link?` (https, ≤ 600).
- Modelo: `process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5'`; ferramenta própria `proxima_acao` com `tool_choice` forçado. Só admin, limite **120 por 10 min** (um laço gasta dezenas de chamadas).
- Sem consentimento do dono da loja (`stores.automation_consent_at`) a tarefa não começa. Só o dono registra/retira o consentimento.
- Status da tarefa: `na_fila | preenchendo | aguardando_aprovacao | publicando | concluida | recusada | precisa_humano | falhou`.

## Review Focus
1. **Claude clica em "Enviar" na fase de preenchimento** → a requisição de alteração é bloqueada pela trava; a tarefa segue e nada é criado. (Task 1)
2. **Admin aprova e o robô demora** → depois de 90 s ou 5 alterações a trava volta a bloquear; a tarefa vira `precisa_humano` se não confirmou. (Task 1, Task 4)
3. **CAPTCHA/login/2FA aparece no meio** → Claude responde `precisa_humano`; o painel para o laço e mostra o print. (Task 2, Task 4)
4. **Ação fora do formato** (coordenada fora da tela, tecla desconhecida, texto gigante) → backend descarta e o agente recusa (400). (Tasks 1–2)
5. **Duas tarefas ao mesmo tempo / aba fechada pelo operador** → segunda recebe 409; ação sem sessão → 409 "sem sessão" e a tarefa vira `falhou`. (Task 1, Task 4)

---

### Task 1: Executor no agente (sessão, ações e trava de publicação)
**Files:** Create `tools/leitor-seller/lib/execucao.js`; Modify `tools/leitor-seller/lib/agente.js`, `tools/leitor-seller/index.js`, `tools/leitor-seller/teste.js`, `tools/leitor-seller/LEIA-ME.md`.
**Interfaces — Produces:** `FLUXOS` (objeto congelado, 2 chaves → URL inicial); `dominioPermitido(url) -> boolean`; `validarAcao(a) -> { ok: true, acao } | { ok: false, erro }`; `criarTrava({ agora = Date.now }) -> { modo(): 'leitura'|'publicacao', abrirPublicacao(), permitir({ metodo, url }) -> { permitir, motivo } }` (em publicação: GET sempre; alteração só em domínio permitido, contador ≤ 5, até 90 s; fora disso usa `seller.decidir` modo leitura); `criarExecutor({ adspower, seller }) -> { iniciar({ perfil, fluxo }), print() -> { imagem, endereco, titulo }, agir(acao) -> { endereco }, publicar(), encerrar(), ativo(): boolean }`. Rotas: `POST /execucao/iniciar {perfil, fluxo}`, `POST /execucao/print`, `POST /execucao/acao {acao}`, `POST /execucao/publicar`, `POST /execucao/encerrar` → 400 entrada inválida, 409 já há sessão (iniciar) / sem sessão (demais).
- [ ] **Step 1 (RED):** testes em `teste.js`: `Object.keys(FLUXOS)` = `['colaboracao_direcionada','cupom_vendedor']`; `dominioPermitido('https://affiliate.tiktok.com/x')` true, `('https://evil.com')` false, `('https://affiliate.tiktok.com.evil.com')` false; `validarAcao({tipo:'clicar',x:10,y:10}).ok` true, `({tipo:'clicar',x:5000,y:1})` false, `({tipo:'tecla',nome:'F12'})` false, `({tipo:'digitar',texto:'a'.repeat(501)})` false; trava com relógio falso: leitura bloqueia `POST https://seller-br.tiktok.com/api/v1/affiliate/create` e permite GET; após `abrirPublicacao()` permite 5 POSTs de alteração e bloqueia o 6º; após 91 s bloqueia; POST de alteração para `https://evil.com` bloqueado mesmo aberto; rotas com executor falso: fluxo inválido 400, `acao` inválida 400, `iniciar` duas vezes → 409, `acao` sem sessão → 409.
- [ ] **Step 2:** `node tools/leitor-seller/teste.js` → falha (módulo ausente).
- [ ] **Step 3:** implementar `execucao.js` (sessão: `abrirPerfil` → `puppeteer.connect` → aba nova 1440×900 → interceptação com `trava.permitir` → `goto` FLUXOS[fluxo]; `framenavigated` do frame principal para domínio não permitido marca a sessão como encerrada; `agir`: `page.mouse.click`, `page.keyboard.type` (atraso 40–90 ms/tecla), `page.keyboard.press`, `page.mouse.wheel({deltaY: ±600})`, pausa 1–3 s; `encerrar` fecha a aba e `disconnect`), rotas no agente e cabeçalho/LEIA-ME.
- [ ] **Step 4:** `node tools/leitor-seller/teste.js` → todas as linhas `OK`.
- [ ] **Step 5:** commit `feat(agente): executor de publicação com trava até a aprovação`.

### Task 2: `POST /api/intelligence/act`
**Files:** Create `src/server/publication.ts`, `tests/publication.test.ts`; Modify `src/server/publicApi.ts`.
**Interfaces — Produces:** `type AgentAction` (união das 10 respostas do Global Constraints); `ACTION_TOOL` (nome `proxima_acao`); `validateActInput(body) -> {ok,value:{imagem,fluxo,fase:'preencher'|'publicar',campanha:Record<string,string|number|string[]>,historico:string[]}}|{ok:false,error}` (imagem ≤ 4 000 000 chars base64, histórico ≤ 40 itens × 200 chars, campanha ≤ 40 campos, valores ≤ 300 chars); `normalizeAction(raw) -> AgentAction | null`; `buildActRequest(input, model)` (imagem + regras + dados da campanha como DADOS + histórico; regras incluem "não aceite termos", "não altere nada fora do formulário", "pare em login, CAPTCHA ou verificação → precisa_humano", "na fase preencher NUNCA clique no botão final de enviar/publicar: responda formulario_pronto"); `decideNextAction(input, {apiKey, model, fetchImpl}) -> Promise<{ action, usage, model }>`.
- [ ] **Step 1 (RED):** testes: `validateActInput({})` falha; `fase:'x'` falha; `normalizeAction({tipo:'clicar',x:10,y:20,motivo:'ok'})` mantém; `({tipo:'clicar',x:-1,y:2})` → null; `({tipo:'tecla',nome:'F5'})` → null; `({tipo:'publicado_confirmado',link:'javascript:x'})` → `link` vazio; prompt da fase preencher contém "NUNCA clique no botão final"; `decideNextAction` com fetch falso `tool_use proxima_acao` → ação + `usage`; sem `tool_use` → rejeita `'ação inválida'`.
- [ ] **Step 2:** rodar `tests/publication.test.ts` → falha.
- [ ] **Step 3:** implementar + rota (`requireUser`, `requireAdmin`, limite 120/10 min; 400/503/502 como `/extract`).
- [ ] **Step 4:** `tests/*.test.ts` → tudo PASS.
- [ ] **Step 5:** commit `feat(api): próxima ação do executor com Claude (só admin)`.

### Task 3: Banco — tarefas, passos e consentimento
**Files:** Create `supabase/migrations/20261127060000_publication.sql`, `supabase/tests/database/publication.test.sql`; Modify `supabase/schema.sql`.
**Interfaces — Produces:** `stores.automation_consent_at timestamptz`, `stores.automation_consent_by uuid` (guard `private.guard_store_automation_consent`: só o dono altera; admin não); `public.tiktok_publication_jobs (id, store_id, flow check in fluxos, reference_type check in ('commission_campaign','official_coupon'), reference_id uuid, sample_campaign_id uuid null, status check (8 estados), requested_by default auth.uid(), approved_by, approved_at, rejection_reason ≤ 300, result_external_id ≤ 128, result_link ≤ 600, error ≤ 500, steps_count int, input_tokens, output_tokens, created_at, updated_at)`; guard `private.guard_publication_jobs`: insert exige loja com consentimento e perfil ligado; transições permitidas: na_fila→preenchendo; preenchendo→aguardando_aprovacao|precisa_humano|falhou; aguardando_aprovacao→publicando (exige `approved_by = auth.uid()`)|recusada; publicando→concluida|precisa_humano|falhou; precisa_humano→preenchendo|falhou; estados finais imutáveis. `public.tiktok_publication_steps (id, job_id, n, phase, action jsonb, evidence_path, created_at)` só insert. RLS só admin (consentimento: dono via política de update já existente da loja + guard).
- [ ] **Step 1 (RED, pgTAP `plan(9)`):** admin não registra consentimento por ninguém (42501); dono registra (`lives_ok`); job em loja sem consentimento → 42501; job válido (`lives_ok`); `na_fila → concluida` → 42501; `aguardando_aprovacao → publicando` sem `approved_by` → 42501; com `approved_by` → ok; job `concluida` não muda → 42501; não admin não vê jobs (count 0).
- [ ] **Step 2:** push → CI `supabase-db` falha.
- [ ] **Step 3:** migração + `node scripts/build-schema.mjs`.
- [ ] **Step 4:** CI `supabase-db` verde.
- [ ] **Step 5:** commit `feat(db): tarefas de publicação, passos e consentimento do lojista`.

### Task 4: Painel — fila, execução, aprovação e consentimento
**Files:** Create `src/lib/publicationFlow.ts` (puro), `src/lib/publicationService.ts`, `src/components/admin/AdminPublishSection.tsx`, `tests/publicationFlow.test.ts`; Modify `src/lib/sellerAgent.ts`, `src/components/admin/AdminBrainTab.tsx`, componente de configurações da loja do lojista (consentimento), `src/lib/platformService.ts` (`setStoreAutomationConsent(storeId, accept)`).
**Interfaces — Produces:** `publicationFlow.ts`: `campaignBrief(c: CommissionCampaign, s?: SampleTikTokCampaign) -> Record<string,string|number|string[]>` (produto, comissão %, creators alvo, início, fim, regras, quantidade de amostras); `couponBrief(c: OfficialTikTokCoupon)`; `nextStatus(current, action: AgentAction['tipo'], fase) -> JobStatus | null` (null = continua no laço). `sellerAgent.ts`: `agent.execStart/execShot/execAct/execPublish/execEnd`. `publicationService.ts`: `listQueue()`, `createJob(...)`, `runFill(job, token, onStep)`, `approveAndPublish(job, token, onStep)`, `rejectJob(job, reason)`; ao concluir chama `updateCommissionCampaign`/`updateOfficialCoupon` com `officialLink`, `externalId`, status "configurado/confirmado" e `confirmationSource: 'mansory_agent'`; cada passo grava `tiktok_publication_steps` + print no bucket.
- [ ] **Step 1 (RED):** testes de `publicationFlow`: `campaignBrief` traz `comissao_pct` e `amostras` da campanha de amostras; sem amostras não traz o campo; `nextStatus('preenchendo','formulario_pronto','preencher')` = `aguardando_aprovacao`; `('preenchendo','precisa_humano','preencher')` = `precisa_humano`; `('publicando','publicado_confirmado','publicar')` = `concluida`; `('publicando','nao_confirmado','publicar')` = `precisa_humano`; `('preenchendo','clicar','preencher')` = null; `('preenchendo','publicado_confirmado','preencher')` = `falhou` (resposta fora de fase).
- [ ] **Step 2:** rodar → falha.
- [ ] **Step 3:** implementar serviço, cliente do agente, seção admin (fila, botão Preparar, passos com prints, painel de aprovação com dados × print × resumo, Aprovar/Recusar, histórico) e o aceite do lojista (texto de risco, checkbox, salvar).
- [ ] **Step 4:** testes PASS; CI `checks` verde; preview da Vercel abre sem erro.
- [ ] **Step 5:** commit `feat(admin): publicar campanhas e cupons no Seller Center com aprovação`.

### Task 5: Regras e documentação
**Files:** `CLAUDE.md` (regra do Leitor: clique automático **só** no executor de publicação, com lista fixa de fluxos, trava até aprovação do admin, janela curta, verificação na tela), `docs/SUPABASE.md`, `CHANGELOG.md`, `EXECUTION_PLAN.md`, `tools/leitor-seller/LEIA-ME.md`.
- [ ] **Step 1:** atualizar; **Step 2:** CI verde e PR aberto; **Step 3:** commit `docs: publicação no Seller Center`.
