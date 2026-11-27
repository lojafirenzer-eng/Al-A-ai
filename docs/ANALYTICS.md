# Analytics da Mansory

Tracking próprio no Supabase (Postgres), sem ferramentas de terceiros. Código em `src/lib/analytics.ts`; tabelas `user_activity` e `analytics_events`, RLS, limites e funções de agregação em `supabase/migrations/20261127000000_initial_schema.sql`.

## Princípios
- Só usuários **logados** e fora do **Modo Teste** são contados.
- **Sem PII:** nenhum nome, e-mail, telefone ou texto livre. Só `uid`, ID de sessão aleatório (por aba, `sessionStorage`), nome do evento e identificadores técnicos (`page`, `entityType`, `entityId`, apenas `[a-zA-Z0-9_-]`).
- **Gravação única:** o cliente cria e nunca altera; só o admin lê.
- **Retenção:** eventos com mais de 180 dias são apagados por um job diário do `pg_cron` (na migração inicial).
- **Anti-abuso:** nomes de evento em lista fechada; deduplicação no cliente de 30 s por evento/entidade; teto de 200 eventos por sessão; um único `session_started` por sessão (índice único no banco); `touch_user_activity()` conta no máximo 1 nova sessão a cada 5 minutos; teto de 60 eventos/min por usuário (trigger).
- Falhas de gravação são ignoradas: analytics nunca quebra o produto.

## Tabelas
| Tabela | Colunas | Uso |
|---|---|---|
| `user_activity` | `user_id`, `first_seen_at`, `last_seen_at`, `sessions_count`, `last_surface` | DAU/WAU/MAU, novos usuários, quem não voltou. Uma linha por usuário |
| `analytics_events` | `user_id`, `session_id`, `name`, `surface`, `page`, `entity_type`, `entity_id`, `created_at` | Funis e uso de funcionalidades |

## Eventos implementados
| Evento | Quando | Contexto |
|---|---|---|
| `session_started` | Primeira carga logada da aba | `surface` |
| `login_success` | Login concluído (Google ou e-mail/senha) | — |
| `logout` | Antes de sair | — |
| `dashboard_viewed` | Abrir ou trocar de painel (creator/seller/admin) | `page` = painel |
| `video_submitted` | Envio de vídeo aceito | `entityType=product`, `entityId` |
| `product_viewed` | Creator abre os roteiros de um produto (Lojas & produtos) | `entityType=product`, `entityId` |
| `search_performed` | Busca de produtos (1,2 s após parar de digitar, ≥ 2 caracteres). **O texto buscado não é gravado** | `page` |
| `filter_applied` | Filtro de categoria ou de loja | `entityType=category\|store`, `entityId` |
| `tiktok_link_clicked` | Creator abre a loja no TikTok Shop | `entityType=store`, `entityId` |

Já liberados no banco, mas ainda sem disparo (falta a ação na interface): `video_link_clicked`, `script_copied`. Para adicionar um evento novo, mude **juntos** `ANALYTICS_EVENTS` (`analytics.ts`), o `check` da coluna `name` de `analytics_events` (nova migração) e esta tabela.

## Definições das métricas (painel Admin → Visão geral)
| Métrica | Definição exata |
|---|---|
| DAU | Usuários com `last_seen_at` ≥ 00:00 de hoje (fuso de São Paulo) |
| WAU / MAU | Usuários com `last_seen_at` nos últimos 7 / 30 dias (janela móvel) |
| Usuários rastreados | Total de `user_activity`: quem acessou logado **desde a implantação** do tracking (não é o total de cadastros antigos) |
| Novos em 7/30 dias | `first_seen_at` na janela: primeiro acesso rastreado, aproximação de cadastro |
| Só 1 sessão | `sessions_count = 1`: entrou uma vez e não voltou (inclui quem entrou hoje) |
| Inativos há +30 dias | Rastreados − MAU |

"Sessão" aqui = aba aberta com o usuário logado, com no mínimo 5 minutos entre sessões contadas. Não confunda com visualizações de página nem com vendas.

## Admin → Inteligência
- **Jornada do creator:** perfis cadastrados → aprovados → com ≥ 1 vídeo enviado → com ≥ 1 vídeo aprovado. Vem dos registros reais de `creators` e `video_submissions` (todo o histórico), não de eventos.
- **Uso das funcionalidades:** usuários distintos por evento no período, sobre a base de quem abriu a plataforma (`session_started`). Mostra também o que **ninguém usou**.
- **Produtos com mais interesse:** creators distintos com `product_viewed` por produto (e total de aberturas).
- **Lojas mais acessadas:** creators distintos com `tiktok_link_clicked` por loja.
- Leitura sob demanda dos eventos mais recentes do período, com teto de 3.000 eventos por atualização (linhas lidas do banco). Se o teto for atingido, o painel avisa. Acima disso, o próximo passo é uma agregação diária no servidor.
- Interesse ≠ venda: cliques não são conversões.

## Custos (estimativa)
- Por usuário/sessão: 1 chamada a `touch_user_activity()` + 1–3 gravações de eventos.
- Painel admin: as métricas vêm prontas de `admin_usage_metrics()` (1 chamada, contagens no banco), sob demanda.
- Com 10.000 usuários ativos/mês e ~10 sessões cada: ~300 mil gravações/mês, folgado para o Postgres do Supabase (índices por data). Revise se passar de 100 mil usuários (agregações diárias via `pg_cron`).

## Configuração
Nada manual: as tabelas, a retenção e as funções vêm das migrações, aplicadas pelo workflow `Deploy` (ver `docs/DEPLOYMENT.md`) ou rodando `supabase/schema.sql` no SQL Editor.
