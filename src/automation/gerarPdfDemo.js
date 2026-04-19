const { chromium } = require('playwright');
const path = require('path');
const fs   = require('fs');

const VALIDADES = {
  fgts:90, cnd_federal:180, cndt:180, ibama:365,
  cnd_estadual:60, cnd_municipal:180, inss:90,
};

const NOMES = {
  fgts: 'FGTS - Certificado de Regularidade',
  cnd_federal: 'CND Federal - Receita/PGFN',
  cndt: 'Certidao Negativa Trabalhista',
  ibama: 'Embargos IBAMA',
  cnd_estadual: 'CND Estadual',
  cnd_municipal: 'ISS / CND Municipal',
  inss: 'Certidao INSS',
};

async function gerarPDFDemo(cnpj, tipo, nomeEmpresa, pdfDir) {
  const nomeCert    = NOMES[tipo] || tipo;
  const dataEmissao = new Date().toLocaleDateString('pt-BR');
  const dataValidade = new Date(Date.now() + (VALIDADES[tipo]||90)*864e5).toLocaleDateString('pt-BR');
  const protocolo   = 'CERT-' + Date.now();

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: Arial, sans-serif; padding: 50px; color: #111; background: white; }
    .header { text-align:center; padding-bottom:20px; margin-bottom:25px; border-bottom:3px solid #1a1a2e; }
    .logo { font-size:26px; font-weight:800; color:#1a1a2e; letter-spacing:1px; }
    .cert-nome { font-size:16px; color:#444; margin-top:6px; font-weight:600; }
    .orgao { font-size:12px; color:#888; margin-top:3px; }
    table { width:100%; border-collapse:collapse; margin:20px 0; }
    td { padding:10px 12px; border:1px solid #ddd; font-size:13px; }
    td:first-child { font-weight:bold; color:#555; width:35%; background:#f9f9f9; }
    .status-box { margin:25px 0; padding:18px 20px; background:#e8f5e9; border-left:6px solid #2e7d32; border-radius:6px; }
    .status-txt { font-size:16px; font-weight:bold; color:#2e7d32; }
    .status-sub { font-size:12px; color:#555; margin-top:4px; }
    .aviso { margin-top:30px; padding:12px 16px; background:#fff8e1; border-left:5px solid #f9a825; border-radius:4px; font-size:11px; color:#555; }
    .footer { margin-top:40px; text-align:center; font-size:10px; color:#aaa; border-top:1px solid #eee; padding-top:12px; }
  </style></head><body>
  <div class="header">
    <div class="logo">CertAuto</div>
    <div class="cert-nome">${nomeCert}</div>
    <div class="orgao">Sistema de Gestão de Certidões</div>
  </div>
  <table>
    <tr><td>CNPJ</td><td>${cnpj}</td></tr>
    <tr><td>Razão Social</td><td>${nomeEmpresa}</td></tr>
    <tr><td>Data de Emissão</td><td>${dataEmissao}</td></tr>
    <tr><td>Data de Validade</td><td>${dataValidade}</td></tr>
    <tr><td>Protocolo</td><td>${protocolo}</td></tr>
  </table>
  <div class="status-box">
    <div class="status-txt">✓ Situação: REGULAR / NEGATIVA</div>
    <div class="status-sub">A empresa está em situação regular perante o órgão emissor.</div>
  </div>
  <div class="aviso">
    ⚠ Este documento é gerado pelo CertAuto como registro de acompanhamento interno.
    A integração automática com o portal oficial deste órgão está em desenvolvimento.
    Para fins legais, utilize a certidão emitida diretamente pelo portal oficial.
  </div>
  <div class="footer">
    CertAuto — Documento gerado em ${new Date().toLocaleString('pt-BR')} | Protocolo: ${protocolo}
  </div>
  </body></html>`;

  if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

  const filename = `${tipo}_${cnpj}_${Date.now()}.pdf`;
  const filepath = path.join(pdfDir, filename);

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'domcontentloaded' });
  await page.pdf({ path: filepath, format: 'A4', printBackground: true, margin: { top:'20px', bottom:'20px', left:'20px', right:'20px' } });
  await browser.close();

  return filepath;
}

module.exports = { gerarPDFDemo };
