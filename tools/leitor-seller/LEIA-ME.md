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
