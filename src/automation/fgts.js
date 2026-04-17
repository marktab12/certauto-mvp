const { chromium } = require('playwright');
const path = require('path');

const URL_FGTS = 'https://conectividade.caixa.gov.br/emissao-crf';

/**
 * Emite o CRF/FGTS para um CNPJ.
 * Retorna o caminho do PDF baixado ou lança erro.
 *
 * @param {string} cnpj     CNPJ limpo (apenas números)
 * @param {string} pdfDir   Diretório onde salvar o PDF
 * @returns {Promise<string>} caminho absoluto do PDF
 */
async function emitirFGTS(cnpj, pdfDir) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({
    acceptDownloads: true,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122 Safari/537.36',
  });

  const page = await context.newPage();

  try {
    await page.goto(URL_FGTS, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Preenche CNPJ
    await page.waitForSelector('input[name="cnpj"], input[id*="cnpj"], input[placeholder*="CNPJ"]', { timeout: 15000 });
    const inputCnpj = page.locator('input[name="cnpj"], input[id*="cnpj"], input[placeholder*="CNPJ"]').first();
    await inputCnpj.fill(cnpj);

    // Clica em emitir / consultar
    await page.locator('button[type="submit"], input[type="submit"], button:has-text("Emitir"), button:has-text("Consultar")').first().click();

    // Aguarda resultado ou CAPTCHA
    await page.waitForTimeout(3000);

    const hasCaptcha = await page.locator('iframe[src*="recaptcha"], .g-recaptcha').count() > 0;
    if (hasCaptcha) throw new Error('CAPTCHA_REQUIRED');

    // Tenta encontrar botão de download do PDF
    const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
    const pdfBtn = page.locator('a:has-text("PDF"), button:has-text("PDF"), a[href$=".pdf"]').first();
    await pdfBtn.click();

    const download = await downloadPromise;
    const filename = `fgts_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await download.saveAs(filePath);

    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirFGTS };
