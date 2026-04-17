const { chromium } = require('playwright');
const path = require('path');

// Portais ISS/CND municipal por cidade
const MUNICIPIOS = {
  'SAO_PAULO':      'https://nota.prefeitura.sp.gov.br/web/guest/certidao',
  'RIO_DE_JANEIRO': 'https://cariocadigital.rio.rj.gov.br/certidao/',
  'BELO_HORIZONTE': 'https://bhiss.pbh.gov.br/certidao/',
  'CURITIBA':       'https://tax4b.curitiba.pr.gov.br/certidao/',
  default:          'https://www.prefeitura.gov.br/certidao/',
};

async function emitirCNDMunicipal(cnpj, pdfDir, municipio = 'SAO_PAULO') {
  const url = MUNICIPIOS[municipio] || MUNICIPIOS.default;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('input[name*="cnpj"], input[id*="cnpj"]', { timeout: 15000 });
    await page.fill('input[name*="cnpj"], input[id*="cnpj"]', cnpj);

    if (await page.locator('iframe[src*="recaptcha"]').count() > 0) throw new Error('CAPTCHA_REQUIRED');

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}),
      page.click('button[type="submit"], input[type="submit"]'),
    ]);

    const filename = `cnd_municipal_${municipio}_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await page.pdf({ path: filePath, format: 'A4', printBackground: true });
    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirCNDMunicipal };
