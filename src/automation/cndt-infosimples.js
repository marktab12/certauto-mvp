const { chromium } = require('playwright');
const https = require('https');
const http  = require('http');
const path  = require('path');
const fs    = require('fs');

// Baixa um arquivo de uma URL e salva no disco
function baixarURL(url, destino) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    const req = proto.get(url, { timeout: 60000 }, res => {
      // Segue redirecionamentos
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return baixarURL(res.headers.location, destino).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        fs.writeFileSync(destino, buf);
        resolve({ contentType: res.headers['content-type'] || '', size: buf.length });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout ao baixar site_receipt')); });
  });
}

async function gerarPDFCNDT(data, cnpj, pdfDir) {
  if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });
  const filename = `cndt_${cnpj}_${Date.now()}.pdf`;
  const filepath = path.join(pdfDir, filename);

  // 1. Tenta baixar o site_receipt (documento oficial do TST)
  const siteReceipts = data.site_receipt
    ? (Array.isArray(data.site_receipt) ? data.site_receipt : [data.site_receipt])
    : [];

  for (const receiptUrl of siteReceipts) {
    if (!receiptUrl) continue;
    try {
      console.log(`[cndt] Baixando site_receipt: ${receiptUrl.substring(0, 80)}...`);
      const tmpPath = filepath.replace('.pdf', '_tmp');
      const info = await baixarURL(receiptUrl, tmpPath);
      console.log(`[cndt] Baixado: ${info.size} bytes, tipo: ${info.contentType}`);

      if (info.contentType.includes('pdf') || info.size > 10000) {
        // É um PDF real — renomeia e usa
        if (info.contentType.includes('pdf')) {
          fs.renameSync(tmpPath, filepath);
          console.log(`[cndt] ✅ PDF oficial baixado: ${filename} (${info.size} bytes)`);
          return filepath;
        }
        // É HTML — converte para PDF via Playwright
        const htmlContent = fs.readFileSync(tmpPath, 'utf-8');
        fs.unlinkSync(tmpPath);
        const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
        try {
          const page = await browser.newPage();
          await page.setContent(htmlContent, { waitUntil: 'domcontentloaded' });
          await page.pdf({ path: filepath, format: 'A4', printBackground: true });
        } finally { await browser.close(); }
        console.log(`[cndt] ✅ PDF gerado do HTML: ${filename}`);
        return filepath;
      }
      fs.existsSync(tmpPath) && fs.unlinkSync(tmpPath);
    } catch(e) {
      console.log(`[cndt] site_receipt falhou: ${e.message}`);
    }
  }

  // 2. Fallback: gera PDF com os dados retornados pela API
  console.log('[cndt] Gerando PDF com dados da API...');
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: Arial, sans-serif; padding: 40px; color: #111; }
    .header { display:flex; align-items:center; justify-content:space-between; border-bottom:3px solid #1a3a6b; padding-bottom:15px; margin-bottom:20px; }
    .logo { font-size:13px; font-weight:bold; color:#1a3a6b; text-align:center; line-height:1.4; }
    .sigla { font-size:28px; color:#c41e3a; font-weight:900; }
    h1 { text-align:center; font-size:14px; color:#1a3a6b; text-transform:uppercase; margin:15px 0 5px; letter-spacing:1px; font-weight:bold; }
    .numero-cert { text-align:center; font-size:13px; color:#444; margin-bottom:20px; }
    table { width:100%; border-collapse:collapse; margin:15px 0; font-size:13px; }
    td { padding:9px 12px; border:1px solid #bbb; }
    td:first-child { font-weight:bold; background:#f0f4ff; width:42%; color:#1a3a6b; }
    .resultado { margin:20px 0; padding:16px; background:#e8f5e9; border:2px solid #2e7d32; border-radius:6px; text-align:center; }
    .resultado-txt { font-size:15px; font-weight:bold; color:#1b5e20; text-transform:uppercase; }
    .validade-txt { font-size:12px; color:#2e7d32; margin-top:6px; }
    .autenticacao { margin-top:20px; padding:12px; background:#f5f5f5; border:1px solid #ddd; border-radius:4px; font-size:11px; color:#444; text-align:center; line-height:1.6; }
    .footer { margin-top:25px; text-align:center; font-size:10px; color:#777; border-top:1px solid #ddd; padding-top:10px; }
  </style></head><body>
  <div class="header">
    <div class="logo">PODER JUDICIÁRIO<br>JUSTIÇA DO TRABALHO<br>TRIBUNAL SUPERIOR DO TRABALHO</div>
    <div class="sigla">TST</div>
  </div>
  <h1>Certidão Negativa de Débitos Trabalhistas</h1>
  <div class="numero-cert">Certidão nº <strong>${data.certidao || data.certidao_codigo || ''}</strong></div>
  <table>
    <tr><td>CNPJ</td><td>${data.normalizado_cnpj || cnpj}</td></tr>
    <tr><td>Nome / Razão Social</td><td>${data.nome || ''}</td></tr>
    <tr><td>Data de Expedição</td><td>${data.expedicao || data.normalizado_expedicao || ''}</td></tr>
    <tr><td>Válida até</td><td>${data.validade || data.normalizado_validade || ''}</td></tr>
    <tr><td>Processos no BNDT</td><td>${data.processos_encontrados || 'Nenhum'}</td></tr>
  </table>
  <div class="resultado">
    <div class="resultado-txt">✓ ${data.mensagem || 'CERTIDÃO NEGATIVA DE DÉBITOS TRABALHISTAS'}</div>
    <div class="validade-txt">Válida até: ${data.validade_data || data.normalizado_validade || ''}</div>
  </div>
  <div class="autenticacao">
    Para autenticar: <strong>www.tst.jus.br/certidao</strong><br>
    Número: <strong>${data.certidao || data.certidao_codigo || ''}</strong><br>
    Lei nº 12.440/2011 — Banco Nacional de Devedores Trabalhistas (BNDT)
  </div>
  <div class="footer">Emitido em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')} | TST — Brasília/DF</div>
  </body></html>`;

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    await page.pdf({ path: filepath, format: 'A4', printBackground: true, margin: { top:'15px', bottom:'15px', left:'15px', right:'15px' } });
  } finally { await browser.close(); }

  console.log(`[cndt] ✅ PDF gerado: ${filename} (${fs.statSync(filepath).size} bytes)`);
  return filepath;
}

module.exports = { gerarPDFCNDT };
