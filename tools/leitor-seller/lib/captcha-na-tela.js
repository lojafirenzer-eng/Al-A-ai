'use strict';
/**
 * CAPTCHA NA TELA: quando o Seller pede captcha, a janela vem para a FRENTE (sai de minimizada) e a
 * ferramenta ESPERA você resolver, olhando a página a cada 5 s. A ferramenta NUNCA mexe no captcha.
 *  - resolvido → segue a leitura (e devolve a janela ao estado de antes);
 *  - ninguém resolveu no prazo → para sem tocar em nada.
 */

const ESPERA_PADRAO_MS = 8 * 60_000;

/** Traz a janela da página para a frente (tira de minimizada). Devolve o estado anterior. Nunca falha. */
async function mostrarJanela(page) {
  let anterior = null;
  try {
    const cdp = await page.target().createCDPSession();
    const { windowId, bounds } = await cdp.send('Browser.getWindowForTarget');
    anterior = { windowId, estado: bounds && bounds.windowState, cdp };
    if (bounds && bounds.windowState !== 'normal') await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
  } catch { /* sem CDP de janela: segue só com o bringToFront */ }
  try { await page.bringToFront(); } catch { /* ok */ }
  return anterior;
}

async function devolverJanela(anterior) {
  if (!anterior || !anterior.cdp) return;
  try {
    if (anterior.estado === 'minimized') await anterior.cdp.send('Browser.setWindowBounds', { windowId: anterior.windowId, bounds: { windowState: 'minimized' } });
  } catch { /* ok */ }
  try { await anterior.cdp.detach(); } catch { /* ok */ }
}

/** Mostra o captcha e espera alguém resolver. true = resolvido; false = prazo acabou. */
async function esperarResolver(page, { temCaptcha, onde = 'navegador', esperaMs = ESPERA_PADRAO_MS, passoMs = 5000, log = m => console.log(`[captcha] ${m}`) } = {}) {
  const desde = Date.now();
  log(`${onde}: captcha na tela — resolva na janela (espero até ${Math.round(esperaMs / 60000)} min)`);
  const anterior = await mostrarJanela(page);
  try {
    while (Date.now() - desde < esperaMs) {
      await new Promise(r => setTimeout(r, passoMs));
      let ainda = true;
      try { ainda = await temCaptcha(page); } catch { ainda = true; }
      if (!ainda) {
        log(`${onde}: captcha resolvido — seguindo`);
        await new Promise(r => setTimeout(r, 4000));
        return true;
      }
    }
    log(`${onde}: ninguém resolveu o captcha — parando sem tocar`);
    return false;
  } finally {
    await devolverJanela(anterior);
  }
}

module.exports = { esperarResolver, ESPERA_PADRAO_MS };
