# EXECUTION_PLAN — Mansory

Arquivo vivo para retomar o trabalho sem perder contexto. Diagnóstico completo: `docs/AUDIT.md`.

Legenda: ✅ feito e testado · 🟡 feito, pendente de validação · ⏳ pendente · ⛔ bloqueado (decisão ou credencial externa)

## Fase 1 — Auditoria
- ✅ Mapear stack, camadas reais e camadas simuladas (`docs/AUDIT.md`)
- ✅ Classificar problemas P0–P3

## Fase 2 — Críticos e fundação do backend
- ✅ Verificação de ID token Firebase no servidor (`src/server/firebaseAuth.ts`), 6 testes passando
- 🟡 Autenticação e checagem de dono em `/api/tiktok-shop/*` (P0-1). Falta rodar com `npm install` + teste manual
- 🟡 PII de seller só para dono/admin (P0-2)
- 🟡 Bloquear `admin/claim` e `demo-session` em produção (P0-3)
- 🟡 Login + limite em `/api/gemini/angle` (P0-4)
- ✅ `data/*.db*` fora do Git (P0-5)
- 🟡 Cabeçalhos de segurança, `trust proxy`, rate limiting
- 🟡 P0-6: `api/index.ts` (Vercel Function) + `vercel.json`. Módulo graph testado com stubs; falta validar no deploy de preview e configurar `GEMINI_API_KEY` na Vercel. Migração SQLite→Firestore **não é necessária**: em produção as lojas já ficam no Firestore

## Fase 3 — Banco, autenticação e permissões
- ✅ Decisão: **continuar no Firebase** (2026-11-26)
- 🟡 P1-1: taxa da Mansory e plano definidos **só pelo admin** (regras + serviço + API + telas). Pendente: publicar `firestore.rules` no console do Firebase e testar
- ⏳ P1-3: papéis de admin via custom claims (super_admin/admin) em vez de e-mail fixo; MFA para admin
- ⏳ P1-4: remover a API de auth legada (SQLite) depois de confirmar que nada externo a usa
- ⏳ P2: tornar `walletTransactions` realmente imutável (sem delete)

## Fase 4 — Painel administrativo
- ⏳ P1-2: tirar números fictícios das abas admin (receita/MRR) ou rotulá-los como "simulação"
- ⏳ Dashboard com métricas reais (cadastros por período, ativos, bloqueados, sellers, creators, vídeos)
- ⏳ Gestão de usuários com página individual + audit log

## Fase 5 — Tracking
- ⏳ Coleção `analyticsEvents` com esquema e nomes padronizados, sem PII, gravação com limite
- ⏳ DAU/WAU/MAU, retenção e funil no admin

## Fase 6 — Conteúdos, sellers e premiações
- ⏳ Mover lojas e produtos TikTok do SQLite para o Firestore
- ⏳ Premiações transacionais com idempotência no servidor

## Fase 7–9 — UX, performance, custos, deploy
- ⏳ P1-5: paginar/limitar os 30 listeners `onSnapshot`
- ⏳ CI (typecheck + testes + build) no GitHub Actions
- ⏳ `vercel.json` / funções serverless conforme a decisão de arquitetura
- ⏳ CSP testada; mover ferramentas de build para `devDependencies`

## Limitações desta sessão
- O ambiente estava sem acesso ao registro npm: **não foi possível rodar `npm install`, build nem o servidor**. O typecheck rodou sem as bibliotecas; os erros restantes vêm todos dos tipos ausentes (iguais antes e depois). Primeira ação da próxima sessão com rede: `npm install && npm run typecheck && npm test && npm run build`.
