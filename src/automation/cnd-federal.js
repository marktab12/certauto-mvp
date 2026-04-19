const { chromium } = require('playwright');
const path = require('path');
const { resolverCaptcha } = require('./captcha');
const URL_CND = 'https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/PJ/Emitir';
async function emitirCNDFederal(cnpj, pdfDir) {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ acceptDownloads: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36' });
  const page = await context.newPage();
  try {
    console.log(`[cnd-federal] CNPJ ${cnpj}...`);
    await page.goto(URL_CND, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector('#NI, input[name="NI"]', { timeout: 15000 });
    await page.fill('#NI, input[name="NI"]', cnpj);
    const temCaptcha = await page.locator('iframe[src*="recaptcha"]').count() > 0;
    if (temCaptcha) {
      const siteKey = await page.locator('.g-recaptcha').getAttribute('data-sitekey');
      const token = await resolverCaptcha(siteKey, URL_CND);
      await page.evaluate(t => { document.getElementById('g-recaptcha-response').value = t; try { window.verifyCallback && window.verifyCallback(t); } catch {} }, token);
    }
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 45000 }).catch(() => {}),
      page.click('input[type="image"], button[type="submit"], input[type="submit"]').catch(() => page.keyboard.press('Enter')),
    ]);
    await page.waitForTimeout(2000);
    const filename = `cnd_federal_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await page.pdf({ path: filePath, format: 'A4', printBackground: true });
    return filePath;
  } finally { await browser.close(); }
}
module.exports = { emitirCNDFederal };
