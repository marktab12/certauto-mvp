const express = require('express');
const { db }  = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM empresas WHERE user_id = ? ORDER BY nome').all(req.userId);
  res.json(rows);
});

router.post('/', (req, res) => {
  const { nome, cnpj } = req.body;
  if (!nome || !cnpj) return res.status(400).json({ erro: 'Nome e CNPJ são obrigatórios.' });
  if (cnpj.replace(/\D/g, '').length !== 14) return res.status(400).json({ erro: 'CNPJ inválido.' });

  const r = db.prepare('INSERT INTO empresas (user_id, nome, cnpj) VALUES (?, ?, ?)').run(req.userId, nome, cnpj);
  res.json({ id: r.lastInsertRowid, nome, cnpj, user_id: req.userId });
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
  db.prepare('DELETE FROM certidoes WHERE empresa_id = ?').run(emp.id);
  db.prepare('DELETE FROM empresas WHERE id = ?').run(emp.id);
  res.json({ ok: true });
});

module.exports = router;
