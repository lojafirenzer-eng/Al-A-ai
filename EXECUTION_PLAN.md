# EXECUTION_PLAN — Mansory

Arquivo vivo para retomar o trabalho sem perder contexto. Diagnóstico completo: `docs/AUDIT.md`.

Legenda: ✅ feito e testado · 🟡 feito, pendente de validação · ⏳ pendente · ⛔ bloqueado (decisão ou credencial externa)

## Fase 1 — Auditoria
- ✅ Mapear stack, camadas reais e camadas simuladas (`docs/AUDIT.md`)
- ✅ Classificar problemas P0–P3

## Fase 2 — Críticos e fundação do backend
- ✅ Verificação do token no servidor — hoje Supabase (`src/server/supabaseAuth.ts`), com testes
- 🟡 Autenticação e checagem de dono em `/api/tiktok-shop/*` (P0-1). Falta rodar com `npm install` + teste manual
- 🟡 PII de seller só para dono/admin (P0-2)
- 🟡 Bloquear `admin/claim` e `demo-session` em produção (P0-3)
- 🟡 Login + limite em `/api/gemini/angle` (P0-4)
- ✅ `data/*.db*` fora do Git (P0-5)
- 🟡 Cabeçalhos de segurança, `trust proxy`, rate limiting
- 🟡 P0-6: `api/index.ts` (Vercel Function) + `vercel.json`. Módulo graph testado com stubs; falta validar no deploy de preview e configurar `GEMINI_API_KEY` na Vercel. Migração SQLite **não é necessária**: em produção as lojas ficam no Supabase

## Fase 3 — Banco, autenticação e permissões
- ✅ ~~Continuar no Firebase~~ → **Revisado (2026-11-26): migrar para o Supabase** — ver `docs/SUPABASE.md`
- ✅ Supabase fase 1: schema + RLS + travas + ledger idempotente + analytics no servidor; **42 testes pgTAP passando na CI**
- ✅ Supabase fases 2–5 (2026-11-27): app inteiro no Supabase, Firebase removido. Falta no painel do Supabase: rodar `supabase/schema.sql` (ou segredos do deploy), provedor Google e URLs — `docs/SUPABASE.md`
- 🟡 P1-1: taxa da Mansory e plano definidos **só pelo admin** (regras + serviço + API + telas). Agora garantido no banco (`private.guard_stores`) — testado em pgTAP
- ⏳ P1-3: papéis de admin via custom claims (super_admin/admin) em vez de e-mail fixo; MFA para admin
- ⏳ P1-4: remover a API de auth legada (SQLite) depois de confirmar que nada externo a usa
- ⏳ P2: tornar `walletTransactions` realmente imutável (sem delete)

## Fase 4 — Painel administrativo
- ✅ P1-2: revisado — produção já zera dados de seed; registro de receita de serviço agora avisa que não é salvo
- ⏳ Ledger de receita real (tabela no Supabase, só admin, imutável)
- ⏳ Dashboard com métricas reais (cadastros por período, ativos, bloqueados, sellers, creators, vídeos)
- 🟡 Admin → **Usuários**: lista (busca, filtros creator/seller/sem perfil/bloqueados, paginação), ficha individual, bloquear/reativar com motivo + audit log. Regras testadas no emulador (19/19)
- ⏳ Usuários: exportação CSV mínima; filtros por data de cadastro/última atividade

## Fase 5 — Tracking
- 🟡 `userActivity` + `analyticsEvents` (sem PII, lista fechada, deduplicação, TTL 180 dias) — `docs/ANALYTICS.md`. Pendente: publicar regras + ativar TTL
- 🟡 Painel admin "Uso real da plataforma": DAU/WAU/MAU, novos 7/30d, só 1 sessão, inativos
- 🟡 Eventos nas telas do creator: `product_viewed`, `search_performed` (sem o texto), `filter_applied`, `tiktok_link_clicked`
- 🟡 Admin → **Inteligência**: jornada do creator (funil real), uso das funcionalidades, produtos e lojas com mais interesse
- ⏳ `script_copied` / `video_link_clicked` quando existirem botões de copiar roteiro e vídeos de referência
- ⏳ Agregação diária no servidor quando os eventos passarem de ~3 mil/mês

## Dados de vídeos (TikTok Seller)
- ✅ Leitor do Seller em `tools/leitor-seller/` (roda no PC do seller; só leitura) + exportação `mansory.seller-video-metrics.v1` (testes na CI)
- 🟡 Supabase: `video_metrics` + `metric_import_batches` (fonte sempre marcada, sem duplicar leitura, só números) — 11 testes pgTAP
- 🟡 Tela `/?importar-seller=1`: importação + ranking de vídeos e anúncios que mais vendem
- ⏳ Levar o ranking para o painel admin e para a área do creator (criativos que mais convertem)
- ~~Integração oficial~~ **Descartada pelo negócio (2026-11-27)**
- 🟡 Admin → **Cérebro**: agente local pareado (status, login no Seller, ler agora/rápida, leitura diária, registro, envio ao banco). Agente testado (origem, código, comandos fixos, 1 tarefa por vez)

## Fase 6 — Conteúdos, sellers e premiações
- ✅ Lojas e produtos TikTok gravados no Supabase (SQLite só no modo demonstração)
- ⏳ Premiações transacionais com idempotência no servidor

## Fase 7–9 — UX, performance, custos, deploy
- ⏳ P1-5: paginar/limitar os 30 listeners `onSnapshot`
- ✅ CI no GitHub Actions: testes, build, typecheck (bloqueante) e testes do banco (pgTAP) num Supabase local
- 🟡 Deploy automático: Vercel (site + API) + workflow `Deploy` (regras + TTL, com testes como trava) + `Smoke test` pós-produção. Pendente: segredo `FIREBASE_SERVICE_ACCOUNT` (docs/DEPLOYMENT.md)
- ⏳ CSP testada; mover ferramentas de build para `devDependencies`

## Limitações desta sessão
- O ambiente estava sem acesso ao registro npm: **não foi possível rodar `npm install`, build nem o servidor**. O typecheck rodou sem as bibliotecas; os erros restantes vêm todos dos tipos ausentes (iguais antes e depois). Primeira ação da próxima sessão com rede: `npm install && npm run typecheck && npm test && npm run build`.

## Mansory Intelligence
- ✅ Entrega 1 (2026-11-27): AdsPower → Seller Center → print → Claude → Supabase → painel (lista de produtos). Falta: `ANTHROPIC_API_KEY` na Vercel e o primeiro teste com uma loja real.
- ⏳ Próximas: demais módulos (pedidos, afiliados/GMV, campanhas, amostras, cupons) por captura; meta de vídeos cruzando amostras enviadas × creators que receberam × vídeos postados (link enviado pelo creator na Mansory).
- ✅ Entrega 2 (2026-11-27, branch `claude/mansory-intelligence-publicacao`): Claude preenche colaboração direcionada/cupom no Seller Center com a rede travada; admin aprova o print; publicação confirmada na tela grava link/ID na campanha do lojista (origem `mansory_agent`). Falta: aplicar a migração `20261127060000` em produção, aceite do lojista e primeiro teste real acompanhado.
