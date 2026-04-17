const { chromium } = require('playwright');
const path = require('path');

const URL_IBAMA = 'https://servicos.ibama.gov.br/index.php/consultas/certidao-de-regularidade';

/**
 * Consulta certidão de regularidade / embargos no IBAMA para um CNPJ.
 */
async function emitirIBAMA(cnpj, pdfDir) {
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
    await page.goto(URL_IBAMA, { waitUntil: 'domcontentloaded', timeout: 30000 });

    await page.waitForSelector('input[name*="cnpj"], input[placeholder*="CNPJ"], input[id*="cnpj"]', { timeout: 15000 });
    await page.fill('input[name*="cnpj"], input[placeholder*="CNPJ"], input[id*="cnpj"]', cnpj);

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}),
      page.click('button[type="submit"], input[type="submit"], button:has-text("Consultar")'),
    ]);

    await page.waitForTimeout(2000);

    const filename = `ibama_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await page.pdf({ path: filePath, format: 'A4', printBackground: true });

    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirIBAMA };
