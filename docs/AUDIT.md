# Auditoria técnica — Mansory (al-a-ai)

Data: 2026-11-26 · Commit auditado: `0a3a7f5` (main) · Branch de trabalho: `claude/fundacao-seguranca-auditoria`

> Este documento descreve o **estado real** do código. Onde algo não pôde ser verificado (por exemplo, o comportamento em produção na Vercel), isso está marcado como **a confirmar**.

## 1. Visão geral do que existe

| Camada | Tecnologia | Situação real |
|---|---|---|
| Frontend | React 19 + Vite 8 + Tailwind 4 + PWA, gerado no Google AI Studio | ~40 mil linhas. SPA única com três "modos": Creator, Seller e Admin, mais um site institucional |
| Estado do app | `src/state/useCreatorRewardsStore.tsx` (6.087 linhas) | **Simulação local.** O estado nasce de `seedState.ts` (1.760 linhas de dados fictícios) e é salvo no `localStorage` do navegador. Planos, receita da agência, carteiras e ledger mostrados aqui não são compartilhados entre usuários |
| Dados reais | Firebase Auth (login Google) + Firestore | `FirebaseAuthContext.tsx` + `firebaseProductionService.ts`. Creators, lojas, produtos, vídeos, pontuação, carteira, campanhas e auditoria. **É a única camada com dados persistidos de verdade para usuários reais** |
| Regras de acesso | `firestore.rules` (1.449 linhas) | **Boas.** Deny-by-default, validação de campos, PII isolada em subcoleções, admin por e-mail verificado |
| Backend | Express (`server.ts`) + SQLite (`better-sqlite3`, arquivo em `data/`) | Duas partes: (a) uma API "legada" completa com auth própria, admin, payouts etc. (~2.000 linhas), **que o frontend não chama em lugar nenhum**; (b) endpoints `/api/tiktok-shop/*` e `/api/gemini/angle`, **que o frontend chama** |
| IA | Gemini (`@google/genai`), chave só no servidor | Correto: a chave não vai para o bundle |
| Deploy | Vercel (al-a-ai.vercel.app). Não há `vercel.json` | **A confirmar:** sem configuração, a Vercel provavelmente publica só o build estático do Vite. Nesse caso as rotas `/api/*` **não existem em produção**, e importação TikTok + geração de ângulos com IA quebram lá. Além disso, o SQLite em disco não persiste em ambiente serverless |

### O que é real e o que é ilustrativo

- **Real (Firestore):** cadastro e onboarding de creator/seller, envio de vídeos com trava anti-duplicidade, aprovação de vídeos, pontuação, carteira, ledger de transações, lojas e produtos, campanhas de comissão, cupons, amostras, operações externas, logs de auditoria do admin e configuração da comunidade.
- **Real, mas em SQLite local (frágil):** lojas e produtos "reais" importados do TikTok Shop (`tiktok_real_stores` / `tiktok_real_products`).
- **Ilustrativo / dados fictícios:** receita da Mansory (MRR, ledger da agência), mudança de plano de seller, recarga da carteira de campanhas, rankings e marketplace de recompensas alimentados por `seedState`. O admin tem um alternador "Modo Teste / Produção Real", mas parte das abas continua lendo o estado local.
- **Não existe:** tracking de eventos de uso (page_view, retenção, DAU/WAU/MAU), integração oficial com a TikTok Shop Partner API (o próprio código admite isso em `/api/tiktok-shop/audit-status`), pagamentos (Stripe/Asaas/MercadoPago aparecem só como variáveis vazias), testes automatizados e CI.

## 2. Problemas encontrados

### P0 — Crítico

| # | Problema | Evidência | Status |
|---|---|---|---|
| P0-1 | **Endpoints `/api/tiktok-shop/*` sem autenticação.** Qualquer pessoa na internet podia criar, editar e **apagar** lojas e produtos | `routes.ts`: `POST/PUT/DELETE /tiktok-shop/stores`, `POST/DELETE /tiktok-shop/products` sem middleware | ✅ Corrigido: exige token Firebase verificado e checa dono/admin |
| P0-2 | **Vazamento de PII de sellers.** `GET /api/tiktok-shop/stores` devolvia CNPJ, nome, e-mail e WhatsApp de contato de todas as lojas para qualquer visitante, contrariando a própria `security_spec.md` (PII isolada) | `mapRealStoreRow` inclui `cnpj`, `contactName`, `contactEmail`, `contactWhatsapp` | ✅ Corrigido: PII só para o dono da loja e para o admin |
| P0-3 | **"Primeiro visitante vira admin".** `POST /api/auth/admin/claim` permite que qualquer pessoa crie a senha do admin quando `ADMIN_PASSCODE` não está definido | `routes.ts` / `auth.ts` `isAdminClaimed()` | ✅ Corrigido: desativado em produção (só com `ALLOW_ADMIN_CLAIM=true`) |
| P0-4 | **Custo de IA aberto ao público.** `POST /api/gemini/angle` chamava o Gemini sem login e sem limite | `routes.ts` | ✅ Corrigido: login obrigatório + 30 chamadas/hora por usuário |
| P0-5 | **Arquivo de banco versionado no Git** (`data/creator_rewards.db-wal`, 2 MB). Hoje contém só dados de seed (e-mails fictícios `@jackson.ia`), mas qualquer dado real passaria a ir para o repositório | `git ls-files data/` | ✅ Removido do índice + `.gitignore`. ⚠️ Continua no histórico do Git |
| P0-6 | **Backend provavelmente inexistente em produção** (Vercel sem configuração para o Express) e **SQLite não persiste em serverless** | ausência de `vercel.json` / `api/` | 🟡 Corrigido: `api/index.ts` (Vercel Function) com os endpoints sem banco + `vercel.json`. Em produção, lojas e produtos já ficavam no Firestore; o SQLite só guardava o catálogo do modo demonstração. Validar no deploy de preview |

### P1 — Alta prioridade

| # | Problema | Evidência |
|---|---|---|
| P1-1 | **Seller define a própria taxa da Mansory e o próprio plano.** As regras permitiam que o dono da loja alterasse `agencyFeePct` (0–20%) e `planId` sem pagamento nem aprovação | 🟡 Corrigido (decisão: só o admin define). Regras, serviço, API e telas ajustados; falta publicar as regras e testar |
| P1-2 | ~~Números fictícios no painel admin~~ **Revisado:** no modo Produção Real o app já zera os registros de seed (ledger da agência, cupons, desafios etc.), e o MRR é um simulador rotulado como tal. Restava um problema: "registrar receita de serviço" mostrava sucesso sem salvar nada | ✅ Corrigido: em produção, avisa que o registro não é salvo. Pendente: ledger de receita real no Firestore |
| P1-3 | **Admin único, fixo no código** (`aloacaicolinas@gmail.com`), repetido em 3 lugares. Não há papéis (super admin / admin / operador), não há MFA e não há como revogar sem editar código | `firebase.ts`, `firestore.rules`, agora também `FIREBASE_ADMIN_EMAILS` |
| P1-4 | **Dois sistemas de autenticação paralelos.** O Express tem usuários, senhas e tokens próprios (SQLite) que ninguém usa; o app usa o Firebase. Superfície de ataque sem benefício | `auth.ts`, `/api/auth/*` |
| P1-5 | **30 listeners `onSnapshot` sem `limit()`.** O admin escuta coleções inteiras em tempo real; custo e memória crescem linearmente com a base (cada documento alterado = leituras cobradas para cada admin conectado) | `FirebaseAuthContext.tsx` |
| P1-6 | **Sem tracking de uso.** Não era possível responder "quantos usam de verdade", retenção nem funil | 🟡 Base implementada (`docs/ANALYTICS.md`): DAU/WAU/MAU no admin. Funis ainda pendentes |
| P1-7 | **Sem testes nem CI.** O `lint` é só `tsc --noEmit`; nada roda automaticamente | `package.json` |
| P1-8 | **Rate limit apenas em memória.** O que foi adicionado agora é por processo; em várias instâncias serverless é só um freio | `security.ts` |

### P2 — Melhorias importantes

- `walletTransactions` é chamado de "ledger imutável", mas as regras permitem `delete` pelo admin. Para trilha financeira, o correto é estorno por lançamento inverso, nunca exclusão.
- Lojas legadas do SQLite não têm dono (`owner_uid` NULL): depois da correção, só o admin consegue alterá-las.
- `SESSION_SECRET` aleatório a cada reinício (tokens da API legada caem a cada deploy). Agora há aviso no log.
- Faltava qualquer cabeçalho de segurança HTTP. Adicionados os básicos; CSP ainda pendente (precisa de teste com o login Google e imagens externas).
- Ferramentas de build (`vite`, `eslint`, `@tailwindcss/vite`, `@firebase/eslint-plugin-security-rules`, `@types/*`) estão em `dependencies`, e não em `devDependencies`.
- `useCreatorRewardsStore.tsx` com 6 mil linhas e `routes.ts` com 2,6 mil: difíceis de manter e testar.
- Lógica de negócio crítica (aprovação, créditos) executada no navegador do admin. As regras limitam quem escreve, mas os cálculos não são validados no servidor.

### P3 — Refinamentos

- 12 MB de imagens em `public/assets/aistudio` (fora do precache da PWA, mas servidas sem otimização).
- Nome do pacote ainda `react-example`; e-mail de admin legado `admin@aicreatorrewards.local`.
- Sem `README.md`.

## 3. O que foi corrigido nesta rodada

Veja `CHANGELOG.md`. Resumo: verificação de token Firebase no servidor (sem dependências novas, com testes), autenticação e checagem de dono nas rotas TikTok, PII protegida, claim de admin e sessões demo bloqueados em produção, rate limiting, cabeçalhos de segurança e banco fora do Git.

## 4. Decisão de arquitetura pendente (precisa do dono do produto)

A missão sugere Supabase. O projeto **já roda em Firebase**, com regras de segurança bem feitas e usuários reais possivelmente cadastrados. Opções:

1. **Consolidar no Firebase (recomendado no curto prazo):** mover as lojas e produtos TikTok do SQLite para o Firestore (as regras de `stores`/`products` já existem), eliminar a API legada e rodar os poucos endpoints de servidor (IA, inspeção de link) como funções da Vercel. Menor risco, sem migração de usuários.
2. **Migrar para Supabase/Postgres:** ganha SQL, RLS e analytics relacional, mas exige migrar contas do Firebase Auth, reescrever ~2.400 linhas de serviço e 1.400 de regras. É um projeto de várias semanas e só faz sentido com uma razão de negócio clara (relatórios SQL complexos, por exemplo).

**Decisão tomada em 2026-11-26: continuar no Firebase (opção 1).**
