# Publicação (deploy automático)

## Como funciona
Tudo é disparado por um **merge na `main`**. Não há passo manual depois da configuração inicial.

| Etapa | Quem faz | Quando |
|---|---|---|
| Testes, build, typecheck e regras no emulador | GitHub Actions `CI` (`.github/workflows/ci.yml`) | Todo push e PR |
| Site + API (`api/index.ts`) | Integração Vercel ↔ GitHub | Push na `main` = produção; push em branch = preview |
| Regras do Firestore + TTL de `analyticsEvents` | GitHub Actions `Deploy` (`.github/workflows/deploy.yml`) | Push na `main` que altere `firestore.rules`, ou manualmente em Actions → Deploy → *Run workflow* |
| Checagem pós-deploy (site, `/api/health`, IA exige login, cabeçalhos) | GitHub Actions `Smoke test` (`.github/workflows/smoke.yml`) | Depois de cada deploy de produção da Vercel |

**Trava de segurança:** o workflow `Deploy` roda de novo os testes das regras no emulador e **não publica nada se algum falhar**.

> O banco da Mansory é um banco **nomeado** (`ai-studio-aicreatorrewards-…`). O console do Firebase só publica regras no banco padrão, por isso a publicação é feita pela CLI, configurada em `firebase.deploy.json`. Não cole as regras no console.

## Acesso ao painel admin
- Link direto: **`https://al-a-ai.vercel.app/admin`** (também funciona em qualquer deploy de preview: `https://<deploy>.vercel.app/admin`).
- **Login só por e-mail e senha** (sem Google). A conta só vira admin se o e-mail estiver na lista de administração (`ADMIN_EMAIL` / `FIREBASE_ADMIN_EMAILS` / `isBootstrapAdmin()`) **e** estiver confirmado. A tela não revela qual é o e-mail do admin.
- **Primeiro acesso:** em `/admin` → "Primeiro acesso" → e-mail de administração + senha (mín. 10 caracteres, letras e números; senhas óbvias como `admin123` são recusadas) → abra o link de confirmação no e-mail → "Já confirmei". Se o e-mail já tiver conta (por ter entrado antes com o Google), use **"Esqueci minha senha"** para definir a senha pelo link do e-mail.
- Requer, uma vez: Firebase console → **Authentication → Sign-in method → E-mail/senha → Ativar**.
- Não existe senha fixa no código. O Firebase limita tentativas erradas automaticamente.

## Configuração inicial (uma vez, ~10 minutos)

### 1. Conta de serviço no Google Cloud
1. Acesse https://console.cloud.google.com/iam-admin/serviceaccounts?project=gen-lang-client-0210127410
2. **Criar conta de serviço** → nome `github-deploy` → **Criar e continuar**.
3. Conceda os papéis abaixo e conclua:
   - **Administrador do Firebase Rules** (`roles/firebaserules.admin`): publicar regras.
   - **Administrador de índices do Cloud Datastore** (`roles/datastore.indexAdmin`): configurar o TTL.
   - **Consumidor do Service Usage** (`roles/serviceusage.serviceUsageConsumer`): exigido pela CLI do Firebase.
4. Abra a conta criada → **Chaves** → **Adicionar chave → Criar nova chave → JSON**. Um arquivo `.json` é baixado.

### 2. Segredo no GitHub
1. https://github.com/lojafirenzer-eng/Al-A-ai/settings/secrets/actions → **New repository secret**.
2. Nome: `FIREBASE_SERVICE_ACCOUNT`. Valor: o conteúdo **inteiro** do arquivo `.json`.
3. Salve e **apague o arquivo `.json` do seu computador**. Nunca o coloque no repositório nem no chat.

Sem esse segredo, o workflow `Deploy` não falha: ele mostra um aviso e não publica.

### 3. (Opcional) Aprovação antes de publicar regras
Settings → Environments → `production` → **Required reviewers**: adicione você. Cada publicação de regras passa a esperar um clique de aprovação.

### 4. Vercel
- **Settings → General → Framework Preset**: Vite (o `vercel.json` já fixa isso).
- **Settings → Environment Variables** (Production e Preview): `GEMINI_API_KEY` ✅ (já configurada), `FIREBASE_ADMIN_EMAILS` com o e-mail do admin e, opcionalmente, `FIREBASE_PROJECT_ID` = `gen-lang-client-0210127410`.
- **Settings → Git**: confirme que a *Production Branch* é `main`.

## Validação
- GitHub → **Actions**: `CI`, `Deploy` e `Smoke test` verdes.
- No `Deploy`, o passo *Publish firestore.rules* mostra `Deploy complete!`.
- Teste rápido no site: logado como seller, a taxa da Mansory aparece travada.

## Quando algo dá errado
| Sintoma | Causa provável | O que fazer |
|---|---|---|
| `Deploy` com aviso "Secret FIREBASE_SERVICE_ACCOUNT ausente" | Segredo não configurado | Passo 2 |
| `Deploy` falha em *Rules tests (gate)* | Uma mudança nas regras quebrou um teste | Corrigir antes; nada foi publicado |
| `Deploy` falha com `PERMISSION_DENIED`/`403` | Falta papel na conta de serviço | Revise os 3 papéis do passo 1 |
| `Smoke test` falha | O deploy de produção quebrou algo | Vercel → Deployments → deploy anterior → **Promote to Production** (rollback em segundos) |
| Erro `ERR_MODULE_NOT_FOUND` nos logs da função | Import relativo sem `.js` em `api/index.ts` ou `publicApi.ts` | Corrigir o import |

## Rollback das regras
Reverta o commit de `firestore.rules` com um novo PR e faça o merge: o workflow publica a versão anterior. Em emergência: Actions → Deploy → *Run workflow* a partir de um commit antigo.

## O que não roda na Vercel
`routes.ts` com SQLite (catálogo do modo demonstração e API legada). Em produção, lojas e produtos são gravados no Firestore.
