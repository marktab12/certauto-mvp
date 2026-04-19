const express = require('express');
const { db }  = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { emitir } = require('../automation/runner');
const router = express.Router();
router.use(authMiddleware);
const TODOS_TIPOS = [
  { tipo: 'fgts',          nome: 'FGTS – Certificado de Regularidade', orgao: 'CEF',        validade_dias: 90  },
  { tipo: 'cnd_federal',   nome: 'CND Federal – Receita/PGFN',         orgao: 'RFB/PGFN',   validade_dias: 180 },
  { tipo: 'cndt',          nome: 'Certidão Negativa Trabalhista',       orgao: 'TST',        validade_dias: 180 },
  { tipo: 'ibama',         nome: 'Embargos IBAMA',                      orgao: 'IBAMA',      validade_dias: 365 },
  { tipo: 'cnd_estadual',  nome: 'CND Estadual',                        orgao: 'SEFAZ',      validade_dias: 60  },
  { tipo: 'cnd_municipal', nome: 'ISS / CND Municipal',                 orgao: 'Prefeitura', validade_dias: 180 },
  { tipo: 'inss',          nome: 'Certidão INSS',                       orgao: 'RFB',        validade_dias: 90  },
];
router.get('/', (req, res) => {
  const empresas = db.prepare('SELECT * FROM empresas WHERE user_id = ? ORDER BY nome').all(req.userId);
  const resultado = empresas.map(e => {
    const certs = db.prepare("SELECT status, COUNT(*) as total FROM certidoes WHERE empresa_id = ? GROUP BY status").all(e.id);
    const resumo = { total: 0, valida: 0, emitindo: 0, erro: 0, pendente: 0, vencendo: 0 };
    certs.forEach(c => { resumo.total += c.total; resumo[c.status] = (resumo[c.status] || 0) + c.total; });
    return { ...e, resumo };
  });
  res.json(resultado);
});
router.post('/', (req, res) => {
  const { nome, cnpj } = req.body;
  if (!nome || !cnpj) return res.status(400).json({ erro: 'Nome e CNPJ são obrigatórios.' });
  if (cnpj.replace(/\D/g, '').length !== 14) return res.status(400).json({ erro: 'CNPJ inválido.' });

    const r = db.prepare('INSERT INTO empresas (user_id, nome, cnpj, uf) VALUES (?, ?, ?, ?)').run(req.userId, nome, cnpj, req.body.uf || null);
  res.json({ id: r.lastInsertRowid, nome, cnpj, uf: req.body.uf || null, user_id: req.userId });
});
router.post('/:id/emitir-todas', async (req, res) => {
  const emp = db.prepare('SELECT * FROM empresas WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!emp) return res.status(404).json({ erro: 'Empresa não encontrada.' });
  const criadas = [];
  for (const tipo of TODOS_TIPOS) {
    let cert = db.prepare('SELECT id FROM certidoes WHERE empresa_id = ? AND tipo = ?').get(emp.id, tipo.tipo);
    if (!cert) {
      const ufVal = tipo.tipo === 'cnd_estadual' ? (emp.uf || null) : null;
      const r = db.prepare('INSERT INTO certidoes (empresa_id, tipo, nome, orgao, auto_emitir, dias_antecedencia, uf) VALUES (?, ?, ?, ?, 1, 15, ?)').run(emp.id, tipo.tipo, tipo.nome, tipo.orgao, ufVal);
      cert = { id: r.lastInsertRowid };
    }
    criadas.push(cert.id);
  }
  res.json({ ok: true, total: criadas.length, ids: criadas });
  for (let i = 0; i < criadas.length; i++) {
    setTimeout(() => { emitir(criadas[i]).catch(err => console.error(`[emitir-todas] cert ${criadas[i]}:`, err.message)); }, i * 3000);
  }
});
router.put('/:id', (req, res) => {
  const { nome, cnpj } = req.body;
  const emp = db.prepare('SELECT * FROM empresas WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!emp) return res.status(404).json({ erro: 'Empresa não encontrada.' });
  db.prepare('UPDATE empresas SET nome = ?, cnpj = ? WHERE id = ?').run(nome || emp.nome, cnpj || emp.cnpj, emp.id);
  res.json({ ok: true });
});
router.delete('/:id', (req, res) => {
  const emp = db.prepare('SELECT id FROM empresas WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!emp) return res.status(404).json({ erro: 'Empresa não encontrada.' });
  const certs = db.prepare('SELECT id FROM certidoes WHERE empresa_id = ?').all(emp.id);
  certs.forEach(c => db.prepare('DELETE FROM historico WHERE certidao_id = ?').run(c.id));
  db.prepare('DELETE FROM certidoes WHERE empresa_id = ?').run(emp.id);
  db.prepare('DELETE FROM empresas WHERE id = ?').run(emp.id);
  res.json({ ok: true });
});
module.exports = router;
