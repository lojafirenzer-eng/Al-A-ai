# Leitor do Seller — TikTok Shop

Abre o painel do Seller (seller-br.tiktok.com) num Chrome separado, no seu próprio PC, e guarda os
números: vendas e views por vídeo, funil (impressões, cliques, CTR, conversão), totais da loja,
produtos que mais vendem e criativos dos anúncios GMV Max.

**Só lê.** Nunca clica em nada no Seller e bloqueia qualquer pedido que altere a loja.
Não guarda nome, telefone, endereço ou e-mail de cliente. Tudo fica na pasta `dados/` deste PC.

## Precisa ter
- **Node.js** (versão LTS): https://nodejs.org
- **Google Chrome** instalado

## Como usar
1. `0 - Instalar.bat`: só na primeira vez.
2. `1 - Fazer login.bat`: abre o Chrome. Entre no Seller, resolva o captcha se pedir, abra
   *Análise de dados › Vídeos* e **feche a janela**. O login fica guardado.
3. `2 - Ler dados.bat`: lê tudo (uns minutos, janela minimizada). Se aparecer captcha, a janela
   vem para a frente e espera você resolver.
4. As planilhas saem na pasta `planilhas/` (abrem no Excel).

Para ler todo dia sozinho, agende o `2 - Ler dados.bat` no Agendador de Tarefas do Windows.

## Para usar dentro de outra ferramenta (Node.js)
```js
const seller = require('./lib/seller');
await seller.abrirLogin();   // termina quando a janela é fechada
await seller.lerVendas();    // { videos, anuncios, duracaoS } ou { erro }
const dados = seller.lerTudo();
```

## Arquivos em `dados/`
| arquivo | o que tem |
|---|---|
| vendas.json | vendas/pedidos por vídeo (28 dias) |
| vendas-7d.json | o mesmo, 7 dias |
| vendas-diarias.json | quanto cada vídeo vendeu por dia |
| funil.json / funil-7d.json | views, impressões, cliques, CTR, conversão por vídeo |
| loja.json | totais da loja por período |
| produtos.json | produtos mais vendidos (7 dias) |
| anuncios.json | criativos dos anúncios GMV Max (custo, ROI, vendas) |
| formato.json / amostras.json | formato das respostas do Seller (para mapear campos novos) |
| acessos.log | cada página aberta e cada pedido bloqueado |
| navegador/ | o login do Chrome — **não mande essa pasta pra ninguém** |

## Enviar para a Mansory
1. Depois de ler (`2 - Ler dados.bat`), o arquivo `planilhas/mansory-videos.json` é gerado sozinho
   (ou rode `4 - Exportar para a Mansory.bat`).
2. Na Mansory, abra **Importar dados do Seller** (`https://al-a-ai.vercel.app/?importar-seller=1`), entre
   com a conta dona da loja, escolha a loja e o arquivo, e clique em **Importar**.
3. Reimportar o mesmo arquivo não duplica números. O arquivo só tem números por vídeo: nada de login,
   cookie ou dado de cliente (a pasta `dados/navegador` nunca sai do seu PC).

Formato do arquivo: `mansory.seller-video-metrics.v1` (ver `lib/exportar.js`).

## Comandar pelo painel admin (agente)
1. Dê dois cliques em `5 - Ligar agente do painel.bat` e **deixe a janela aberta**.
2. O agente abre sozinho o painel da Mansory no navegador, já conectado (o código vai no fim do endereço, depois do `#`, que não sai do seu navegador). Se não abrir: copie o **código de pareamento** da janela e
3. no painel admin da Mansory (`/admin`) → **Cérebro (Leitor do Seller)** → cole o código → **Conectar**
   (use o Chrome ou o Edge deste mesmo computador; se o navegador perguntar se o site pode acessar
   dispositivos da rede local, clique em **Permitir**).
4. Pelo painel: **Login no Seller**, **Ler agora**, **Leitura rápida**, **Leitura diária às HH:MM**,
   **Enviar última leitura** para o banco e o **registro** de tudo que o leitor fez.

Segurança do agente: escuta só em `127.0.0.1` (nada fora deste PC alcança), exige o código de
pareamento em toda chamada, só aceita chamadas do site da Mansory e só tem comandos fixos (não abre
endereços arbitrários, não clica, não roda programas). O código fica em `dados/agente.json`; para trocá-lo,
apague esse arquivo e ligue o agente de novo.

## Capturar lojas pelo AdsPower (Mansory Intelligence)
O agente também abre perfis do **AdsPower** e tira o print de uma página fixa do Seller Center (hoje: lista de produtos). O print vai para o painel admin, que pede ao Claude (no servidor da Mansory) para ler os dados.

1. No AdsPower: **Configurações → Local API** → confirme que está ativa e anote o endereço (padrão `http://local.adspower.net:50325`).
2. Se o endereço ou a porta forem diferentes, ou se o AdsPower pedir chave de API, crie um arquivo `.env` nesta pasta com:
   ```
   ADSPOWER_URL=http://local.adspower.net:50325
   ADSPOWER_API_KEY=sua-chave-do-adspower
   ```
   Esse arquivo fica só no seu computador (não vai para o Git nem para a Mansory).
3. Entre na loja do Seller Center dentro de cada perfil do AdsPower (o agente não faz login nem resolve verificação).
4. Ligue o agente (`5 - Ligar agente do painel.bat`) e use a aba **Cérebro → Lojas e captura** no painel.

Segurança: só endereço local do AdsPower; só páginas da lista fixa; a trava de leitura bloqueia qualquer alteração; o agente abre uma aba nova e a fecha, sem fechar o perfil.

## Publicar campanhas e cupons (Mansory Intelligence, entrega 2)
Com o agente ligado, o admin pode levar uma campanha ou cupom da Mansory para o Seller Center da loja:
o Claude olha a tela e indica cada clique/digitação; o agente executa numa aba nova do perfil do AdsPower.

- **Nada é criado no TikTok antes da aprovação do admin**: até lá a trava de rede bloqueia qualquer alteração.
- Ao aprovar, a trava abre por **90 segundos** e no máximo **5 alterações**, só no Seller Center/Affiliate Center.
- Se aparecer login, CAPTCHA ou verificação, o robô para e pede uma pessoa. Ele não resolve nada disso.
- Só funciona em lojas cujo dono deu o aceite na Mansory (aba de cadastro da loja no painel do seller → "Publicação pela Mansory").
- Atenção: automatizar ações no Seller Center pode contrariar os termos do TikTok e gerar bloqueio da loja. Leia os termos do vendedor (Seller Center → Academy/Políticas) antes de ligar.
- Teste de ponta a ponta sem tocar o TikTok (Chrome real, páginas locais no lugar do Seller Center): `node teste-e2e.js`.

### Checklist do primeiro teste real
1. Migração `20261127060000` aplicada (merge do PR → workflow Deploy).
2. `ANTHROPIC_API_KEY` configurada na Vercel (só servidor).
3. Agente atualizado e ligado neste PC; AdsPower com a API local ligada; perfil da loja logado no Seller Center.
4. Dono da loja deu o aceite (painel do seller → "Publicação pela Mansory").
5. Campanha ou cupom de teste cadastrado pelo dono da loja (algo que ele aceite ver publicado de verdade).
6. Admin acompanha: preencher → conferir o print e os "dados enviados" → aprovar → conferir a confirmação na tela e no Seller Center.
