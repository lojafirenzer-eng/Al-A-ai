# Supabase — migração do Firebase

Decisão (2026-11-26): substituir o Firebase pelo Supabase. Projeto novo, **sem migração de dados** (não há dados reais no Firebase). Login: **Google** e **e-mail e senha**.

## Fases
| Fase | Conteúdo | Status |
|---|---|---|
| 1 | Banco Postgres completo: tabelas, índices, RLS, travas de negócio, extrato idempotente, analytics no servidor, retenção (`supabase/migrations/`) + 42 testes pgTAP na CI | ✅ Testado na CI |
| 2 | Cliente Supabase no frontend + login (Google, e-mail/senha, recuperação de senha, confirmação de e-mail) em `/?supabase-auth=1` | 🟡 Código pronto; depende da configuração no painel (passos 3–4) |
| 3 | Trocar `firebaseProductionService.ts` e `FirebaseAuthContext.tsx` pelas tabelas do Supabase, tela por tela | ⏳ |
| 4 | API (`/api/*`) verificando o token do Supabase em vez do Firebase | ⏳ |
| 5 | Remover Firebase (`firebase`, `firestore.rules`, workflows de regras) | ⏳ |

O app continua funcionando no Firebase até a fase 3 terminar; não há período fora do ar.

## Modelo de acesso (substitui o `firestore.rules`)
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
Depois de entrar no site uma vez com a sua conta, rode no **SQL Editor** do Supabase:
```sql
insert into public.admin_users (user_id, level)
select id, 'super_admin' from auth.users where email = 'aloacaicolinas@gmail.com';
```

## Desenvolvimento local
```bash
supabase start            # Postgres + Auth locais (Docker)
supabase test db          # 42 testes de RLS e regras de negócio
supabase db reset         # recria o banco do zero com as migrações
```
Toda mudança de schema = nova migração em `supabase/migrations/` + teste em `supabase/tests/database/`. Nunca edite uma migração já aplicada em produção.

## Aplicar o banco agora (sem esperar o deploy automático)
Enquanto os segredos do passo 5 não existem, dá para criar as tabelas à mão, uma única vez:
1. Supabase → **SQL Editor** → **New query**.
2. Cole e rode, **nesta ordem**, cada arquivo de `supabase/migrations/` (um por vez, **Run** a cada um):
   1. `20261127000000_initial_schema.sql`
   2. `20261127010000_video_metrics.sql`
3. Confira em **Table Editor** que as 23 tabelas apareceram, todas com o selo **RLS enabled**.
Se depois configurar o deploy automático, rode uma vez no seu computador `supabase migration repair --status applied 20261127000000 20261127010000` (ou peça para eu ajustar), para ele não tentar criar as tabelas de novo.

## Testar o login (fase 2)
Abra `https://<deploy>/?supabase-auth=1`:
- **Criar conta** com e-mail e senha → chega o e-mail de confirmação → o link volta para a mesma tela já conectado.
- **Continuar com Google** (após o passo 3).
- **Esqueci minha senha** → link por e-mail → tela "Criar nova senha".
