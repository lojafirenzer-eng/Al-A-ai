# Mansory Intelligence — primeira entrega: captura por tela (design)

Data: 2026-11-27 · Status: aguardando aprovação

## Intenção
Provar um único fluxo de ponta a ponta, sem API oficial do TikTok:
**AdsPower → Seller Center → print → Claude → Supabase → Mansory.**
O admin escolhe uma loja, o agente local abre o perfil do AdsPower ligado a ela, tira o print de uma
página do Seller Center, o Claude interpreta o print e o resultado aparece no painel, guardado com
evidência. Só depois de esse fluxo funcionar bem numa loja replicamos para outras lojas e módulos.

## Objetivos (esta entrega)
1. Várias lojas por seller (já suportado pela tabela `stores`; o painel passa a listar e escolher).
2. Ligar cada loja a um perfil do AdsPower (feito pelo admin).
3. Agente local (o atual "agente do painel", ampliado) abre o perfil pela API local do AdsPower.
4. Print de uma página de teste do Seller Center (lista de produtos).
5. Claude extrai o conteúdo do print em formato estruturado.
6. O resultado aparece no painel (aba Cérebro) com o print ao lado.
7. Cada captura fica registrada no Supabase, com o print como evidência de acesso restrito.

## Fora desta entrega
Pedidos, afiliados/GMV, campanhas, amostras, cupons; paginação completa; gravação dos produtos no
catálogo; telas para seller e creator; sincronização automática.

## Anti-objetivos (o que tornaria isso um fracasso mesmo funcionando)
- Qualquer ação que altere algo no Seller Center (clicar em salvar/publicar/aprovar, preencher formulário).
  A trava de rede atual (`decidir`, modo leitura) continua ativa nas páginas abertas pelo agente.
- Contornar CAPTCHA, verificação em duas etapas ou bloqueios; mexer na impressão digital/proxy dos perfis.
- Guardar senha, cookie ou sessão do TikTok fora do AdsPower.
- Extrair dados pessoais de clientes (nome, endereço, telefone de compradores).
- Mostrar como dado confirmado algo que o Claude marcou como duvidoso, ou uma tela parcial como relatório completo.
- Chave da Anthropic no navegador ou no agente local.

## Abordagens consideradas
| Abordagem | Troca | Decisão |
|---|---|---|
| **A. Claude (visão) interpreta o print**, chamado pelo backend na Vercel | Mais preciso para tabelas; custo por imagem; precisa de `ANTHROPIC_API_KEY` | **Escolhida pelo usuário** |
| B. Gemini (chave já existe) | Sem configuração nova; um pouco menos preciso em tabelas | Descartada |
| C. Só OCR local | Custo zero; frágil a mudanças de tela | Descartada |
| API oficial TikTok Shop | Dados estruturados e estáveis | Descartada por decisão de negócio (2026-11-27) |

## Como funciona (fluxo)
1. **Admin** (aba Cérebro) escolhe a loja e clica em "Capturar página de produtos".
2. **Painel → agente local** (`127.0.0.1:47321`, código de pareamento, origens fixas):
   `POST /captura { perfil, pagina: "produtos" }`. `pagina` é uma lista fixa (nunca URL).
3. **Agente → AdsPower** (`http://local.adspower.net:50325`, porta configurável só para endereço local;
   chave opcional `ADSPOWER_API_KEY` no `.env` do agente): abre o perfil, recebe `ws.puppeteer`, conecta com
   `puppeteer-core`, aplica a trava de leitura, abre a página fixa do Seller Center
   (`https://seller-br.tiktok.com/...`, caminho exato confirmado no primeiro teste).
4. Se cair em tela de login/verificação: para e devolve `sessao: "precisa_login"` (o operador resolve no AdsPower).
5. **Print**: JPEG da área visível (~1440px de largura, qualidade ~75) + texto visível da página (até 20 KB)
   para ajudar a precisão. O agente devolve `{ imagem, texto, endereco (sem parâmetros), titulo, capturadoEm }`.
   Não fecha perfis que ele não abriu.
6. **Painel** guarda o print no Storage privado `intelligence-evidence/<loja>/<captura>.jpg` (só admin).
7. **Painel → backend** `POST /api/intelligence/extract` (`authedFetch`; exige admin; limite de uso; corpo ≤ 3 MB).
   O backend chama a API do Claude (`ANTHROPIC_MODEL`, padrão Sonnet) com o print + texto e um esquema de
   saída fixo. Devolve o JSON validado + tokens usados. Nada é gravado pelo backend.
8. **Painel** grava a captura em `intelligence_captures` e mostra: print, loja visível vs. loja escolhida,
   tabelas/indicadores extraídos, campos duvidosos e confiança.
9. **Prints repetidos**: se o hash do print for igual ao da última captura da mesma loja/página, não chama o Claude de novo.

### Saída esperada do Claude (esquema validado no backend)
`loja_visivel`, `pagina_detectada`, `periodo_visivel`, `tabelas[{titulo, colunas[], linhas[][]}]`,
`indicadores[{nome, valor, unidade}]`, `paginacao{atual, total, ha_mais}`, `campos_duvidosos[]`,
`confianca` (0–1), `observacoes`. Instrução explícita: não inventar, marcar dúvida, omitir dados pessoais.

## Banco (migração nova, aditiva)
- `store_browser_profiles` — `store_id` (PK, FK stores), `adspower_profile_id` (texto curto validado),
  `profile_label`, `linked_by`, `linked_at`. RLS: só admin.
- `intelligence_captures` — `id`, `store_id`, `adspower_profile_id`, `page` (lista fixa), `captured_at`,
  `operator_id`, `evidence_path`, `image_sha256`, `visible_store_name`, `store_matches`, `status`
  (`ok` | `precisa_login` | `erro` | `loja_divergente`), `confidence`, `extracted` (jsonb), `doubtful_fields`,
  `model`, `input_tokens`, `output_tokens`, `error`. Imutável depois de criada (trigger). RLS: só admin.
- Storage `intelligence-evidence` privado; políticas só admin.
- Testes pgTAP: não-admin não lê nem grava; captura não pode ser alterada.

## Painel (aba Cérebro)
Nova seção **"Lojas e captura"**: lista de lojas → perfil AdsPower ligado (escolhido da lista que o agente
traz do AdsPower) → botão de captura → resultado (print + dados) → histórico das capturas e consumo de tokens.

## Configuração necessária
- `ANTHROPIC_API_KEY` na Vercel (o usuário cria; nunca no navegador nem no Git). Opcional: `ANTHROPIC_MODEL`.
- AdsPower aberto no PC do operador, com Local API ativa; perfis já logados no Seller Center.
- Agente local atualizado (mesmo pacote `tools/leitor-seller`).

## Testes
- Agente: comando `/captura` só aceita páginas da lista; perfil com formato válido; endereço do AdsPower só local.
- Backend: exige admin; rejeita imagem grande/formato errado; normaliza/valida a saída do Claude (teste com respostas falsas).
- Banco: pgTAP de RLS e imutabilidade.
- Manual: uma loja real, uma captura, conferida a olho contra a tela.

## Decisões tomadas por mim (podem ser corrigidas)
- Página de teste: **lista de produtos**.
- Quem orquestra é o painel no navegador do admin (agente e backend ficam simples e sem segredos de banco).
- Modelo padrão: Sonnet (equilíbrio precisão/custo), trocável por variável.
- Custo: registrado por captura (tokens), sem estimativa prometida.
- Ações de escrita no Seller Center ficam para uma decisão separada, depois desta entrega.
