require('dotenv').config();
const path  = require('path');
const dayjs = require('dayjs');
const { db } = require('../db');
const IS = require('./infosimples');

const PDF_DIR = path.join(__dirname, '..', '..', 'pdfs');

const VALIDADES = {
  fgts:90, cnd_federal:180, cndt:180, ibama:365,
  cnd_estadual:60, cnd_municipal:180, inss:90,
};

async function emitir(certidaoId) {
  const cert = db.prepare(
    `SELECT c.*, e.cnpj, e.uf, e.municipio, e.nome AS empresa_nome
       FROM certidoes c JOIN empresas e ON c.empresa_id = e.id
      WHERE c.id = ?`
  ).get(certidaoId);
  if (!cert) throw new Error('Certidão não encontrada.');

  db.prepare("UPDATE certidoes SET status='emitindo' WHERE id=?").run(certidaoId);
  console.log(`[emissão] "${cert.nome}" — CNPJ ${cert.cnpj}`);

  try {
    const cnpj      = cert.cnpj.replace(/\D/g, '');
    const uf        = cert.uf || null;
    const municipio = cert.municipio || null;
    let pdfPath;

    switch (cert.tipo) {
      case 'cnd_federal':   pdfPath = await IS.emitirCNDFederal(cnpj, PDF_DIR); break;
      case 'fgts':          pdfPath = await IS.emitirFGTS(cnpj, PDF_DIR); break;
      case 'cndt':          pdfPath = await IS.emitirCNDT(cnpj, PDF_DIR); break;
      case 'ibama':         pdfPath = await IS.emitirIBAMA(cnpj, PDF_DIR); break;
      case 'cnd_estadual':  pdfPath = await IS.emitirCNDEstadual(cnpj, PDF_DIR, uf); break;
      case 'cnd_municipal': pdfPath = await IS.emitirCNDMunicipal(cnpj, PDF_DIR, uf, municipio); break;
      case 'inss':          pdfPath = await IS.emitirINSS(cnpj, PDF_DIR); break;
      default:
        throw new Error(`Tipo "${cert.tipo}" ainda não integrado com Infosimples.`);
    }

    const agora    = dayjs().toISOString();
    const validade = dayjs().add(VALIDADES[cert.tipo] || 90, 'day').toISOString();

    db.prepare(
      "UPDATE certidoes SET status='valida', data_emissao=?, data_validade=?, pdf_path=? WHERE id=?"
    ).run(agora, validade, pdfPath, certidaoId);
    db.prepare('INSERT INTO historico(certidao_id, evento, detalhes) VALUES(?,?,?)')
      .run(certidaoId, 'emitida', `PDF: ${require('path').basename(pdfPath)}`);

    console.log(`[emissão] ✅ "${cert.nome}" emitida com sucesso`);
    return { ok: true, pdf: pdfPath };

  } catch (err) {
    console.error(`[emissão] ❌ "${cert.nome}": ${err.message}`);
    db.prepare("UPDATE certidoes SET status='erro' WHERE id=?").run(certidaoId);
    db.prepare('INSERT INTO historico(certidao_id, evento, detalhes) VALUES(?,?,?)')
      .run(certidaoId, 'erro', err.message);
    return { ok: false, erro: err.message };
  }
}

async function verificarVencimentos() {
  const hoje  = dayjs();
  const certs = db.prepare(
    `SELECT c.*, e.cnpj, e.uf, e.municipio, e.nome AS empresa_nome
       FROM certidoes c JOIN empresas e ON c.empresa_id = e.id
      WHERE c.auto_emitir = 1 AND c.status NOT IN ('emitindo','erro')`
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

module.exports = { emitir, verificarVencimentos };
