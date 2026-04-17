const { chromium } = require('playwright');
const path = require('path');

const URL_INSS = 'https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/PJ/Emitir';

async function emitirINSS(cnpj, pdfDir) {
  // INSS é emitido pelo mesmo portal da RFB (CND Federal inclui débitos previdenciários)
  // Para certidão específica de contribuições previdenciárias:
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();

  try {
    await page.goto(URL_INSS, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('#NI, input[name="NI"]', { timeout: 15000 });
    await page.fill('#NI, input[name="NI"]', cnpj);

    if (await page.locator('iframe[src*="recaptcha"]').count() > 0) throw new Error('CAPTCHA_REQUIRED');

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}),
      page.click('input[type="image"], button[type="submit"]'),
    ]);

    const filename = `inss_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await page.pdf({ path: filePath, format: 'A4', printBackground: true });
    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirINSS };
