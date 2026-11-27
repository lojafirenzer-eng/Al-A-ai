# Analytics da Mansory

Tracking próprio no Firestore, sem ferramentas de terceiros. Código em `src/lib/analytics.ts`; regras em `firestore.rules` (seção *PRODUCT ANALYTICS*).

## Princípios
- Só usuários **logados** e fora do **Modo Teste** são contados.
- **Sem PII:** nenhum nome, e-mail, telefone ou texto livre. Só `uid`, ID de sessão aleatório (por aba, `sessionStorage`), nome do evento e identificadores técnicos (`page`, `entityType`, `entityId`, apenas `[a-zA-Z0-9_-]`).
- **Gravação única:** o cliente cria e nunca altera; só o admin lê.
- **Retenção:** eventos levam `expireAt` = criação + 180 dias. Ative a política de TTL (ver abaixo).
- **Anti-abuso:** nomes de evento em lista fechada; deduplicação no cliente de 30 s por evento/entidade; teto de 200 eventos por sessão; `session_started` com ID determinístico (o banco recusa duplicatas); `userActivity` aceita no máximo 1 nova sessão a cada 5 minutos.
- Falhas de gravação são ignoradas: analytics nunca quebra o produto.

## Coleções
| Coleção | Documento | Uso |
|---|---|---|
| `userActivity/{uid}` | `firstSeenAt`, `lastSeenAt`, `sessionsCount`, `lastSurface` | DAU/WAU/MAU, novos usuários, quem não voltou. Um documento por usuário → contagens baratas (`count()`) |
| `analyticsEvents/{id}` | `uid`, `sessionId`, `name`, `surface`, `page?`, `entityType?`, `entityId?`, `createdAt`, `expireAt` | Funis e uso de funcionalidades |

## Eventos implementados
| Evento | Quando | Contexto |
|---|---|---|
| `session_started` | Primeira carga logada da aba | `surface` |
| `login_success` | Login Google concluído | — |
| `logout` | Antes de sair | — |
| `dashboard_viewed` | Abrir ou trocar de painel (creator/seller/admin) | `page` = painel |
| `video_submitted` | Envio de vídeo aceito | `entityType=product`, `entityId` |
| `product_viewed` | Creator abre os roteiros de um produto (Lojas & produtos) | `entityType=product`, `entityId` |
| `search_performed` | Busca de produtos (1,2 s após parar de digitar, ≥ 2 caracteres). **O texto buscado não é gravado** | `page` |
| `filter_applied` | Filtro de categoria ou de loja | `entityType=category\|store`, `entityId` |
| `tiktok_link_clicked` | Creator abre a loja no TikTok Shop | `entityType=store`, `entityId` |

Já liberados nas regras, mas ainda sem disparo (falta a ação na interface): `video_link_clicked`, `script_copied`. Para adicionar um evento novo, mude **juntos** `ANALYTICS_EVENTS` (`analytics.ts`), `isAnalyticsEventName()` (regras) e esta tabela.

## Definições das métricas (painel Admin → Visão geral)
| Métrica | Definição exata |
|---|---|
| DAU | Usuários com `lastSeenAt` ≥ 00:00 de hoje (fuso do navegador do admin) |
| WAU / MAU | Usuários com `lastSeenAt` nos últimos 7 / 30 dias (janela móvel) |
| Usuários rastreados | Total de `userActivity`: quem acessou logado **desde a implantação** do tracking (não é o total de cadastros antigos) |
| Novos em 7/30 dias | `firstSeenAt` na janela: primeiro acesso rastreado, aproximação de cadastro |
| Só 1 sessão | `sessionsCount == 1`: entrou uma vez e não voltou (inclui quem entrou hoje) |
| Inativos há +30 dias | Rastreados − MAU |

"Sessão" aqui = aba aberta com o usuário logado, com no mínimo 5 minutos entre sessões contadas. Não confunda com visualizações de página nem com vendas.

## Admin → Inteligência
- **Jornada do creator:** perfis cadastrados → aprovados → com ≥ 1 vídeo enviado → com ≥ 1 vídeo aprovado. Vem dos registros reais de `creators` e `videoSubmissions` (todo o histórico), não de eventos.
- **Uso das funcionalidades:** usuários distintos por evento no período, sobre a base de quem abriu a plataforma (`session_started`). Mostra também o que **ninguém usou**.
- **Produtos com mais interesse:** creators distintos com `product_viewed` por produto (e total de aberturas).
- **Lojas mais acessadas:** creators distintos com `tiktok_link_clicked` por loja.
- Leitura sob demanda dos eventos mais recentes do período, com teto de 3.000 eventos por atualização (cada evento lido = 1 leitura do Firestore). Se o teto for atingido, o painel avisa. Acima disso, o próximo passo é uma agregação diária no servidor.
- Interesse ≠ venda: cliques não são conversões.

## Custos (estimativa)
- Por usuário/sessão: 1 leitura + 1 gravação em `userActivity` + 1–3 gravações de eventos.
- Painel admin: cada `count()` cobra 1 leitura a cada 1.000 documentos contados; o painel faz 7 contagens por atualização, sob demanda (sem listener em tempo real).
- Com 10.000 usuários ativos/mês e ~10 sessões cada: ~300 mil gravações/mês, dentro de custos baixos do Firestore. Revise se passar de 100 mil usuários (agregações diárias via função agendada).

## Configuração manual (uma vez)
1. Publicar `firestore.rules` (ver `docs/DEPLOYMENT.md`).
2. TTL: Firebase console → Firestore → **TTL** (ou Google Cloud console → Firestore → Time-to-live) → criar política na coleção `analyticsEvents`, campo `expireAt`.
3. Validar: entre logado como creator, depois abra o painel admin → **Uso real da plataforma** deve mostrar DAU ≥ 1.
