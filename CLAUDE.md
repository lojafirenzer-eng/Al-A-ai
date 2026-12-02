# CLAUDE.md — contexto permanente do projeto Mansory

## O que é
Plataforma brasileira que conecta sellers (marcas) e creators/afiliados do TikTok Shop: vídeos, campanhas de comissão, amostras, pontuação e recompensas. App gerado no Google AI Studio e evoluído manualmente.

## Stack (fonte de verdade = o código)
- Frontend: React 19 + Vite 8 + Tailwind 4 + PWA. Entrada em `src/main.tsx` → `src/App.tsx`.
- **Dados reais: Supabase (Auth + Postgres)** — e só ele (o Firebase foi removido). Cliente único em `src/lib/supabase.ts`; login e leitura em `src/state/AuthContext.tsx`; gravações em `src/lib/platformService.ts`. Segurança no banco: RLS + triggers `private.guard_*` em `supabase/migrations/` (ver `docs/SUPABASE.md`).
- `src/state/useCreatorRewardsStore.tsx` + `seedState.ts`: **estado simulado em localStorage**. Não trate os números dali como reais.
- Servidor: `src/server/publicApi.ts` = endpoints **sem banco** (health, IA, inspeção de links TikTok). Rodam em dois lugares: `server.ts` (Express local, via `routes.ts`) e `api/index.ts` (Vercel Function, ver `vercel.json`). Em `publicApi.ts`, `api/index.ts` e seus imports, use extensão `.js` nos imports relativos e nunca importe `db.ts`.
- `routes.ts` + SQLite (`data/`): catálogo do **modo demonstração** e API legada (auth/admin/payouts) que o frontend não usa. Não existe na Vercel.

## Regras que não podem ser quebradas
1. Identidade no servidor vem **só** do token do Supabase verificado (`src/server/supabaseAuth.ts`). Nunca leia `uid`, `role` ou `email` do corpo da requisição.
2. No frontend, chamadas a `/api/*` usam `authedFetch` (`src/lib/api.ts`), nunca `fetch` puro.
3. Admin = linha em `admin_users` + e-mail confirmado (`private.is_admin()`). O admin inicial vem de `private.bootstrap_admin_emails()`; mude por migração nova. Nunca há e-mail de admin fixo no frontend.
4. PII (CPF, CNPJ, WhatsApp, Pix, e-mail de contato) só aparece para o dono e para o admin.
5. Nunca apresente dados de `seedState` como métricas reais no admin.
6. Migrações de banco: só aditivas e idempotentes. Nada destrutivo em produção sem autorização.
7. Nunca commite `.env*` (exceto `.env.example`) nem `data/`.
8. Trabalhe em branch e abra PR; não faça push direto na `main`.

## Comandos
```bash
npm install
npm run dev        # Express + Vite em http://localhost:3000
npm run typecheck  # tsc --noEmit
npm test           # node:test via tsx (tests/*.test.ts)
npm run build      # build de produção do frontend (dist/)
```

## Retomar o trabalho
Leia `EXECUTION_PLAN.md` (status) e `docs/AUDIT.md` (diagnóstico P0–P3).

## Decisões de negócio
- Banco/autenticação: **só Supabase** (decisão de 2026-11-27; Firebase removido). Login Google + e-mail/senha com confirmação. Cadastro de creator exige conta criada no passo 1 (insert autenticado; nunca anônimo).
- **Taxa da Mansory (`agencyFeePct`) e plano (`planId`) da loja são definidos só pelo admin.** Seller começa com 3% e `starter` (`DEFAULT_AGENCY_FEE_PCT`/`DEFAULT_SELLER_PLAN_ID` em `platformService.ts` + `private.default_agency_fee_pct()` e `private.guard_stores` no banco — mudar juntos). A parte do creator nunca passa de (comissão total − taxa Mansory).
- Mudança de plano não gera receita no ledger: plano alterado ≠ pagamento confirmado.
- **Premiação da Mansory é por GMV** (decisão de 2026-12-02): ranking e prêmios pelo total vendido com os vídeos aprovados do criador (`public.creator_gmv_ranking`; vídeo ↔ criador pelo ID do TikTok no link enviado, cruzado com `video_metrics`). A vitrine "Vídeos que mais vendem" (`public.top_selling_videos`) tem "Remodelar" (`POST /api/creator/remix-script`, Claude no servidor). Sem leitura do período = ranking vazio, nunca número inventado.
- **Moedas CC e amostras são benefício do lojista**, resgatáveis em cupom só na loja que as deu. A Mansory não dá CC próprio; não existe mais leilão de amostras (só resgate integral).
- **Transmissões ao Vivo bloqueadas por padrão**: `creators.live_access` (só admin muda, `private.guard_creators`); sem liberação o criador não vê a aba. O admin libera na ficha do criador (Triagem).
- **Enviar vídeo = só o link** para revisão do admin (sem arquivo nem observações).
- **Sem API oficial do TikTok Shop** (decisão de 2026-11-27): dados de vídeos vêm do Leitor do Seller, comandado pelo admin na aba **Cérebro** (agente local).

## Analytics
`src/lib/analytics.ts` + `docs/ANALYTICS.md`. Evento novo = mudar `ANALYTICS_EVENTS`, o `check` de `analytics_events.name` (migração nova) e a tabela do doc, juntos. Nunca grave PII nem texto livre em eventos.

## Bloqueio de conta
`account_status` com `status = 'blocked'` derruba tudo que depende de `private.is_active()` nas políticas. Admins nunca são trancados. A API Express ainda não consulta o bloqueio (só tem endpoints de baixo risco e com limite).

## Deploy
Automático a partir da `main` (`docs/DEPLOYMENT.md`): Vercel publica site+API; o workflow `Deploy` aplica as migrações do Supabase (`supabase db push`) só se os testes pgTAP passarem; `Smoke test` valida produção. Nunca rode SQL destrutivo em produção à mão.

## Supabase
- Schema: `supabase/migrations/` (só migrações novas; nunca editar uma já aplicada). Depois de criar uma, rode `node scripts/build-schema.mjs` para atualizar `supabase/schema.sql` (a CI confere). Testes: `supabase/tests/database/*.test.sql` (pgTAP), rodados na CI (`supabase-db`).
- Papéis são dados: `admin_users` (admin), `creators` (creator), dono de `stores` (seller). Nunca crie coluna de papel editável pelo usuário.
- Regras de negócio críticas ficam em triggers `private.guard_*` e constraints, não só em RLS. Helpers em schema `private`.
- Nunca use a `service_role` key no frontend nem a commite.

## Dados de vídeos (Leitor do Seller)
`tools/leitor-seller/` é um programa **local** (Node + puppeteer-core, Chrome do seller). Só lê o Seller Center; a trava de rede (`decidir`) bloqueia qualquer alteração e precisa continuar testada (`node tools/leitor-seller/teste.js`). Nunca adicione: clique automático (única exceção: o executor de publicação, abaixo), resolução de captcha, envio de login/cookies ou leitura de dados de cliente. A pasta `dados/` (contém o login do TikTok) nunca vai para o Git. A ponte com a plataforma é o arquivo `mansory-videos.json` importado em `/?importar-seller=1` → `video_metrics` (Supabase), sempre com `source`. Métricas externas (vendas/GMV) ≠ analytics interno (`analytics_events`).
Agente local (`tools/leitor-seller/lib/agente.js`): só `127.0.0.1`, código de pareamento obrigatório, lista fixa de origens e de comandos. Nunca adicione comando que receba URL, caminho de arquivo ou código para executar. Cliente no painel: `src/lib/sellerAgent.ts`; aba `AdminBrainTab`. Ao ligar, o agente abre `https://al-a-ai.vercel.app/admin#parear=<código>` (`lib/pareamento.js`, endereço fixo); o painel guarda o código e apaga o fragmento (`consumePairingFromUrl`).

## Mansory Intelligence (captura por tela)
Spec: `docs/superpowers/specs/2026-11-27-mansory-intelligence-captura-design.md`. O agente abre perfis do **AdsPower** (`lib/adspower.js`: só endereço local; chave opcional no `.env` do agente) e tira print de páginas da **lista fixa** `PAGINAS` (`lib/captura.js`), sempre com a trava `decidir` em modo leitura, em aba nova, sem fechar o perfil. O painel (aba Cérebro → `AdminCaptureSection`) guarda o print no bucket privado `intelligence-evidence`, chama `POST /api/intelligence/extract` (só admin; `src/server/intelligence.ts` → Claude com `ANTHROPIC_API_KEY`, nunca no navegador) e grava em `intelligence_captures` (imutável, só admin). Respostas estruturadas do Claude usam `output_config.format` (JSON Schema, `src/server/claudeJson.ts`): os modelos 5.5 recusam `tool_choice` forçado (`tool`/`any`) com HTTP 400. Página nova = mudar `PAGINAS`, `INTELLIGENCE_PAGES` e o `check` de `intelligence_captures.page` juntos. 

### Publicação no Seller Center (entrega 2)
Spec: `docs/superpowers/specs/2026-11-27-mansory-intelligence-publicacao-design.md`. Clique e digitação automáticos existem **só** em `tools/leitor-seller/lib/execucao.js`: lista fixa de fluxos (`FLUXOS`: colaboração direcionada e cupom do vendedor), só domínios do Seller/Affiliate Center, ações validadas (clicar/digitar/tecla/rolar/esperar). A trava (que na aba de publicação vale para todo host do TikTok, inclusive o Affiliate Center) fica em modo leitura enquanto o Claude preenche; só `POST /execucao/publicar` (depois da aprovação do admin) abre uma janela de 90 s e no máximo 5 alterações. O Claude decide uma ação por vez em `POST /api/intelligence/act` (só admin, `src/server/publication.ts`); o resultado só vale se confirmado na tela. Banco (`20261127060000_publication.sql`): aceite do dono da loja (`stores.automation_consent_*`, só o dono muda), `tiktok_publication_jobs` com transições fixas e aprovação obrigatória, `tiktok_publication_steps` imutável, e o trigger `private.apply_publication_result` grava link/ID e origem `mansory_agent` na campanha/cupom do lojista ao concluir — o admin nunca edita esses registros à mão. A aba e o print têm 1344×840 (`TELA`/`SCREEN_W`×`SCREEN_H`, mudar juntos): acima do limite de tokens visuais a API reduz a imagem e os cliques desalinham. Cada passo exige print salvo (`publicationLoop.ts`); a tarefa guarda o conteúdo preenchido e a impressão digital da campanha — publicar é recusado se o cadastro mudou; uma tarefa viva por campanha/cupom. Prova com Chrome real: `node tools/leitor-seller/teste-e2e.js`. Fluxo novo = mudar `FLUXOS`, `PUBLICATION_FLOWS` e o `check` de `tiktok_publication_jobs.flow` juntos. Nunca: publicar sem aprovação registrada, resolver login/captcha/2FA, aceitar URL ou código vindos do Claude.
