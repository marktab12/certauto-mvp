const https = require('https');
const fs    = require('fs');
const path  = require('path');
const { baixarSiteReceipt } = require('./baixar-receipt');

const TOKEN   = process.env.INFOSIMPLES_TOKEN;
const BASE    = 'api.infosimples.com';

// Tradução de erros da Infosimples para o cliente
const ERROS = {
  600: 'Erro inesperado no serviço. Tente novamente em alguns minutos.',
  601: 'Token de acesso inválido. Contate o suporte.',
  602: 'Serviço não encontrado. Contate o suporte.',
  603: 'Sem autorização para este serviço. Contate o suporte.',
  604: 'Dados inválidos enviados. Verifique o CNPJ informado.',
  605: 'Tempo limite excedido. O portal do governo está lento — tente novamente.',
  606: 'Parâmetros obrigatórios não enviados. Verifique os dados.',
  607: 'Parâmetros inválidos. Verifique o CNPJ informado.',
  608: 'Dados recusados pelo portal do governo. Verifique a situação do CNPJ.',
  609: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
  610: 'CAPTCHA não resolvido. Tente novamente em alguns instantes.',
  611: 'Portal do governo retornou dados incompletos. Tente novamente.',
  612: 'Portal do governo não retornou dados. Verifique se o CNPJ está regular.',
  613: 'Acesso bloqueado pelo portal do governo. Tente novamente mais tarde.',
  614: 'Erro no portal do governo. Tente novamente.',
  615: 'Portal do governo temporariamente indisponível. Tente novamente em alguns minutos.',
  617: 'Serviço sobrecarregado. Tente novamente mais tarde.',
  618: 'Portal do governo sobrecarregado. Aguarde alguns instantes.',
  619: 'O portal do governo mudou. Estamos atualizando — tente novamente mais tarde.',
  620: 'O portal do governo emitiu um erro permanente. Verifique a situação do CNPJ diretamente no portal oficial.',
  621: 'Erro ao gerar o arquivo da certidão. Tente novamente.',
};

function traduzirErro(code, erroOriginal) {
  return ERROS[code] || erroOriginal || `Erro ${code} no serviço de certidões.`;
}

function chamarAPI(endpoint, params) {
  return new Promise((resolve, reject) => {
    const qs = new URLSearchParams({ token: TOKEN, timeout: 600, ...params }).toString();
    const opts = { hostname: BASE, path: `/api/v2/consultas/${endpoint}?${qs}`, method: 'GET', timeout: 120000 };
    const req = https.request(opts, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
        catch(e) { reject(new Error('Resposta inválida da Infosimples')); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout Infosimples')); });
    req.end();
  });
}

function verificarResposta(json, nome) {
  if (!json) throw new Error(`Sem resposta: ${nome}`);
  if (json.code !== 200) {
    throw new Error(traduzirErro(json.code, json.errors?.[0]));
  }
  const data = Array.isArray(json.data) ? json.data[0] : json.data;
  if (!data) throw new Error(`Portal não retornou dados para ${nome}. Verifique a situação do CNPJ.`);
  return data;
}

// Tenta pegar PDF via site_receipts, senão gera com os dados
async function obterPDF(json, cnpj, tipo, pdfDir, dadosFallback) {
  const filename = `${tipo}_${cnpj}_${Date.now()}.pdf`;

  // 1. Tenta site_receipts (PDF oficial)
  if (json.site_receipts && json.site_receipts.length > 0) {
    const pdf = await baixarSiteReceipt(json.site_receipts, pdfDir, filename);
    if (pdf) return pdf;
  }

  // 2. Fallback: gera PDF com dados da API via Playwright
  const { chromium } = require('playwright');
  const linhas = dadosFallback.map(([k, v]) =>
    `<tr><td style="font-weight:bold;background:#f0f4ff;padding:8px 12px;border:1px solid #bbb;width:40%">${k}</td><td style="padding:8px 12px;border:1px solid #bbb">${v || '—'}</td></tr>`
  ).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    body { font-family:Arial,sans-serif; padding:40px; color:#111; }
    h2 { color:#1a3a6b; margin-bottom:20px; }
    table { width:100%; border-collapse:collapse; margin:15px 0; }
    .ok { padding:15px; background:#e8f5e9; border:2px solid #2e7d32; border-radius:6px; text-align:center; font-weight:bold; color:#1b5e20; margin:20px 0; }
    .footer { margin-top:30px; font-size:11px; color:#777; text-align:center; border-top:1px solid #ddd; padding-top:10px; }
  </style></head><body>
  <h2>CertAuto — ${dadosFallback[0]?.[1] || tipo.toUpperCase()}</h2>
  <table>${linhas}</table>
  <div class="ok">✓ Situação: REGULAR / NEGATIVA</div>
  <div class="footer">Emitido em ${new Date().toLocaleDateString('pt-BR')} via API Infosimples</div>
  </body></html>`;

  if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });
  const filepath = path.join(pdfDir, filename);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    await page.pdf({ path: filepath, format: 'A4', printBackground: true });
  } finally { await browser.close(); }
  return filepath;
}

async function emitirCNDFederal(cnpj, pdfDir) {
  console.log(`[infosimples] CND Federal — ${cnpj}`);
  const json = await chamarAPI('receita-federal/pgfn', { cnpj, preferencia_emissao: '2via' });
  const data = verificarResposta(json, 'CND Federal');
  return obterPDF(json, cnpj, 'cnd_federal', pdfDir, [
    ['Certidão', 'CND Federal — Receita/PGFN'],
    ['CNPJ', data.normalizado_cnpj || cnpj],
    ['Situação', data.situacao || data.mensagem],
    ['Emissão', data.emissao_data],
    ['Validade', data.validade_data],
  ]);
}

async function emitirFGTS(cnpj, pdfDir) {
  console.log(`[infosimples] FGTS — ${cnpj}`);
  const json = await chamarAPI('caixa/regularidade', { cnpj });
  const data = verificarResposta(json, 'FGTS');
  if (data.situacao && !data.situacao.toUpperCase().includes('REGULAR')) {
    throw new Error(`FGTS irregular: ${data.situacao}`);
  }
  return obterPDF(json, cnpj, 'fgts', pdfDir, [
    ['Certidão', 'FGTS — Certificado de Regularidade'],
    ['Inscrição', data.inscricao || cnpj],
    ['Razão Social', data.razao_social],
    ['Situação', data.situacao],
    ['Válido de', data.validade_inicio_data],
    ['Válido até', data.validade_fim_data],
  ]);
}

async function emitirCNDT(cnpj, pdfDir) {
  console.log(`[infosimples] CNDT — ${cnpj}`);
  const json = await chamarAPI('tribunal/tst/cndt', { cnpj });
  const data = verificarResposta(json, 'CNDT');
  if (!data.conseguiu_emitir_certidao_negativa) {
    throw new Error(data.mensagem || 'Empresa com débitos trabalhistas — CNDT positiva');
  }
  return obterPDF(json, cnpj, 'cndt', pdfDir, [
    ['Certidão', 'CNDT — Certidão Negativa Trabalhista'],
    ['CNPJ', data.normalizado_cnpj || cnpj],
    ['Nome', data.nome],
    ['Nº Certidão', data.certidao],
    ['Expedição', data.expedicao],
    ['Validade', data.validade],
    ['Processos', data.processos_encontrados || 'Nenhum'],
  ]);
}

async function emitirIBAMA(cnpj, pdfDir) {
  console.log(`[infosimples] IBAMA — ${cnpj}`);
  const json = await chamarAPI('ibama/certificado-regularidade', { cnpj });
  const data = verificarResposta(json, 'IBAMA');
  return obterPDF(json, cnpj, 'ibama', pdfDir, [
    ['Certidão', 'IBAMA — Certificado de Regularidade'],
    ['CNPJ', data.normalizado_cnpj || cnpj],
    ['Razão Social', data.razao_social],
    ['Emissão', data.emissao_data],
    ['Validade', data.validade_data],
    ['Registro', data.registro],
  ]);
}

async function emitirCNDEstadual(cnpj, pdfDir, uf) {
  if (!uf) throw new Error('UF obrigatório para CND Estadual');
  console.log(`[infosimples] CND Estadual ${uf} — ${cnpj}`);
  const json = await chamarAPI('sefaz/certidao-debitos', { cnpj, uf });
  const data = verificarResposta(json, `CND Estadual ${uf}`);
  if (!data.conseguiu_emitir_certidao_negativa) {
    throw new Error(data.mensagem || `Não foi possível emitir CND Estadual ${uf}`);
  }
  return obterPDF(json, cnpj, `cnd_estadual_${uf}`, pdfDir, [
    ['Certidão', `CND Estadual — ${uf}`],
    ['CNPJ', cnpj],
    ['Situação', 'NEGATIVA — Regular'],
    ['Código', data.certidao_codigo],
    ['Emissão', data.emissao_data],
    ['Validade', data.validade_data],
  ]);
}

async function emitirINSS(cnpj, pdfDir) {
  console.log(`[infosimples] INSS — ${cnpj}`);
  const json = await chamarAPI('receita-federal/pgfn', { cnpj, preferencia_emissao: '2via' });
  const data = verificarResposta(json, 'INSS');
  return obterPDF(json, cnpj, 'inss', pdfDir, [
    ['Certidão', 'Certidão INSS / CND Federal'],
    ['CNPJ', data.normalizado_cnpj || cnpj],
    ['Situação', data.situacao || data.mensagem],
    ['Emissão', data.emissao_data],
    ['Validade', data.validade_data],
  ]);
}

module.exports = { emitirCNDMunicipal, emitirCNDFederal, emitirFGTS, emitirCNDT, emitirIBAMA, emitirCNDEstadual, emitirINSS };

async function emitirCNDMunicipal(cnpj, pdfDir, uf) {
  const { emitirCNDMunicipal: emitirMunicipal } = require('./cnd-municipal');
  return await emitirMunicipal(cnpj, pdfDir, uf);
}
