// ============================================================
//  CertAuto — runner.js
//  Controla a emissão de certidões.
//
//  MODO DEMO (padrão):
//    Simula a emissão com sucesso após alguns segundos e
//    gera um PDF de demonstração — sem acessar portais reais.
//    Perfeito para apresentar o sistema para clientes.
//
//  MODO REAL (produção):
//    Defina DEMO_MODE=false nas variáveis de ambiente e
//    use um servidor com IP brasileiro + 2Captcha.
// ============================================================

const path  = require('path');
const fs    = require('fs');
const dayjs = require('dayjs');
const { db } = require('../db');

const PDF_DIR   = path.join(__dirname, '..', '..', 'pdfs');
const DEMO_MODE = process.env.DEMO_MODE !== 'false'; // padrão: true

// Validade em dias de cada tipo de certidão
const VALIDADES = {
  fgts:          90,
  cnd_federal:   180,
  cndt:          180,
  ibama:         365,
  cnd_estadual:  60,
  cnd_municipal: 180,
  inss:          90,
};

// ─── Automações reais (só usadas quando DEMO_MODE=false) ────
const { emitirFGTS }         = require('./fgts');
const { emitirCNDFederal }   = require('./cnd-federal');
const { emitirCNDT }         = require('./cndt');
const { emitirIBAMA }        = require('./ibama');
const { emitirCNDEstadual }  = require('./cnd-estadual');
const { emitirCNDMunicipal } = require('./cnd-municipal');
const { emitirINSS }         = require('./inss');

const HANDLERS = {
  fgts:          cnpj => emitirFGTS(cnpj, PDF_DIR),
  cnd_federal:   cnpj => emitirCNDFederal(cnpj, PDF_DIR),
  cndt:          cnpj => emitirCNDT(cnpj, PDF_DIR),
  ibama:         cnpj => emitirIBAMA(cnpj, PDF_DIR),
  cnd_estadual:  cnpj => emitirCNDEstadual(cnpj, PDF_DIR),
  cnd_municipal: cnpj => emitirCNDMunicipal(cnpj, PDF_DIR),
  inss:          cnpj => emitirINSS(cnpj, PDF_DIR),
};

// ─── Função principal de emissão ───────────────────────────
async function emitir(certidaoId) {
  const cert = db.prepare(
    `SELECT c.*, e.cnpj, e.nome AS empresa_nome
       FROM certidoes c
       JOIN empresas  e ON c.empresa_id = e.id
      WHERE c.id = ?`
  ).get(certidaoId);

  if (!cert) throw new Error('Certidão não encontrada.');

  db.prepare("UPDATE certidoes SET status='emitindo' WHERE id=?").run(certidaoId);
  console.log(`[emissão] Iniciando "${cert.nome}" — CNPJ ${cert.cnpj} — modo: ${DEMO_MODE ? 'DEMO' : 'REAL'}`);

  try {
    const cnpj    = cert.cnpj.replace(/\D/g, '');
    let   pdfPath;

    if (DEMO_MODE) {
      // ── Modo Demo ──────────────────────────────────────────
      // Aguarda entre 5 e 12 segundos para simular o tempo
      // que um portal real levaria para responder.
      const espera = 5000 + Math.random() * 7000;
      await new Promise(r => setTimeout(r, espera));

      pdfPath = gerarPDFDemo(cnpj, cert.tipo, cert.empresa_nome, PDF_DIR);
      console.log(`[emissão] PDF demo gerado: ${path.basename(pdfPath)}`);

    } else {
      // ── Modo Real ──────────────────────────────────────────
      const handler = HANDLERS[cert.tipo];
      if (!handler) {
        _erro(certidaoId, `Tipo "${cert.tipo}" sem automação implementada.`);
        return { ok: false, erro: 'Sem automação.' };
      }
      pdfPath = await handler(cnpj);
    }

    const agora    = dayjs().toISOString();
    const validade = dayjs().add(VALIDADES[cert.tipo] || 90, 'day').toISOString();

    db.prepare(
      "UPDATE certidoes SET status='valida', data_emissao=?, data_validade=?, pdf_path=? WHERE id=?"
    ).run(agora, validade, pdfPath, certidaoId);

    db.prepare('INSERT INTO historico(certidao_id, evento, detalhes) VALUES(?,?,?)')
      .run(certidaoId, 'emitida', `PDF: ${path.basename(pdfPath)}`);

    return { ok: true, pdf: pdfPath };

  } catch (err) {
    _erro(certidaoId, err.message || 'Erro desconhecido.');
    return { ok: false, erro: err.message };
  }
}

// ─── Verificação automática de vencimentos (scheduler) ─────
async function verificarVencimentos() {
  const hoje  = dayjs();
  const certs = db.prepare(
    `SELECT c.*, e.cnpj, e.nome AS empresa_nome
       FROM certidoes c
       JOIN empresas  e ON c.empresa_id = e.id
      WHERE c.auto_emitir = 1
        AND c.status NOT IN ('emitindo','erro')`
  ).all();

  for (const c of certs) {
    const dias = c.data_validade ? dayjs(c.data_validade).diff(hoje, 'day') : -1;
    if (dias <= c.dias_antecedencia) {
      console.log(`[scheduler] Reemitindo "${c.nome}" (${dias}d restantes)`);
      await emitir(c.id);
    } else if (dias <= c.dias_antecedencia * 2) {
      db.prepare("UPDATE certidoes SET status='vencendo' WHERE id=?").run(c.id);
    }
  }
}

// ─── Auxiliar: registra erro no banco ──────────────────────
function _erro(id, msg) {
  db.prepare("UPDATE certidoes SET status='erro' WHERE id=?").run(id);
  db.prepare('INSERT INTO historico(certidao_id, evento, detalhes) VALUES(?,?,?)')
    .run(id, 'erro', msg);
}

// ─── Gerador de PDF de demonstração ────────────────────────
// Cria um PDF válido sem nenhuma biblioteca externa.
// O PDF contém os dados da certidão e uma marca d'água de demo.
function gerarPDFDemo(cnpj, tipo, nomeEmpresa, pdfDir) {
  const nomes = {
    fgts:          'Certificado de Regularidade do FGTS',
    cnd_federal:   'Certidao Negativa de Debitos Federais',
    cndt:          'Certidao Negativa de Debitos Trabalhistas',
    ibama:         'Certidao de Regularidade Ambiental - IBAMA',
    cnd_estadual:  'Certidao Negativa Estadual',
    cnd_municipal: 'Certidao Negativa Municipal',
    inss:          'Certidao de Regularidade INSS',
  };

  const nomeCert    = nomes[tipo] || 'Certidao de Regularidade';
  const protocolo   = 'DEMO-' + Date.now();
  const dataEmissao = new Date().toLocaleDateString('pt-BR');
  const dataValidade = new Date(Date.now() + (VALIDADES[tipo] || 90) * 864e5).toLocaleDateString('pt-BR');

  // Linhas do documento: [x, y, tamanho-fonte, texto]
  const linhas = [
    [50, 770, 17, 'CERTAUTO - Sistema de Certidoes'],
    [50, 749, 10, '- - - - - - - - - - - - - - - - - - - - - - - - - - - - - -'],
    [50, 720, 13, nomeCert],
    [50, 692, 11, 'CNPJ: ' + cnpj],
    [50, 674, 11, 'Empresa: ' + nomeEmpresa],
    [50, 648, 11, 'Data de Emissao:  ' + dataEmissao],
    [50, 630, 11, 'Data de Validade: ' + dataValidade],
    [50, 604, 13, 'Situacao: NEGATIVA'],
    [50, 584, 11, 'Empresa em situacao regular perante o orgao emissor.'],
    [50, 558, 10, 'Protocolo: ' + protocolo],
    [50, 533, 10, '- - - - - - - - - - - - - - - - - - - - - - - - - - - - - -'],
    [50, 510, 12, '** DOCUMENTO DE DEMONSTRACAO - SEM VALIDADE OFICIAL **'],
    [50, 492, 10, 'Este arquivo foi gerado em modo demonstracao pelo CertAuto.'],
    [50, 477, 10, 'Em producao, este PDF e substituido pela certidao oficial.'],
  ];

  // Monta stream de conteúdo do PDF
  let stream = 'BT\n';
  for (const [x, y, sz, txt] of linhas) {
    const esc = txt.replace(/[()\\]/g, c => '\\' + c);
    stream += `/F1 ${sz} Tf ${x} ${y} Tm (${esc}) Tj\n`;
  }
  stream += 'ET';
  const streamBuf = Buffer.from(stream, 'latin1');

  // Monta estrutura do PDF (objetos + xref)
  const totalLen = arr => arr.reduce((s, p) => s + p.length, 0);
  const parts = [];
  const offs  = [];

  parts.push(Buffer.from('%PDF-1.4\n%\xFF\xFF\n'));

  offs[0] = totalLen(parts);
  parts.push(Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));

  offs[1] = totalLen(parts);
  parts.push(Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'));

  offs[2] = totalLen(parts);
  parts.push(Buffer.from(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792]\n' +
    '   /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n'
  ));

  offs[3] = totalLen(parts);
  parts.push(Buffer.from(`4 0 obj\n<< /Length ${streamBuf.length} >>\nstream\n`));
  parts.push(streamBuf);
  parts.push(Buffer.from('\nendstream\nendobj\n'));

  offs[4] = totalLen(parts);
  parts.push(Buffer.from(
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica\n' +
    '   /Encoding /WinAnsiEncoding >>\nendobj\n'
  ));

  const xrefPos = totalLen(parts);
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (const o of offs) xref += o.toString().padStart(10, '0') + ' 00000 n \n';
  xref += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  parts.push(Buffer.from(xref));

  // Garante que a pasta de PDFs existe
  if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

  const filename = `${tipo}_${cnpj}_${Date.now()}.pdf`;
  const filepath = path.join(pdfDir, filename);
  fs.writeFileSync(filepath, Buffer.concat(parts));
  return filepath;
}

module.exports = { emitir, verificarVencimentos };
