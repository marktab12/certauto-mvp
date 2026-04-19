const { chromium } = require('playwright');
const path = require('path');
const { resolverCaptcha } = require('./captcha');

const URL_IBAMA = 'https://servicos.ibama.gov.br/ctf/publico/areasembargadas/ConsultaPublicaAreasEmbargadas.php';

async function emitirIBAMA(cnpj, pdfDir) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({
    acceptDownloads: true,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  try {
    console.log(`[ibama] Acessando portal para CNPJ ${cnpj}...`);
    await page.goto(URL_IBAMA, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3000);

    // Pega sitekey
    const siteKey = await page.evaluate(() =>
      document.querySelector('.g-recaptcha')?.getAttribute('data-sitekey')
    );

    if (siteKey) {
      console.log(`[ibama] Resolvendo reCAPTCHA (sitekey: ${siteKey})...`);
      const token = await resolverCaptcha(siteKey, URL_IBAMA);
      console.log(`[ibama] Token recebido: ${token.substring(0,30)}...`);

      // Injeta o token e dispara o callback correto
      await page.evaluate(t => {
        // Preenche todos os campos de resposta
        document.querySelectorAll('textarea[name="g-recaptcha-response"]').forEach(el => {
          el.value = t;
          el.innerHTML = t;
        });

        // Encontra e chama o callback do botão
        const btn = document.querySelector('#btnEntrar');
        const recaptchaDiv = document.querySelector('.g-recaptcha');
        const callbackName = recaptchaDiv?.getAttribute('data-callback');
        console.log('callback:', callbackName);

        if (callbackName && window[callbackName]) {
          window[callbackName](t);
        } else if (window.grecaptcha) {
          // Tenta submeter via grecaptcha widget
          try {
            const widgetId = Object.keys(window.___grecaptcha_cfg?.clients || {})[0];
            if (widgetId !== undefined) {
              const clients = window.___grecaptcha_cfg.clients[widgetId];
              const callbackFn = clients?.P?.callback || clients?.l?.callback;
              if (callbackFn) callbackFn(t);
            }
          } catch(e) {}
        }
      }, token);

      // Aguarda a página processar o captcha (navegação ou mudança de estado)
      console.log('[ibama] Aguardando processamento do captcha...');
      await page.waitForTimeout(3000);

      // Verifica se ainda tem o iframe do captcha (se sumiu = captcha aceito)
      const captchaAinda = await page.locator('iframe[src*="recaptcha"]').count();
      console.log(`[ibama] Captcha ainda visível: ${captchaAinda > 0}`);
    }

    // Aguarda a navegação após o captcha ser aceito
    await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(3000);

    console.log(`[ibama] URL após captcha: ${page.url()}`);

    // Preenche CNPJ na pesquisa
    const campoPesquisa = page.locator('input[name*="cpf"], input[name*="cnpj"]').first();
    if (await campoPesquisa.count() > 0) {
      await campoPesquisa.fill(cnpj);
      await page.locator('input[value="Consultar"], button:has-text("Consultar")').first().click();
      await page.waitForTimeout(5000);
    }

    // Preenche campo de emissão da certidão e clica em Emitir
    const campoEmissao = page.locator('input[id*="cpfcnpj"], input[name*="cpfcnpj"]').first();
    if (await campoEmissao.count() > 0) {
      await campoEmissao.fill(cnpj);
    }

    const btnEmitir = page.locator('input[value*="Emitir"], button:has-text("Emitir")').first();
    if (await btnEmitir.count() > 0) {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 30000 }).catch(() => null),
        btnEmitir.click(),
      ]);
      if (download) {
        const filename = `ibama_${cnpj}_${Date.now()}.pdf`;
        const filePath = path.join(pdfDir, filename);
        await download.saveAs(filePath);
        console.log(`[ibama] ✅ PDF oficial baixado!`);
        return filePath;
      }
    }

    // Salva a página atual como PDF
    await page.waitForTimeout(3000);
    const filename = `ibama_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await page.pdf({ path: filePath, format: 'A4', printBackground: true });
    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirIBAMA };
