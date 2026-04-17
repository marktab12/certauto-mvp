const { chromium } = require('playwright');
const path = require('path');

const URL_CNDT = 'https://cndt.tst.jus.br/CNDT/visualizarPesquisaEmpregador.do?parametros.tipoPesquisa=1';

/**
 * Emite a CNDT (Certidão Negativa de Débitos Trabalhistas) para um CNPJ.
 */
async function emitirCNDT(cnpj, pdfDir) {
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
    await page.goto(URL_CNDT, { waitUntil: 'domcontentloaded', timeout: 30000 });

    await page.waitForSelector('#parametros\\.nrInscricao, input[name*="nrInscricao"]', { timeout: 15000 });
    await page.fill('#parametros\\.nrInscricao, input[name*="nrInscricao"]', cnpj);

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}),
      page.click('input[type="image"], button[type="submit"], input[type="submit"]'),
    ]);

    const erroEl = await page.locator('.erroMsg, .mensagem-erro').count();
    if (erroEl > 0) {
      const msg = await page.locator('.erroMsg, .mensagem-erro').textContent();
      throw new Error(msg.trim());
    }

    // Emite o PDF via print/impressão da página
    const filename = `cndt_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await page.pdf({ path: filePath, format: 'A4', printBackground: true });

    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirCNDT };
