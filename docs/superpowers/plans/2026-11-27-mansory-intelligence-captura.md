# Mansory Intelligence — captura por tela: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o admin escolhe uma loja, o agente local abre o perfil AdsPower dela, tira o print da lista de produtos do Seller Center, o Claude extrai os dados e a captura aparece no painel e fica gravada no Supabase com evidência.

**Architecture:** o painel admin (navegador) orquestra: chama o agente local (`127.0.0.1:47321`) para abrir o perfil e capturar; guarda o print no Storage privado; chama `POST /api/intelligence/extract` (Vercel, só admin) que fala com a API do Claude via `fetch`; grava a captura em `intelligence_captures`. Agente e backend não têm segredos de banco.

**Tech Stack:** Node + puppeteer-core (agente), Express/Vercel Function (`publicApi.ts`), Anthropic Messages API via `fetch` (sem SDK), Supabase (Postgres + Storage + RLS, pgTAP), React 19.

**Spec:** `docs/superpowers/specs/2026-11-27-mansory-intelligence-captura-design.md`

## Global Constraints
- Agente: só `127.0.0.1`, código de pareamento, origens fixas; comandos com **lista fixa de páginas** (nunca URL/caminho/código vindo do painel).
- Endereço do AdsPower só local: host `local.adspower.net`, `localhost` ou `127.0.0.1`; porta padrão `50325`; chave opcional `ADSPOWER_API_KEY` enviada como `Authorization: Bearer <chave>`, lida do ambiente do agente, nunca enviada ao painel.
- Toda página aberta pelo agente passa pela trava `decidir` em modo leitura (`protegerPagina(page, { modo: 'leitura', ... })`). Nenhum clique, nenhum formulário.
- Agente não fecha perfil que não abriu.
- `ANTHROPIC_API_KEY` só no servidor; modelo `process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5'`; cabeçalhos `x-api-key`, `anthropic-version: 2023-06-01`.
- `/api/intelligence/extract`: `requireUser` + `requireAdmin` + limite `20 por 10 min`; imagem JPEG/PNG em base64 ≤ 3 MB; texto ≤ 20 000 caracteres. `api/index.ts` passa a aceitar corpo de até `4mb`.
- Instrução ao Claude: não inventar; marcar dúvidas em `campos_duvidosos`; **omitir dados pessoais de compradores**.
- Migrações só aditivas; regenerar `supabase/schema.sql` (`node scripts/build-schema.mjs`); RLS só admin nas tabelas e no bucket.
- Imports relativos com `.js` em `publicApi.ts` e no que ele importa.

## Review Focus
1. **Perfil cai na tela de login/verificação** → agente devolve `sessao: 'precisa_login'` sem print enviado ao Claude; painel mostra "Entre na loja pelo AdsPower e tente de novo". (Task 2)
2. **AdsPower fechado ou API local desligada** → `/adspower/perfis` e `/captura` devolvem erro claro "AdsPower não respondeu em <endereço>" em vez de travar. (Task 1)
3. **Resposta do Claude fora do esquema** (sem `tool_use`, número como texto, confiança > 1) → backend normaliza ou devolve 502 "leitura inválida"; nunca grava lixo. (Task 3)
4. **Loja na tela diferente da escolhida** → captura gravada com `status: 'loja_divergente'` e alerta vermelho no painel. (Task 5)
5. **Print idêntico ao anterior** (mesmo `image_sha256`, mesma loja/página, < 10 min) → não chama o Claude; reaproveita a extração anterior. (Task 5)

---

### Task 1: Cliente AdsPower no agente

**Files:**
- Create: `tools/leitor-seller/lib/adspower.js`
- Modify: `tools/leitor-seller/teste.js` (novos asserts no fim)

**Interfaces:**
- Produces: `adsBase(env) -> string` (lança `Error` se host não for local); `perfilValido(id) -> boolean` (`/^[a-z0-9]{4,32}$/i`); `parseInicio(json) -> { ws: string }` (lança se `code !== 0` ou sem `data.ws.puppeteer`); `listarPerfis({ base, chave, fetchImpl }) -> Promise<Array<{ id, nome, grupo }>>` (`GET /api/v1/user/list?page=1&page_size=100`); `abrirPerfil({ base, chave, id, fetchImpl }) -> Promise<{ ws, jaAberto: boolean }>` (`GET /api/v1/browser/active?user_id=` → se ativo usa `data.ws.puppeteer`, senão `GET /api/v1/browser/start?user_id=&open_tabs=1`). Timeout 15 s; erro de rede → `Error('AdsPower não respondeu em <base>')`.

- [ ] **Step 1: testes que falham** — em `teste.js`: `adsBase({})` = `'http://local.adspower.net:50325'`; `adsBase({ ADSPOWER_URL: 'http://127.0.0.1:50999' })` = esse valor; `assert.throws(() => adsBase({ ADSPOWER_URL: 'http://evil.com:50325' }))`; `perfilValido('k1abc23')` true, `perfilValido('../x')` false; `parseInicio({ code: 0, data: { ws: { puppeteer: 'ws://127.0.0.1:1/devtools/browser/x' } } }).ws` igual ao ws; `assert.throws(() => parseInicio({ code: -1, msg: 'x' }))`; `listarPerfis` com `fetchImpl` falso que devolve `{ code: 0, data: { list: [{ user_id: 'k1', name: 'Lemon', group_name: 'G' }] } }` → `[{ id: 'k1', nome: 'Lemon', grupo: 'G' }]` e confere que o cabeçalho `Authorization` só vai quando há chave.
- [ ] **Step 2:** `node tools/leitor-seller/teste.js` → falha (módulo não existe).
- [ ] **Step 3:** implementar `adspower.js` com as assinaturas acima (`fetchImpl` padrão = `globalThis.fetch`).
- [ ] **Step 4:** `node tools/leitor-seller/teste.js` → todas as linhas `OK`.
- [ ] **Step 5:** commit `feat(agente): cliente da API local do AdsPower`.

### Task 2: Captura de página e comandos novos do agente

**Files:**
- Create: `tools/leitor-seller/lib/captura.js`
- Modify: `tools/leitor-seller/lib/seller.js` (exportar `protegerPagina`, `DOMINIO`), `tools/leitor-seller/lib/agente.js`, `tools/leitor-seller/index.js` (passar `captura` ao agente), `tools/leitor-seller/teste.js`, `tools/leitor-seller/LEIA-ME.md`

**Interfaces:**
- Consumes: Task 1 (`adsBase`, `perfilValido`, `abrirPerfil`, `listarPerfis`).
- Produces: `PAGINAS = { produtos: 'https://seller-br.tiktok.com/product/manage' }` (caminho conferido no primeiro teste real; só esta chave nesta entrega); `ehTelaDeLogin(pathname) -> boolean` (`/login|register|signup|passport|verify|security/i`); `capturar({ perfil, pagina }) -> Promise<{ sessao: 'ok'|'precisa_login', imagem?: string (base64 JPEG), texto?: string, endereco: string, titulo: string, capturadoEm: string }>`. Agente: `GET /adspower/perfis` → `{ perfis }`; `POST /captura { perfil, pagina }` → 200 com o resultado acima (síncrono, uma tarefa por vez via o mesmo lock `tarefa.rodando`; ocupado → 409). Corpo inválido/página fora da lista/perfil inválido → 400.
- Captura: `puppeteer.connect({ browserWSEndpoint: ws, defaultViewport: null })`; abre **aba nova**; `protegerPagina` modo leitura; `goto` com `waitUntil: 'networkidle2'`, timeout 45 s; espera 2 s; se `ehTelaDeLogin` → `precisa_login`; viewport 1440×900; `page.screenshot({ type: 'jpeg', quality: 75 })` (área visível); `texto = innerText` do `body` cortado em 20 000; fecha a aba criada; `browser.disconnect()` (nunca `close()`).

- [ ] **Step 1: testes que falham** — `ehTelaDeLogin('/account/login')` true, `ehTelaDeLogin('/product/manage')` false; `Object.keys(PAGINAS)` = `['produtos']`; com o agente iniciado numa porta livre e `captura` falsa: `POST /captura { perfil: 'k1abc', pagina: 'https://x.com' }` → 400; `{ perfil: '../x', pagina: 'produtos' }` → 400; válido → 200 e a função falsa recebeu `{ perfil: 'k1abc', pagina: 'produtos' }`; duas chamadas simultâneas → uma 409.
- [ ] **Step 2:** `node tools/leitor-seller/teste.js` → falha.
- [ ] **Step 3:** implementar `captura.js`, exportações em `seller.js`, rotas no `agente.js` (`criarAgente({ seller, montarExportacao, captura, adspower })`), atualizar o comentário de cabeçalho do agente e o LEIA-ME (como ligar a API local do AdsPower, `ADSPOWER_URL`/`ADSPOWER_API_KEY`).
- [ ] **Step 4:** `node tools/leitor-seller/teste.js` → todos `OK` (inclusive os testes antigos da trava).
- [ ] **Step 5:** commit `feat(agente): captura de tela por perfil AdsPower (só leitura)`.

### Task 3: Extração com Claude no backend

**Files:**
- Create: `src/server/intelligence.ts`
- Modify: `src/server/publicApi.ts`, `api/index.ts` (limite `4mb`), `.env.example` (`ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`)
- Test: `tests/intelligence.test.ts`

**Interfaces:**
- Produces:
  - `type Extraction = { loja_visivel: string; pagina_detectada: string; periodo_visivel: string; tabelas: { titulo: string; colunas: string[]; linhas: string[][] }[]; indicadores: { nome: string; valor: string; unidade: string }[]; paginacao: { atual: number | null; total: number | null; ha_mais: boolean }; campos_duvidosos: string[]; confianca: number; observacoes: string }`
  - `EXTRACTION_TOOL` (nome `registrar_extracao`, `input_schema` com os campos acima, todos obrigatórios).
  - `validateExtractInput(body) -> { ok: true, value: { imagem: string; mediaType: 'image/jpeg'|'image/png'; texto: string; pagina: 'produtos'; lojaEsperada: string } } | { ok: false, error: string }`
  - `normalizeExtraction(raw: unknown) -> Extraction | null` (corta strings em 500, linhas em 500×30, confiança limitada a 0–1, `null` se faltar `tabelas`/`indicadores`).
  - `buildClaudeRequest(input, model) -> object` (mensagem com bloco `image` base64 + bloco `text` com o texto da página e as regras: não inventar, marcar dúvidas, omitir dados de compradores; `tools: [EXTRACTION_TOOL]`, `tool_choice: { type: 'tool', name: 'registrar_extracao' }`, `max_tokens: 4096`).
  - `extractWithClaude(input, { apiKey, model, fetchImpl }) -> Promise<{ extraction: Extraction; usage: { input_tokens: number; output_tokens: number }; model: string }>`; sem chave → `Error('ANTHROPIC_API_KEY não configurada')`; resposta sem `tool_use` válido → `Error('leitura inválida')`.
  - Rota `POST /intelligence/extract` em `publicApi.ts`: `requireUser`, `requireAdmin`, `limitIntelligence` (20/10 min); 400 entrada inválida, 503 sem chave, 502 leitura inválida, 200 `{ extraction, usage, model }`.

- [ ] **Step 1: testes que falham** — `validateExtractInput({})` → `ok: false`; imagem > 3 MB → `ok: false`; `pagina: 'pedidos'` → `ok: false`; `normalizeExtraction({ ...valido, confianca: 7 }).confianca === 1`; `normalizeExtraction({ loja_visivel: 'x' }) === null`; `buildClaudeRequest(...).tool_choice.name === 'registrar_extracao'` e o texto contém `"dados pessoais"`; `extractWithClaude` com `fetchImpl` falso devolvendo `{ content: [{ type: 'tool_use', name: 'registrar_extracao', input: valido }], usage: { input_tokens: 1200, output_tokens: 300 } }` → `usage.input_tokens === 1200`; com `content: [{ type: 'text', text: 'oi' }]` → rejeita `'leitura inválida'`; sem `apiKey` → rejeita.
- [ ] **Step 2:** `NODE_PATH=/home/claude/.npm-global/lib/node_modules node --import /home/claude/.npm-global/lib/node_modules/tsx/dist/esm/index.mjs --test tests/intelligence.test.ts` → falha.
- [ ] **Step 3:** implementar `intelligence.ts` e a rota.
- [ ] **Step 4:** mesmo comando → PASS; rodar também `tests/*.test.ts` → todos PASS.
- [ ] **Step 5:** commit `feat(api): extração de prints com Claude (só admin)`.

### Task 4: Banco — perfis, capturas e evidências

**Files:**
- Create: `supabase/migrations/20261127050000_intelligence.sql`, `supabase/tests/database/intelligence.test.sql`
- Modify: `supabase/schema.sql` (regenerado)

**Interfaces:**
- Produces: tabela `public.store_browser_profiles (store_id uuid pk references stores on delete cascade, adspower_profile_id text not null check (adspower_profile_id ~ '^[A-Za-z0-9]{4,32}$'), profile_label text not null default '' check (length <= 120), linked_by uuid references auth.users, linked_at timestamptz not null default now())`; tabela `public.intelligence_captures (id uuid pk default gen_random_uuid(), store_id uuid not null references stores on delete cascade, adspower_profile_id text not null, page text not null check (page in ('produtos')), status text not null check (status in ('ok','precisa_login','erro','loja_divergente')), captured_at timestamptz not null default now(), operator_id uuid not null default auth.uid() references auth.users, evidence_path text not null default '', image_sha256 text not null default '' check (image_sha256 ~ '^([0-9a-f]{64})?$'), visible_store_name text not null default '', store_matches boolean, confidence numeric(4,3) check (confidence between 0 and 1), extracted jsonb not null default '{}', doubtful_fields text[] not null default '{}', model text not null default '', input_tokens int not null default 0, output_tokens int not null default 0, error text not null default '' check (length(error) <= 500))`, índice `(store_id, captured_at desc)`; trigger `private.guard_intelligence_captures` (BEFORE UPDATE → 42501); RLS em ambas: `select/insert/update/delete` só `private.is_admin()` (captura: sem update/delete); bucket `intelligence-evidence` (`public = false`, limite 3 MB, `image/jpeg`, `image/png`) com políticas em `storage.objects` só admin (`bucket_id = 'intelligence-evidence' and private.is_admin()`); `grant select, insert, update, delete` para `authenticated` nas duas tabelas.

- [ ] **Step 1: testes pgTAP que falham** (`plan(7)`): creator autenticado não vê linhas de `store_browser_profiles` (`is(count, 0)`); creator não insere captura (`throws_ok ... '42501'`); admin insere perfil e captura (`lives_ok`); admin não altera captura (`throws_ok update ... '42501'`); `page = 'pedidos'` → `throws_ok '23514'`; perfil `'../x'` → `throws_ok '23514'`; bucket existe e não é público (`is((select public from storage.buckets where id = 'intelligence-evidence'), false)`).
- [ ] **Step 2:** sem Postgres local — validar na CI (job `supabase-db`): esperado falhar antes da migração.
- [ ] **Step 3:** escrever a migração; `node scripts/build-schema.mjs`.
- [ ] **Step 4:** push → CI `supabase-db` verde (`supabase db lint` + `supabase test db`).
- [ ] **Step 5:** commit `feat(db): perfis AdsPower, capturas e evidências (só admin)`.

### Task 5: Painel — lojas, perfis e captura

**Files:**
- Modify: `src/lib/sellerAgent.ts`
- Create: `src/lib/intelligenceService.ts`, `src/components/admin/AdminCaptureSection.tsx`
- Modify: `src/components/admin/AdminBrainTab.tsx` (renderiza a seção nova abaixo do pareamento)
- Test: `tests/intelligenceService.test.ts`

**Interfaces:**
- Consumes: agente (Task 2), rota (Task 3), tabelas/bucket (Task 4).
- Produces: em `sellerAgent.ts`: `agent.listProfiles(token) -> Promise<Array<{ id; nome; grupo }>>`, `agent.capture(token, { perfil, pagina: 'produtos' }) -> Promise<CaptureResult>` (tipo espelha `capturar`). Em `intelligenceService.ts`: `storeMatches(esperada: string, visivel: string) -> boolean | null` (normaliza acentos/caixa/espaços; `null` se `visivel` vazio; true se uma contém a outra); `sha256Hex(base64: string) -> Promise<string>` (`crypto.subtle`); `linkProfile(storeId, profileId, label)` (upsert em `store_browser_profiles`); `listLinkedProfiles() -> Promise<Record<string, { profileId; label }>>`; `runCapture({ storeId, storeName, profileId }) -> Promise<CaptureRecord>` que: chama o agente → se `precisa_login` grava captura `status 'precisa_login'` sem Claude → senão calcula hash → se igual à última captura da mesma loja/página com < 10 min reaproveita `extracted` → senão sobe o JPEG em `intelligence-evidence/<storeId>/<uuid>.jpg` → `authedFetch('/api/intelligence/extract')` → grava captura (`status` = `'loja_divergente'` quando `storeMatches === false`); erro em qualquer passo grava captura `status 'erro'` com mensagem curta; `listCaptures(storeId, limit = 20)`; `evidenceUrl(path) -> Promise<string>` (URL assinada de 10 min).
- UI (`AdminCaptureSection`): select de loja (de `production.stores`); select de perfil AdsPower (de `agent.listProfiles`) + botão "Ligar perfil"; botão "Capturar página de produtos" (desabilitado sem agente pareado, sem perfil ou durante captura; mostra "Abrindo perfil e capturando…"); resultado: imagem (URL assinada), selo de status (verde ok / âmbar precisa_login / vermelho loja_divergente/erro), "Loja na tela: X", confiança em %, tabelas renderizadas, `campos_duvidosos` em destaque, tokens usados; histórico das últimas 20 capturas com tokens somados.

- [ ] **Step 1: testes que falham** — `storeMatches('Lemon Caps', 'LEMON CAPS Oficial') === true`; `storeMatches('Lemon Caps', 'Magike') === false`; `storeMatches('Loja Ação', 'loja acao') === true`; `storeMatches('x', '') === null`; `sha256Hex(btoa('abc'))` = `'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'`.
- [ ] **Step 2:** rodar `tests/intelligenceService.test.ts` → falha.
- [ ] **Step 3:** implementar serviço, cliente do agente e componente; ligar na `AdminBrainTab`.
- [ ] **Step 4:** testes PASS; push → CI `checks` (build + typecheck) verde; preview da Vercel abre a aba Cérebro sem erro.
- [ ] **Step 5:** commit `feat(admin): captura de lojas pelo AdsPower na aba Cérebro`.

### Task 6: Documentação e regras do projeto

**Files:**
- Modify: `CLAUDE.md` (seção "Dados de vídeos (Leitor do Seller)": agente agora também abre perfis AdsPower e captura páginas da lista fixa; extração só no backend com `ANTHROPIC_API_KEY`; evidências só admin), `docs/DEPLOYMENT.md` (variáveis `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL`), `docs/SUPABASE.md` (tabelas e bucket novos), `CHANGELOG.md`, `EXECUTION_PLAN.md`.

- [ ] **Step 1:** atualizar os documentos.
- [ ] **Step 2:** CI verde em todos os jobs; abrir PR com resumo e checklist do teste manual (uma loja real, uma captura conferida a olho).
- [ ] **Step 3:** commit `docs: Mansory Intelligence — captura por tela`.
