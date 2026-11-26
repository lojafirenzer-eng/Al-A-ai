# Publicação

## Regras do Firestore (manual, obrigatório após mudanças em `firestore.rules`)
1. Acesse https://console.firebase.google.com → projeto `gen-lang-client-0210127410`.
2. Firestore Database → selecione o banco `ai-studio-aicreatorrewards-904bd291-…` → aba **Regras**.
3. Cole o conteúdo de `firestore.rules` → **Publicar**.
4. Valide: logado como seller, tente mudar a taxa de uma loja (o campo deve estar bloqueado); no painel admin, mude plano e taxa e confira o registro em `adminAuditLogs`.
5. Erro `PERMISSION_DENIED` depois de publicar? Abra o console do navegador: o app registra a operação e o caminho (`Firestore Error: ...`).

## Frontend (Vercel)
`npm run build` gera `dist/`. Os endpoints `/api/*` ainda dependem do servidor Express (ver P0-6 em `docs/AUDIT.md`).
