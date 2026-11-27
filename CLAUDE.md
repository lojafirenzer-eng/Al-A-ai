# CLAUDE.md — contexto permanente do projeto Mansory

## O que é
Plataforma brasileira que conecta sellers (marcas) e creators/afiliados do TikTok Shop: vídeos, campanhas de comissão, amostras, pontuação e recompensas. App gerado no Google AI Studio e evoluído manualmente.

## Stack (fonte de verdade = o código)
- Frontend: React 19 + Vite 8 + Tailwind 4 + PWA. Entrada em `src/main.tsx` → `src/App.tsx`.
- **Dados reais: Firebase Auth (Google) + Firestore**, em `src/state/FirebaseAuthContext.tsx` e `src/lib/firebaseProductionService.ts`. Segurança em `firestore.rules`; invariantes em `security_spec.md`.
- `src/state/useCreatorRewardsStore.tsx` + `seedState.ts`: **estado simulado em localStorage**. Não trate os números dali como reais.
- Servidor: `src/server/publicApi.ts` = endpoints **sem banco** (health, IA, inspeção de links TikTok). Rodam em dois lugares: `server.ts` (Express local, via `routes.ts`) e `api/index.ts` (Vercel Function, ver `vercel.json`). Em `publicApi.ts`, `api/index.ts` e seus imports, use extensão `.js` nos imports relativos e nunca importe `db.ts`.
- `routes.ts` + SQLite (`data/`): catálogo do **modo demonstração** e API legada (auth/admin/payouts) que o frontend não usa. Não existe na Vercel.

## Regras que não podem ser quebradas
1. Identidade no servidor vem **só** do ID token Firebase verificado (`src/server/firebaseAuth.ts`). Nunca leia `uid`, `role` ou `email` do corpo da requisição.
2. No frontend, chamadas a `/api/*` usam `authedFetch` (`src/lib/api.ts`), nunca `fetch` puro.
3. Admin = e-mail verificado em `FIREBASE_ADMIN_EMAILS` (servidor), `ADMIN_EMAIL` (`src/lib/firebase.ts`) e `isBootstrapAdmin()` (`firestore.rules`). Mude os três juntos.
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
- Banco/autenticação: **migrando do Firebase para o Supabase** (decisão de 2026-11-26, revisando a anterior). Projeto novo, sem migração de dados; login Google + e-mail/senha. Plano e status em `docs/SUPABASE.md`. Até a fase 3 terminar, o app em produção ainda usa Firebase.
- **Taxa da Mansory (`agencyFeePct`) e plano (`planId`) da loja são definidos só pelo admin.** Seller começa com 3% e `starter` (`DEFAULT_AGENCY_FEE_PCT`/`DEFAULT_SELLER_PLAN_ID` + `sellerDefaultAgencyFeePct()` nas regras — mudar juntos). A parte do creator nunca passa de (comissão total − taxa Mansory).
- Mudança de plano não gera receita no ledger: plano alterado ≠ pagamento confirmado.
- **Sem API oficial do TikTok Shop** (decisão de 2026-11-27): dados de vídeos vêm do Leitor do Seller, comandado pelo admin na aba **Cérebro** (agente local).

## Analytics
`src/lib/analytics.ts` + `docs/ANALYTICS.md`. Evento novo = mudar `ANALYTICS_EVENTS`, `isAnalyticsEventName()` nas regras e a tabela do doc, juntos. Nunca grave PII nem texto livre em eventos.

## Testes das regras
Toda mudança em `firestore.rules` precisa de teste em `tests/rules/firestore.rules.test.mjs`. A CI roda no emulador (Java 21 + firebase-tools). Localmente: `npm i --no-save @firebase/rules-unit-testing firebase-tools && npx firebase emulators:exec --only firestore --project demo-mansory "node --test tests/rules/firestore.rules.test.mjs"`.

## Bloqueio de conta
`accountStatus/{uid}` com `status: 'blocked'` derruba tudo que depende de `isVerifiedEmail()`/`isOwner()` nas regras. O admin principal é isento. A API Express ainda não consulta o bloqueio (só tem endpoints de baixo risco e com limite).

## Deploy
Automático a partir da `main` (`docs/DEPLOYMENT.md`): Vercel publica site+API; o workflow `Deploy` publica `firestore.rules` (banco **nomeado**, via `firebase.deploy.json` — o console não serve) só se os testes das regras passarem; `Smoke test` valida produção. Nunca publique regras à mão sem os testes.

## Supabase
- Schema: `supabase/migrations/` (só migrações novas; nunca editar uma já aplicada). Testes: `supabase/tests/database/*.test.sql` (pgTAP), rodados na CI (`supabase-db`).
- Papéis são dados: `admin_users` (admin), `creators` (creator), dono de `stores` (seller). Nunca crie coluna de papel editável pelo usuário.
- Regras de negócio críticas ficam em triggers `private.guard_*` e constraints, não só em RLS. Helpers em schema `private`.
- Nunca use a `service_role` key no frontend nem a commite.

## Dados de vídeos (Leitor do Seller)
`tools/leitor-seller/` é um programa **local** (Node + puppeteer-core, Chrome do seller). Só lê o Seller Center; a trava de rede (`decidir`) bloqueia qualquer alteração e precisa continuar testada (`node tools/leitor-seller/teste.js`). Nunca adicione: clique automático, resolução de captcha, envio de login/cookies ou leitura de dados de cliente. A pasta `dados/` (contém o login do TikTok) nunca vai para o Git. A ponte com a plataforma é o arquivo `mansory-videos.json` importado em `/?importar-seller=1` → `video_metrics` (Supabase), sempre com `source`. Métricas externas (vendas/GMV) ≠ analytics interno (`analytics_events`).
Agente local (`tools/leitor-seller/lib/agente.js`): só `127.0.0.1`, código de pareamento obrigatório, lista fixa de origens e de comandos. Nunca adicione comando que receba URL, caminho de arquivo ou código para executar. Cliente no painel: `src/lib/sellerAgent.ts`; aba `AdminBrainTab`.
