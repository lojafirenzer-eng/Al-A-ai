# Supabase — banco e autenticação da Mansory

Desde 2026-11-27 a Mansory usa **só o Supabase** (Postgres + Auth). O Firebase foi removido do código, das dependências e da CI. Projeto `vzxgvgvvxdfadodkrrcc`, sem migração de dados (não havia dados reais). Login: **Google** e **e-mail e senha** (com confirmação de e-mail).

## Onde está cada coisa
| O quê | Arquivo |
|---|---|
| Schema completo para colar no SQL Editor | `supabase/schema.sql` (gerado de `supabase/migrations/` por `node scripts/build-schema.mjs`; a CI confere se está em dia) |
| Migrações (fonte de verdade) | `supabase/migrations/*.sql` |
| Testes do banco (RLS + regras de negócio) | `supabase/tests/database/*.test.sql` (pgTAP, rodam na CI) |
| Cliente do navegador | `src/lib/supabase.ts` (único ponto de criação do cliente) |
| Login + dados da plataforma | `src/state/AuthContext.tsx` |
| Gravações (cadastros, vídeos, lojas, campanhas…) | `src/lib/platformService.ts` |
| Validação do login na API | `src/server/supabaseAuth.ts` |

## Modelo de acesso
- **Super admin / admin:** linha em `admin_users` (+ e-mail confirmado). Só super admins gerenciam admins. Ninguém se promove: não existe coluna de "papel" editável pelo usuário.
- **Creator:** tem linha em `creators`. **Seller:** é dono de ≥ 1 linha em `stores`. A mesma conta pode ser os dois.
- **Bloqueio:** `account_status.status = 'blocked'` remove todo acesso (`private.is_active()`); admins nunca são trancados.
- **Travas (triggers):** só admin define taxa da Mansory, plano, aprovação de loja/creator, indicadores e avaliação de vídeos; a parte do creator ≤ comissão − taxa (constraint); link de vídeo é único no banco; extrato (`wallet_transactions`) e auditoria são imutáveis e cada lançamento tem `idempotency_key` única (premiação nunca é paga duas vezes).
- **Analytics:** `touch_user_activity()` (anti-inflação de 5 min), `analytics_events` (lista fechada, sem texto livre, 60 eventos/min por usuário), métricas e rankings calculados no servidor (`admin_usage_metrics`, `admin_event_ranking`, `admin_feature_adoption`), retenção de 180 dias via `pg_cron`.

## O que você precisa fazer (uma vez)

### 1. Criar o projeto
1. https://supabase.com/dashboard → **New project**.
2. Nome `mansory`, região **South America (São Paulo)**, senha forte do banco (guarde num gerenciador de senhas).
3. Plano Free serve para começar (limites do plano: ver a página de preços do Supabase).

### 2. Dados do projeto ✅ recebidos
Projeto `vzxgvgvvxdfadodkrrcc` (URL e publishable key já em `src/lib/supabase.ts`).

#### Referência
Em **Project Settings → API**:
- **Project URL** (`https://xxxx.supabase.co`)
- **anon / publishable key** (é pública, vai no site)

⚠️ **Nunca** envie no chat a `service_role` / secret key nem a senha do banco.

### 3. Login com Google
1. Google Cloud console → APIs e serviços → Credenciais → **Criar ID do cliente OAuth** (Aplicativo da Web).
2. URI de redirecionamento autorizado: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Supabase → **Authentication → Sign In / Providers → Google**: cole Client ID e Client Secret, ative.
4. Supabase → **Authentication → URL Configuration**: Site URL `https://al-a-ai.vercel.app`; Redirect URLs: `https://al-a-ai.vercel.app/**` e `https://*-mansory4.vercel.app/**` (previews).

### 4. E-mail e senha
Authentication → Providers → Email: deixe **Confirm email** ativado. Para produção, configure um SMTP próprio (Authentication → Emails → SMTP); o envio padrão do Supabase tem limite baixo de e-mails por hora.

### 5. Deploy automático das migrações (GitHub → Supabase)
Em https://github.com/lojafirenzer-eng/Al-A-ai/settings/secrets/actions crie:
| Segredo | Onde pegar |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | https://supabase.com/dashboard/account/tokens → Generate new token |
| `SUPABASE_PROJECT_REF` | Project Settings → General → Reference ID |
| `SUPABASE_DB_PASSWORD` | A senha definida no passo 1 |

Depois disso, todo merge na `main` que altere `supabase/migrations/` roda os testes do banco e só então aplica as migrações (`supabase db push`). Migrações já aplicadas não rodam de novo.

### 6. Primeiro admin
Automático: quando `lojafirenzer@gmail.com` ou `lojafirezer@gmail.com` cria a conta e **confirma o e-mail**, o banco o promove a `super_admin` (trigger `on_auth_user_admin_bootstrap`). Para trocar o e-mail inicial, crie uma migração nova redefinindo `private.bootstrap_admin_emails()`. Outros admins: um super admin insere a linha em `admin_users`.

## Desenvolvimento local
```bash
supabase start            # Postgres + Auth locais (Docker)
supabase test db          # testes de RLS e regras de negócio
supabase db reset         # recria o banco do zero com as migrações
```
Toda mudança de schema = nova migração em `supabase/migrations/` + teste em `supabase/tests/database/`. Nunca edite uma migração já aplicada em produção.

## Aplicar o banco agora (sem esperar o deploy automático)
Enquanto os segredos do passo 5 não existem, crie as tabelas à mão, **uma única vez**:
1. Supabase → **SQL Editor** → **New query**.
2. Cole o conteúdo inteiro de `supabase/schema.sql` e clique em **Run**.
3. Confira em **Table Editor** que as tabelas apareceram, todas com o selo **RLS enabled**.

Se depois configurar o deploy automático, rode uma vez no seu computador
`supabase migration repair --status applied 20261127000000 20261127010000 20261127020000 20261127030000 20261127040000`
para ele não tentar criar as mesmas tabelas de novo.

## Cadastro de creators (como funciona)
1. **Cadastre-se** → e-mail + senha (ou Google) cria a conta no Supabase Auth. Com "Confirm email" ligado, o Supabase envia o link; ao clicar, a pessoa volta para o cadastro já conectada.
2. Passos 2 e 3: nome, @ do TikTok, link do perfil, WhatsApp, UF, nicho, 1 vídeo publicado e aceite dos termos — todos validados antes de enviar.
3. Ao concluir, grava `creators` (dados públicos do perfil) + `creator_private` (e-mail, WhatsApp, UF: só o dono e o admin leem). O status começa em triagem; só o admin aprova.
4. Duplicidade: o banco recusa o mesmo @ (sem diferenciar maiúsculas) e um segundo perfil na mesma conta; a tela mostra a mensagem correspondente.

**Por que a gravação exige login (e não é "anônima")?** Um `insert` anônimo deixaria qualquer pessoa na internet criar perfis falsos em nome de terceiros e encher a fila de triagem. Com a conta criada antes, cada cadastro fica ligado a um e-mail confirmado (`user_id = auth.uid()` na política RLS), não pode ser editado por outra pessoa e o e-mail/WhatsApp nunca ficam expostos. O formulário continua aberto a qualquer visitante: a conta é criada no próprio passo 1.

## Testar
- Abra o site → **Cadastre-se** → crie a conta → confirme o e-mail → conclua os passos → veja o cadastro no `/admin`.
- `/?supabase-auth=1`: página avulsa de conta (o link de "Esqueci minha senha" cai aqui, na tela "Criar nova senha").

## Onde está o login com Google (configurado em 2026-11-27)
- **Google Cloud:** conta `lojafirezer@gmail.com`, projeto "My First Project" (`tough-gearing-457921-s4`) → Google Auth Platform. App "Mansory", público Externo, **em produção** (só escopos básicos: e-mail e perfil, sem verificação do Google).
- Cliente OAuth "Mansory Supabase" (Aplicativo da Web): origem `https://al-a-ai.vercel.app`; redirecionamento `https://vzxgvgvvxdfadodkrrcc.supabase.co/auth/v1/callback`.
- Branding: página inicial `https://al-a-ai.vercel.app`, privacidade `/privacidade`, termos `/termos`.
- **Supabase:** Authentication → Sign In / Providers → Google ligado com esse Client ID. O Client Secret fica só no painel do Supabase; se precisar trocar, gere um novo no Google Cloud (Clientes → Mansory Supabase).
- Membros da organização no Supabase: `lojafirenzer@gmail.com` (Owner) e `lojafirezer@gmail.com` (Owner, convidado).

## Mansory Intelligence (migração `20261127050000_intelligence.sql`)
- `store_browser_profiles`: perfil do AdsPower ligado a cada loja (só admin).
- `intelligence_captures`: cada captura (status, loja vista na tela, confiança, dados extraídos, tokens do Claude, erro). Só inserção; não pode ser alterada nem apagada pelo app.
- Bucket privado `intelligence-evidence` (prints, até 3 MB, JPEG/PNG), só admin. Em `supabase start` local o bucket não é criado (o Storage sobe depois das migrações); em produção, sim.

## Publicação no Seller Center (migração `20261127060000_publication.sql`)
- `stores.automation_consent_at/by`: aceite do dono da loja para a Mansory publicar. Só o dono dá ou retira (`private.guard_store_automation_consent`).
- `tiktok_publication_jobs` (só admin): tarefa de colaboração ou cupom. Nasce `na_fila` e só com aceite, perfil do AdsPower e campanha/cupom da própria loja; transições fixas; `publicando` exige `approved_by = auth.uid()`; estados finais não mudam.
- `tiktok_publication_steps` (só admin, imutável): cada ação decidida pelo Claude, com o print no bucket `intelligence-evidence` (`<loja>/jobs/<tarefa>/<n>.jpg`).
- `private.apply_publication_result`: ao ir de `publicando` para `concluida`, grava link, ID e `confirmation_source = 'mansory_agent'` na campanha/cupom e na operação externa (com linha no histórico).
