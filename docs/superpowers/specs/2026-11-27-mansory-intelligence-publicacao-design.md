# Mansory Intelligence — entrega 2: publicar campanhas e cupons no Seller Center (design)

Data: 2026-11-27 · Status: aguardando aprovação · Depende de: entrega 1 (captura por tela) no ar e testada.

## Intenção
O lojista monta a campanha **na Mansory** (área do lojista): produto, comissão, creators, datas, amostras
e cupom. A Mansory leva essa campanha **para dentro do Seller Center** da loja, pelo perfil do AdsPower,
sem o lojista ou a equipe precisarem preencher o TikTok à mão. O **admin aprova o clique final** de publicar.

## Decisões do usuário
- Sem API oficial do TikTok; acesso pelo AdsPower (entrega 1).
- **Claude conduz a tela** (opção 1): a cada passo o agente manda o print, o Claude responde a próxima ação
  (clicar, digitar, rolar) e o agente executa.
- **Quem aprova a publicação: o admin.**
- A **meta de vídeos não vai para o TikTok**: fica na Mansory e será medida cruzando amostras enviadas ×
  creators que receberam × vídeos postados (link enviado pelo creator na Mansory) — entrega futura.

## Objetivos
1. **Colaboração direcionada com amostras** (primeiro fluxo): a partir de uma campanha de comissão da
   Mansory (produto, % de comissão, creators-alvo, datas) e, se houver, da campanha de amostras do mesmo
   produto (quantidade), criar a colaboração no Affiliate Center da loja.
2. **Cupom do vendedor** (segundo fluxo): a partir de um cupom da Mansory (tipo, valor, compra mínima,
   quantidade, validade, produtos), criar o cupom em Promoções.
3. Fila no painel admin: o que está pronto para levar ao TikTok, o andamento, os prints de cada passo,
   a tela de aprovação e o resultado.
4. Só marcar como criado no TikTok depois de **ver na tela** que foi criado; guardar o link/ID oficial
   quando aparecer e atualizar a campanha da Mansory (`official_link`, `external_id`, status).

## Fora desta entrega
Editar ou cancelar campanhas já publicadas; aprovar/recusar pedidos de amostra; publicar sem admin;
rodar em segundo plano sem ninguém olhando; medir a meta de vídeos.

## Anti-objetivos
- **Publicar sem a aprovação do admin.** Garantido pela trava de rede, não só pela interface (abaixo).
- Contornar CAPTCHA, verificação em duas etapas ou bloqueio; mudar senha, dados bancários, endereço,
  configurações da loja; aceitar termos do TikTok; mexer em qualquer coisa fora do formulário da tarefa.
- Sair do Seller Center (qualquer domínio fora de `seller-br.tiktok.com`/`affiliate*.tiktok.com` encerra a tarefa).
- Operar loja sem o **aceite do lojista** (consentimento registrado, ver Riscos).
- Marcar como criado algo que não foi confirmado na tela.

## Abordagens consideradas
| Abordagem | Troca | Decisão |
|---|---|---|
| **1. Claude conduz a tela** (print → ação → print) | Resiste a mudanças de layout, não precisa mapear telas antes; mais lento e mais caro por campanha | **Escolhida** |
| 2. Roteiro fixo (seletores mapeados) | Rápido e barato; quebra quando o TikTok muda; precisa mapear com loja real | Descartada |
| 3. Misto | Meio-termo | Descartada |

## Como funciona
### Estados da tarefa (`tiktok_publication_jobs.status`)
`na_fila` → `preenchendo` → `aguardando_aprovacao` → `publicando` → `concluida`
ou `recusada` (admin recusou) · `precisa_humano` (login, CAPTCHA, 2FA, tela inesperada) · `falhou`.

### Fase A — preencher (sem poder publicar)
1. Admin abre a fila e clica **"Preparar no TikTok"** numa campanha.
2. Painel → agente local: `POST /execucao/iniciar { perfil, fluxo }`. `fluxo` é uma lista fixa
   (`colaboracao_direcionada`, `cupom_vendedor`); o agente abre a página inicial fixa do fluxo numa aba nova.
3. Laço (máx. **40 passos**, **10 min**):
   - agente devolve o print atual (`POST /execucao/print`);
   - painel → `POST /api/intelligence/act` (só admin) com: objetivo do fluxo, dados da campanha, print,
     resumo dos passos anteriores; o backend chama o Claude e devolve **uma** ação validada:
     `clicar {x,y}`, `digitar {texto}`, `tecla {nome}` (lista fixa: Enter, Tab, Escape, Backspace),
     `rolar {direcao}`, `esperar`, `formulario_pronto`, `precisa_humano {motivo}`, `falhou {motivo}`;
   - painel → agente: `POST /execucao/acao {acao}`; o agente executa e registra.
   - **Durante toda a Fase A a trava de rede fica em modo leitura**: qualquer requisição de alteração é
     bloqueada. Mesmo que o Claude clique em "Enviar" por engano, nada é criado no TikTok.
4. `formulario_pronto` → status `aguardando_aprovacao`; o painel mostra o print final do formulário e um
   resumo do que o Claude diz ter preenchido, lado a lado com os dados da campanha.

### Fase B — aprovar e publicar
5. Admin confere e clica **"Aprovar e publicar"** (ou "Recusar", com motivo).
6. Painel → agente: `POST /execucao/publicar`. O agente libera a trava em modo **publicação**: aceita
   alterações **só** em domínios do Seller Center, **no máximo 5 requisições de alteração**, **por 90 s**;
   depois volta a bloquear sozinho. O Claude indica onde está o botão final (mesmo laço, objetivo "publicar").
7. Verificação: novo print; o Claude responde `publicado_confirmado {id?, link?}` ou `nao_confirmado`.
   Só com `publicado_confirmado` a tarefa vira `concluida` e a campanha da Mansory é atualizada
   (`official_link`, `external_id`, `internal_status`/`external_status_confirmed` de "configurado/confirmado",
   `confirmation_source = 'mansory_agent'`). Caso contrário: `precisa_humano` com o print.

### Segurança do agente (comandos novos)
- Continuam valendo: só `127.0.0.1`, código de pareamento, origens fixas, uma tarefa por vez.
- `fluxo` da lista fixa; ações validadas (coordenadas dentro da janela, texto ≤ 500 caracteres, teclas da lista).
  Nenhum comando recebe URL, caminho de arquivo ou código.
- A aba da tarefa é a única controlada; navegação para fora dos domínios permitidos encerra a tarefa.
- Toda ação e todo pedido bloqueado vão para o registro do agente.

### Backend `POST /api/intelligence/act`
Só admin; limite de uso; corpo ≤ 3 MB. Usa a ferramenta de **uso de computador** do Claude na versão
suportada pelo modelo configurado (o construtor confere na documentação da Anthropic); se não houver,
usa uma ferramenta própria com o mesmo formato de ação. O prompt traz os dados da campanha como
**dados**, as regras (não sair do formulário, não aceitar termos, não mexer em nada além do pedido, parar
em login/CAPTCHA/2FA) e o histórico curto. Guarda tokens por passo.

## Banco (migração nova, aditiva)
- `tiktok_publication_jobs`: `id`, `store_id`, `flow` (lista fixa), `reference_type` (`commission_campaign`|`official_coupon`),
  `reference_id`, `sample_campaign_id` (opcional), `status`, `requested_by`, `approved_by`, `approved_at`,
  `rejection_reason`, `result_external_id`, `result_link`, `error`, `input_tokens`, `output_tokens`,
  `created_at`, `updated_at`. Transições de status validadas por trigger `private.guard_publication_jobs`
  (ex.: `publicando` só a partir de `aguardando_aprovacao` com `approved_by` = admin que aprova).
- `tiktok_publication_steps`: `job_id`, `n`, `action` (jsonb), `evidence_path`, `created_at` (imutável).
- `stores.automation_consent_at` / `automation_consent_by`: só o **dono da loja** pode registrar
  (guard); sem consentimento a tarefa não começa.
- RLS: jobs e passos só admin; o lojista continua vendo o status pela própria campanha.
- Prints dos passos no bucket privado `intelligence-evidence/<loja>/jobs/<job>/<n>.jpg`.

## Interface
- **Admin → Cérebro → "Publicar no TikTok"**: fila (campanhas e cupons em "Aguardando configuração no TikTok"
  de lojas com perfil ligado e consentimento), botão Preparar, andamento passo a passo com prints,
  tela de aprovação (print + resumo + dados da campanha), Aprovar/Recusar, resultado e histórico.
- **Lojista → Configurações da loja**: caixa de consentimento com o aviso de risco (abaixo).

## Riscos (o lojista precisa saber)
Automatizar ações no Seller Center vai contra os termos do TikTok e pode gerar bloqueio ou suspensão da
loja. O texto do aceite diz isso de forma clara; a decisão é do lojista. Mitigações: ritmo humano entre
passos (1–3 s), uma tarefa por vez, sem execução em segundo plano, nada de disfarce/anti-detecção.

## Regra do projeto que muda
`CLAUDE.md` hoje proíbe clique automático no Leitor. Passa a permitir **somente** no executor de
publicação, com: lista fixa de fluxos, trava em modo leitura até a aprovação do admin, janela curta de
publicação e verificação na tela. A captura (entrega 1) continua só leitura.

## Testes
- Agente: fluxos fora da lista recusados; ações inválidas recusadas (coordenada fora, tecla fora da lista,
  texto grande); **na Fase A um POST de alteração é bloqueado**; no modo publicação, a 6ª alteração e
  qualquer alteração após 90 s são bloqueadas; navegação para fora encerra.
- Backend: só admin; ação do Claude fora do formato → recusada; prompt contém as regras.
- Banco (pgTAP): transições inválidas recusadas; aprovação só por admin; consentimento só pelo dono;
  passos imutáveis.
- Manual: uma colaboração real numa loja de teste, do preparo à confirmação.

## Decisões tomadas por mim (podem ser corrigidas)
- Primeiro fluxo: colaboração direcionada com amostras; depois cupom do vendedor.
- Limites: 40 passos, 10 min por tarefa; publicação com até 5 alterações em 90 s.
- Consentimento do lojista obrigatório antes da primeira tarefa da loja.
- O lojista vê o andamento pelo status da própria campanha (sem tela nova para ele nesta entrega).
