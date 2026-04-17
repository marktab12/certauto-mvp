const { chromium } = require('playwright');
const path = require('path');

const URL_CND = 'https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/PJ/Emitir';

/**
 * Emite a CND Federal (Receita/PGFN) para um CNPJ.
 */
async function emitirCNDFederal(cnpj, pdfDir) {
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
    await page.goto(URL_CND, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Preenche o CNPJ
    await page.waitForSelector('#NI, input[name="NI"], input[id*="cnpj"]', { timeout: 15000 });
    await page.fill('#NI, input[name="NI"]', cnpj);

    const hasCaptcha = await page.locator('iframe[src*="recaptcha"]').count() > 0;
    if (hasCaptcha) throw new Error('CAPTCHA_REQUIRED');

    // Submete o formulário
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {}),
      page.click('input[type="image"], button[type="submit"], input[type="submit"]'),
    ]);

    // Verifica se gerou a certidão
    const isOk = await page.locator('text=Certidão Negativa, text=Certidão Positiva, text=EMITIDA').count() > 0;
    if (!isOk) {
      const erro = await page.locator('.mensagem-erro, .alert-danger, #mensagem').textContent().catch(() => '');
      throw new Error(erro || 'Falha ao emitir CND Federal. Verifique o CNPJ ou situação fiscal.');
    }

    // Download do PDF
    const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
    await page.locator('a:has-text("Imprimir"), a[href*=".pdf"], button:has-text("Salvar")').first().click();
    const download = await downloadPromise;

    const filename = `cnd_federal_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await download.saveAs(filePath);

    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirCNDFederal };
