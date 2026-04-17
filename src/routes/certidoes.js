const express = require('express');
const { db }  = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

const TIPOS = [
  { tipo: 'fgts',          nome: 'FGTS – Certificado de Regularidade', orgao: 'CEF',       validade_dias: 90  },
  { tipo: 'cnd_federal',   nome: 'CND Federal – Receita/PGFN',         orgao: 'RFB/PGFN',  validade_dias: 180 },
  { tipo: 'cndt',          nome: 'Certidão Negativa Trabalhista',       orgao: 'TST',       validade_dias: 180 },
  { tipo: 'ibama',         nome: 'Embargos IBAMA',                      orgao: 'IBAMA',     validade_dias: 365 },
  { tipo: 'cnd_estadual',  nome: 'CND Estadual',                        orgao: 'SEFAZ',     validade_dias: 60  },
  { tipo: 'cnd_municipal', nome: 'ISS / CND Municipal',                 orgao: 'Prefeitura',validade_dias: 180 },
  { tipo: 'inss',          nome: 'Certidão INSS',                       orgao: 'RFB',       validade_dias: 90  },
];

router.get('/tipos', (req, res) => res.json(TIPOS));

router.get('/', (req, res) => {
  const { empresa_id } = req.query;
  let sql = `SELECT c.*, e.nome AS empresa_nome, e.cnpj AS empresa_cnpj
             FROM certidoes c JOIN empresas e ON c.empresa_id = e.id
             WHERE e.user_id = ?`;
  const params = [req.userId];
  if (empresa_id) { sql += ' AND c.empresa_id = ?'; params.push(empresa_id); }
  sql += ' ORDER BY c.nome';
  res.json(db.prepare(sql).all(...params));
});

router.post('/', (req, res) => {
  const { empresa_id, tipo, auto_emitir = 1, dias_antecedencia = 15 } = req.body;
  const emp = db.prepare('SELECT id FROM empresas WHERE id = ? AND user_id = ?').get(empresa_id, req.userId);
  if (!emp) return res.status(404).json({ erro: 'Empresa não encontrada.' });

  const tipoDef = TIPOS.find(t => t.tipo === tipo);
  if (!tipoDef) return res.status(400).json({ erro: 'Tipo de certidão inválido.' });

  const existe = db.prepare('SELECT id FROM certidoes WHERE empresa_id = ? AND tipo = ?').get(empresa_id, tipo);
  if (existe) return res.status(409).json({ erro: 'Certidão já cadastrada para esta empresa.' });

  const r = db.prepare(
    'INSERT INTO certidoes (empresa_id, tipo, nome, orgao, auto_emitir, dias_antecedencia) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(empresa_id, tipo, tipoDef.nome, tipoDef.orgao, auto_emitir ? 1 : 0, dias_antecedencia);

  res.json({ id: r.lastInsertRowid, ...tipoDef, status: 'pendente' });
});

router.put('/:id', (req, res) => {
  const cert = db.prepare(
    'SELECT c.* FROM certidoes c JOIN empresas e ON c.empresa_id = e.id WHERE c.id = ? AND e.user_id = ?'
  ).get(req.params.id, req.userId);
  if (!cert) return res.status(404).json({ erro: 'Certidão não encontrada.' });

  const { auto_emitir, dias_antecedencia } = req.body;
  db.prepare('UPDATE certidoes SET auto_emitir = ?, dias_antecedencia = ? WHERE id = ?').run(
    auto_emitir !== undefined ? (auto_emitir ? 1 : 0) : cert.auto_emitir,
    dias_antecedencia || cert.dias_antecedencia,
    cert.id
  );
  res.json({ ok: true });
});

router.delete('/:id', (req, res) => {
  const cert = db.prepare(
    'SELECT c.id FROM certidoes c JOIN empresas e ON c.empresa_id = e.id WHERE c.id = ? AND e.user_id = ?'
  ).get(req.params.id, req.userId);
  if (!cert) return res.status(404).json({ erro: 'Certidão não encontrada.' });
  db.prepare('DELETE FROM historico WHERE certidao_id = ?').run(cert.id);
  db.prepare('DELETE FROM certidoes WHERE id = ?').run(cert.id);
  res.json({ ok: true });
});

module.exports = router;
