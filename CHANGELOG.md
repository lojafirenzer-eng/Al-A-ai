# Changelog

## [Não publicado] — branch `claude/fundacao-seguranca-auditoria`

### Mansory Intelligence — publicação no Seller Center (2026-11-27)
- Agente local: executor de publicação (`lib/execucao.js`) com fluxos fixos, trava de rede em modo leitura até a aprovação e janela curta (90 s, 5 alterações) para publicar.
- `POST /api/intelligence/act` (só admin): o Claude olha o print e devolve uma ação por vez; nunca clica no botão final na fase de preencher.
- Aba Cérebro → "Publicar no Seller Center": fila de tarefas, prints de cada passo, aprovar/recusar.
- Painel do seller: aceite da publicação pela Mansory (dar e retirar).
- Endurecimento: trava cobre o Affiliate Center; print em 1344×840 (sem redução pela API); passo sem print para a tarefa; publicação recusada se a campanha mudou depois do preenchimento; uma tarefa viva por campanha; E2E com Chrome real (`teste-e2e.js`).
- Banco: aceite na loja, `tiktok_publication_jobs` (transições fixas, aprovação obrigatória), `tiktok_publication_steps` (imutável), confirmação `mansory_agent` gravada por trigger na campanha/cupom do lojista. +17 testes pgTAP.

### Mansory Intelligence — captura por tela (2026-11-27)
- Agente local abre perfis do AdsPower e tira print da lista de produtos do Seller Center (só leitura, lista fixa de páginas).
- `POST /api/intelligence/extract` (só admin): Claude lê o print e devolve tabelas, indicadores, loja visível, campos duvidosos e confiança.
- Aba Cérebro → "Lojas e captura": ligar perfil à loja, capturar, ver print + dados, histórico e tokens usados.
- Banco: `store_browser_profiles`, `intelligence_captures` (imutável) e bucket privado de evidências, com testes pgTAP.

### Migração completa para o Supabase (2026-11-27)
- **Firebase removido**: `firebase` e `@firebase/eslint-plugin-security-rules` saíram do `package.json`; apagados `src/lib/firebase.ts`, `firebaseProductionService.ts`, `FirebaseAuthContext.tsx`, `firebasePasswordErrors.ts`, `src/server/firebaseAuth.ts`, `firestore.rules`, `firebase*.json`, `security_spec.md`, `eslint.config.js`, testes das regras e os jobs de Firestore da CI/deploy.
- **Novo** `src/state/AuthContext.tsx` (login Google + e-mail/senha pelo Supabase, admin por `admin_users`, dados lidos sob RLS e recarregados após cada gravação) e `src/lib/platformService.ts` (todas as gravações no Postgres; erros do banco traduzidos para português).
- **Novo** `src/server/supabaseAuth.ts`: a API valida o token do Supabase (`/auth/v1/user`) e consulta `admin_users` com o próprio token; sem e-mail de admin fixo.
- Analytics (`user_activity`/`analytics_events`), gestão de contas e bloqueio portados para tabelas e funções do Supabase.
- **Cadastro de creator**: passo 1 cria a conta de verdade (e-mail + senha ou Google), com confirmação de e-mail e retomada automática; validação de todos os campos obrigatórios; @ do TikTok duplicado e perfil repetido recusados pelo banco com mensagem clara; estados de carregamento e confirmação.
- Migração `20261127020000_app_integration.sql`: admin inicial promovido só após confirmar o e-mail, @ do TikTok único (sem diferenciar maiúsculas), revisão de vídeo atômica e idempotente (`admin_review_video`), produtos com metas editáveis pelo seller. +10 testes pgTAP.
- `supabase/schema.sql`: schema completo num arquivo só, gerado das migrações (`node scripts/build-schema.mjs`; a CI confere).
- Senhas óbvias (`admin123` etc.) recusadas no cadastro e no admin.

### Segurança
- **Novo** `src/server/firebaseAuth.ts`: verifica ID tokens do Firebase no servidor (RS256 + certificados públicos do Google; confere `aud`, `iss`, `exp`, `iat` e assinatura). Sem dependências novas. Middlewares `requireFirebaseUser`, `optionalFirebaseUser` e `requireFirebaseAdmin`.
- `/api/tiktok-shop/stores` e `/products` (POST/PUT/DELETE): exigem login com e-mail verificado; só o dono da loja ou o admin podem alterar ou remover.
- `GET /api/tiktok-shop/stores`: CNPJ e contatos só são devolvidos para o dono ou o admin.
- `/api/tiktok-shop/inspect-link` e `/parse-text`: login obrigatório + limite de uso (o servidor faz requisições externas).
- `/api/tiktok-shop/audit-status`: só admin.
- `/api/gemini/angle`: login obrigatório + 30 chamadas/hora.
- `/api/auth/admin/claim` e `/api/auth/demo-session`: desativados em produção (variáveis `ALLOW_ADMIN_CLAIM` e `ALLOW_DEMO_SESSIONS`).
- Rate limiting nas rotas de login da API legada.
- Cabeçalhos HTTP de segurança, `x-powered-by` desativado, `trust proxy`, `Cache-Control: no-store` em `/api`.
- Aviso no log quando `SESSION_SECRET` falta em produção.
- `data/` (SQLite) removido do Git e adicionado ao `.gitignore`.

### Regras de negócio
- **Taxa da Mansory e plano da loja: só o admin define.** Seller cadastra com 3% e plano `starter`; não consegue alterar nenhum dos dois (regras Firestore, serviço, API Express e telas). A parte do creator nunca passa de comissão total − taxa.
- Editar a comissão da loja não reseta mais a taxa definida pelo admin (antes voltava para 3%).
- Mudança de plano pelo admin é registrada no `adminAuditLogs` e não lança receita fictícia.

### Acesso admin
- Link direto `/admin`; tela de acesso não revela o e-mail do admin.
- Login do admin também por **e-mail + senha** (senha criada pelo próprio admin logado com Google; política de senha forte; redefinição por e-mail).

### Gestão de usuários
- Admin → **Usuários**: diretório a partir de `userActivity` + perfis de creator e lojas, busca, filtros, ficha individual com histórico administrativo. Não lista contatos (PII).
- **Bloqueio de conta** (`accountStatus/{uid}`): o admin bloqueia/reativa com motivo; as regras do Firestore negam qualquer acesso do usuário bloqueado (o admin principal nunca é bloqueado). O usuário vê a tela "Acesso suspenso". Tudo registrado em `adminAuditLogs`.

### Dados de vídeos do TikTok Shop ("cérebro")
- `tools/leitor-seller/`: Leitor do Seller (local, só leitura) integrado ao repositório, com exportação `mansory-videos.json` e testes na CI.
- Supabase: `video_metrics` (vendas, pedidos, views, cliques, CTR, conversão, custo/ROI de anúncio por vídeo, sempre com fonte e data da leitura; reimportação não duplica; `metrics` só aceita números) e `metric_import_batches`; função `top_videos`.
- Tela `/?importar-seller=1`: importa o arquivo e mostra os vídeos e anúncios que mais vendem (7 e 28 dias).

- Admin → **Cérebro (Leitor do Seller)**: controle total do leitor pelo painel via agente local (`5 - Ligar agente do painel.bat`): login no Seller, leituras, agendamento diário, registro de atividade e envio da última leitura ao banco. O agente escuta só em 127.0.0.1, exige código de pareamento e só aceita comandos fixos do site da Mansory.

### Supabase (fase 1)
- `supabase/migrations/20261127000000_initial_schema.sql`: 21 tabelas com RLS, papéis por dados (`admin_users`), bloqueio de conta, travas de negócio em triggers (taxa/plano/aprovação só admin, divisão de comissão por constraint, link de vídeo único), extrato e auditoria imutáveis, `idempotency_key` contra premiação duplicada, analytics com agregação no servidor e retenção via `pg_cron`.
- `supabase/tests/database/security.test.sql`: 42 testes pgTAP; job `supabase-db` na CI.
- Deploy automático das migrações (`supabase db push`) após os testes, quando os segredos estiverem configurados. Guia: `docs/SUPABASE.md`.

### Deploy automático
- `.github/workflows/deploy.yml`: após merge na `main`, testa as regras no emulador e só então publica `firestore.rules` no banco nomeado de produção e garante o TTL de `analyticsEvents` (`firebase.deploy.json`).
- `.github/workflows/smoke.yml`: após cada deploy de produção da Vercel, confere site, `/api/health`, IA exigindo login e cabeçalhos de segurança.
- `docs/DEPLOYMENT.md` reescrito. Correção: o console do Firebase não publica regras em banco nomeado; o passo manual anterior não funcionaria.

### Qualidade
- CI no GitHub Actions (`.github/workflows/ci.yml`): testes, build, typecheck e **19 testes das regras do Firestore no emulador** (`tests/rules/`).

### Analytics
- `src/lib/analytics.ts` + regras: `userActivity` (1 doc por usuário) e `analyticsEvents` (lista fechada de eventos, sem PII, gravação única, TTL de 180 dias).
- Eventos: `session_started`, `login_success`, `logout`, `dashboard_viewed`, `video_submitted`, `product_viewed`, `search_performed` (sem gravar o texto), `filter_applied`, `tiktok_link_clicked`.
- Admin → **Inteligência**: jornada do creator (cadastro → aprovação → 1º vídeo → vídeo aprovado), uso das funcionalidades (incluindo o que ninguém usa), produtos e lojas com mais interesse, períodos de 7/30/90 dias.
- Admin → Visão geral: painel "Uso real da plataforma" (DAU, WAU, MAU, novos em 7/30 dias, só 1 sessão, inativos), carregado sob demanda.
- Admin: "registrar receita de serviço" não mostra mais sucesso falso em produção (o registro não era salvo).

### Infraestrutura
- `api/index.ts`: Vercel Function com os endpoints sem banco (health, IA, inspeção de links TikTok). Antes, `/api/*` provavelmente não existia no site publicado.
- `vercel.json`: framework Vite fixado, rewrite `/api/*` → função, `firebase-applet-config.json` incluído na função.
- `src/server/publicApi.ts`: endpoints sem banco separados de `routes.ts` (SQLite), usados pelo servidor local e pela Vercel.

### Banco
- Coluna `owner_uid` (migração aditiva e idempotente) + índice em `tiktok_real_stores`.

### Frontend
- `authedFetch` em `src/lib/api.ts`; as 12 chamadas a `/api/*` agora enviam o token do usuário logado.

### Qualidade
- Scripts `npm test` e `npm run typecheck`; `tests/firebaseAuth.test.ts` com 6 casos (token válido, admin, chave errada, kid desconhecido, `alg` alterado, payload adulterado, aud/iss/exp/iat inválidos, lixo).
- Documentação: `docs/AUDIT.md`, `docs/ANALYTICS.md`, `docs/DEPLOYMENT.md` (deploy automático), `EXECUTION_PLAN.md`, `CLAUDE.md`, `CHANGELOG.md`.
