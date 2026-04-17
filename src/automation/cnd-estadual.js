const { chromium } = require('playwright');
const path = require('path');

// URLs por estado (expandir conforme necessário)
const URLS = {
  SP: 'https://www.fazenda.sp.gov.br/certidao/',
  RJ: 'https://www.fazenda.rj.gov.br/certidao/',
  MG: 'https://www.fazenda.mg.gov.br/certidao/',
  RS: 'https://www.sefaz.rs.gov.br/certidao/',
  default: 'https://www.sefaz.gov.br/certidao/',
};

async function emitirCNDEstadual(cnpj, pdfDir, estado = 'SP') {
  const url = URLS[estado] || URLS.default;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('input[name*="cnpj"], input[id*="cnpj"], input[placeholder*="CNPJ"]', { timeout: 15000 });
    await page.fill('input[name*="cnpj"], input[id*="cnpj"]', cnpj);

    if (await page.locator('iframe[src*="recaptcha"]').count() > 0) throw new Error('CAPTCHA_REQUIRED');

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}),
      page.click('button[type="submit"], input[type="submit"]'),
    ]);

    const filename = `cnd_estadual_${estado}_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await page.pdf({ path: filePath, format: 'A4', printBackground: true });
    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirCNDEstadual };
