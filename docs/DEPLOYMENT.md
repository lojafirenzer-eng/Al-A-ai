# Publicação

## Regras do Firestore (manual, obrigatório após mudanças em `firestore.rules`)
1. Acesse https://console.firebase.google.com → projeto `gen-lang-client-0210127410`.
2. Firestore Database → selecione o banco `ai-studio-aicreatorrewards-904bd291-…` → aba **Regras**.
3. Cole o conteúdo de `firestore.rules` → **Publicar**.
4. Valide: logado como seller, tente mudar a taxa de uma loja (o campo deve estar bloqueado); no painel admin, mude plano e taxa e confira o registro em `adminAuditLogs`.
5. Erro `PERMISSION_DENIED` depois de publicar? Abra o console do navegador: o app registra a operação e o caminho (`Firestore Error: ...`).

## Frontend (Vercel)
`npm run build` gera `dist/`. Os endpoints `/api/*` ainda dependem do servidor Express (ver P0-6 em `docs/AUDIT.md`).

## API na Vercel (`api/index.ts`)
1. Vercel → projeto `al-a-ai` → **Settings → General → Framework Preset**: confirme **Vite** (o `vercel.json` já fixa isso).
2. **Settings → Environment Variables** (Production e Preview):
   - `GEMINI_API_KEY` — chave do Google AI Studio (sem ela, a geração de ângulos responde com aviso).
   - `FIREBASE_PROJECT_ID` = `gen-lang-client-0210127410` (opcional; reforço caso o arquivo de config não seja empacotado).
   - `FIREBASE_ADMIN_EMAILS` = e-mail(s) do admin, separados por vírgula.
   - Opcionais: `TIKTOK_SHOP_APP_KEY`, `TIKTOK_SHOP_APP_SECRET`.
3. Abra o PR: a Vercel cria um **deploy de preview**. Teste nele:
   - `https://<preview>/api/health` → deve responder `{"ok":true}`.
   - Logado, gere um ângulo de produto com IA e cole um link do TikTok Shop no cadastro de loja.
   - Deslogado, `POST /api/gemini/angle` deve responder **401**.
4. Erros: Vercel → Deployments → (deploy) → **Functions / Logs**. `ERR_MODULE_NOT_FOUND` indica import relativo sem `.js` na cadeia de `api/index.ts`.
5. Rollback: Deployments → deploy anterior → **Promote to Production**.

O que **não** roda na Vercel: `routes.ts` com SQLite (catálogo do modo demonstração e API legada). Em produção, lojas e produtos são gravados no Firestore.
