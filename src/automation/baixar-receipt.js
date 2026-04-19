const https = require('https');
const http  = require('http');
const fs    = require('fs');
const path  = require('path');
const { chromium } = require('playwright');

// Baixa URL com suporte a redirecionamentos
function baixar(url, destino) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    proto.get(url, { timeout: 60000 }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return baixar(res.headers.location, destino).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        fs.writeFileSync(destino, buf);
        resolve({ contentType: res.headers['content-type'] || '', size: buf.length });
      });
    }).on('error', reject).on('timeout', (req) => { reject(new Error('Timeout download')); });
  });
}

// Tenta baixar o PDF oficial via site_receipts
// Se for HTML, converte para PDF via Playwright
async function baixarSiteReceipt(siteReceipts, pdfDir, filename) {
  const urls = Array.isArray(siteReceipts) ? siteReceipts : [siteReceipts];
  const filepath = path.join(pdfDir, filename);
  if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

  for (const url of urls) {
    if (!url) continue;
    try {
      console.log(`[receipt] Baixando: ${url.substring(0,80)}...`);
      const tmp = filepath + '.tmp';
      const info = await baixar(url, tmp);
      console.log(`[receipt] ${info.size} bytes — tipo: ${info.contentType}`);

      if (info.size < 500) { fs.existsSync(tmp) && fs.unlinkSync(tmp); continue; }

      if (info.contentType.includes('pdf') || url.endsWith('.pdf')) {
        fs.renameSync(tmp, filepath);
        console.log(`[receipt] ✅ PDF oficial: ${filename} (${info.size} bytes)`);
        return filepath;
      }

      // É HTML — converte para PDF
      const html = fs.readFileSync(tmp, 'utf-8');
      fs.unlinkSync(tmp);
      const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
      try {
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);
        await page.pdf({ path: filepath, format: 'A4', printBackground: true, margin: { top:'10px', bottom:'10px', left:'10px', right:'10px' } });
      } finally { await browser.close(); }
      console.log(`[receipt] ✅ PDF do HTML: ${filename} (${fs.statSync(filepath).size} bytes)`);
      return filepath;

    } catch(e) {
      console.log(`[receipt] Falhou: ${e.message}`);
    }
  }
  return null;
}

module.exports = { baixarSiteReceipt };
