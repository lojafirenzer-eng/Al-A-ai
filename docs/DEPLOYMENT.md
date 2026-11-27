# Publicação (deploy automático)

## Como funciona
Tudo é disparado por um **merge na `main`**. Não há passo manual depois da configuração inicial.

| Etapa | Quem faz | Quando |
|---|---|---|
| Testes, `schema.sql` em dia, build, typecheck e testes do banco (pgTAP) | GitHub Actions `CI` (`.github/workflows/ci.yml`) | Todo push e PR |
| Site + API (`api/index.ts`) | Integração Vercel ↔ GitHub | Push na `main` = produção; push em branch = preview |
| Migrações do banco (Supabase) | GitHub Actions `Deploy` (`.github/workflows/deploy.yml`) | Push na `main` que altere `supabase/`, ou manualmente em Actions → Deploy → *Run workflow* |
| Checagem pós-deploy (site, `/api/health`, IA exige login, cabeçalhos) | GitHub Actions `Smoke test` (`.github/workflows/smoke.yml`) | Depois de cada deploy de produção da Vercel |

**Trava de segurança:** o `Deploy` roda de novo os testes do banco num Supabase local e **não aplica nada se algum falhar**. `supabase db push` só aplica migrações novas (as já aplicadas não rodam de novo).

## Acesso ao painel admin
- Link direto: **`https://al-a-ai.vercel.app/admin`** (também em qualquer preview: `https://<deploy>.vercel.app/admin`).
- **Login só por e-mail e senha.** A conta vira admin quando existe uma linha em `admin_users` **e** o e-mail está confirmado. Os e-mails de administração (`lojafirenzer@gmail.com` e `lojafirezer@gmail.com`) são promovidos automaticamente pelo banco assim que é confirmado (`private.bootstrap_admin_emails()`, migração `20261127040000_admin_emails.sql`).
- **Primeiro acesso:** em `/admin` → "Primeiro acesso" → e-mail de administração + senha (mín. 8 caracteres, letras e números; senhas óbvias como `admin123` são recusadas) → abra o link de confirmação → volte e entre.
- Não existe senha fixa no código. O Supabase limita tentativas erradas automaticamente.

## Configuração inicial (uma vez)
Passo a passo do painel do Supabase (Google, URLs, e-mail, primeiro admin) em [`docs/SUPABASE.md`](SUPABASE.md).

### Segredos no GitHub (deploy automático das migrações)
https://github.com/lojafirenzer-eng/Al-A-ai/settings/secrets/actions → **New repository secret**:

| Segredo | Onde pegar |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | https://supabase.com/dashboard/account/tokens → Generate new token |
| `SUPABASE_PROJECT_REF` | `vzxgvgvvxdfadodkrrcc` (Project Settings → General → Reference ID) |
| `SUPABASE_DB_PASSWORD` | A senha do banco definida ao criar o projeto |

Sem esses segredos, o `Deploy` não falha: mostra um aviso e não aplica nada. Opcional: Settings → Environments → `production` → **Required reviewers** para aprovar cada aplicação.

### Vercel
- **Settings → Environment Variables** (Production e Preview): `GEMINI_API_KEY` ✅ e `ANTHROPIC_API_KEY` (leitura dos prints do Mansory Intelligence; opcional `ANTHROPIC_MODEL`, padrão `claude-sonnet-5-5`). Opcional: `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` (o servidor já usa os valores públicos do projeto por padrão). **Nunca** cadastre a `service_role` key.
- **Settings → Git**: *Production Branch* = `main`.

## Validação
- GitHub → **Actions**: `CI`, `Deploy` e `Smoke test` verdes.
- No site: criar conta de creator em "Cadastre-se" → confirmar e-mail → concluir os 3 passos → o cadastro aparece no admin (aba de triagem).

## Quando algo dá errado
| Sintoma | Causa provável | O que fazer |
|---|---|---|
| `Deploy` com aviso "Segredos do Supabase ausentes" | Segredos não configurados | Seção acima |
| `Deploy` falha em *Database tests (gate)* | Uma migração quebrou um teste | Corrigir antes; nada foi aplicado |
| `Deploy` falha em `db push` dizendo que a tabela já existe | O schema foi criado à mão pelo SQL Editor | `supabase migration repair --status applied <versões>` (ver `docs/SUPABASE.md`) |
| `CI` falha em "schema.sql em dia" | Migração nova sem regenerar o arquivo | `node scripts/build-schema.mjs` e commit |
| `Smoke test` falha | O deploy de produção quebrou algo | Vercel → Deployments → deploy anterior → **Promote to Production** |
| Erro `ERR_MODULE_NOT_FOUND` nos logs da função | Import relativo sem `.js` em `api/index.ts`/`publicApi.ts`/`supabaseAuth.ts` | Corrigir o import |

## Rollback do banco
Migrações são só aditivas. Para desfazer algo, crie **uma nova migração** que reverta a mudança (nunca edite ou apague uma já aplicada) e faça o merge.

## O que não roda na Vercel
`routes.ts` com SQLite (catálogo do modo demonstração e API legada). Em produção, tudo é gravado no Supabase.
