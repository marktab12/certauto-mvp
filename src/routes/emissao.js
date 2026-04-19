const express = require('express');
const path    = require('path');
const fs      = require('fs');
const { db }  = require('../db');
const { authMiddleware } = require('../middleware/auth');
const { emitir } = require('../automation/runner');

const router = express.Router();
router.use(authMiddleware);

router.post('/:id', async (req, res) => {
  const cert = db.prepare(
    'SELECT c.* FROM certidoes c JOIN empresas e ON c.empresa_id = e.id WHERE c.id = ? AND e.user_id = ?'
  ).get(req.params.id, req.userId);
  if (!cert) return res.status(404).json({ erro: 'Certidão não encontrada.' });
  if (cert.status === 'emitindo') return res.status(409).json({ erro: 'Já em emissão.' });

  res.json({ ok: true, mensagem: 'Emissão iniciada.' });
  emitir(cert.id).catch(err => console.error('[emissao]', err.message));
});

router.get('/:id/status', (req, res) => {
  const cert = db.prepare(
    'SELECT c.* FROM certidoes c JOIN empresas e ON c.empresa_id = e.id WHERE c.id = ? AND e.user_id = ?'
  ).get(req.params.id, req.userId);
  if (!cert) return res.status(404).json({ erro: 'Não encontrada.' });
  res.json(cert);
});

router.get('/:id/pdf', (req, res) => {
  // Aceita token via query string para abertura direta no navegador
  let userId = req.userId;
  if (!userId && req.query.token) {
    try {
      const jwt = require('jsonwebtoken');
      const decoded = jwt.verify(req.query.token, process.env.JWT_SECRET || 'segredo');
      userId = decoded.id;
    } catch(e) {
      return res.status(401).json({ erro: 'Token inválido.' });
    }
  }
  if (!userId) return res.status(401).json({ erro: 'Token não enviado.' });
  const cert = db.prepare(
    'SELECT c.pdf_path FROM certidoes c JOIN empresas e ON c.empresa_id = e.id WHERE c.id = ? AND e.user_id = ?'
  ).get(req.params.id, userId);
  if (!cert?.pdf_path || !fs.existsSync(cert.pdf_path))
    return res.status(404).json({ erro: 'PDF não disponível.' });
  res.download(cert.pdf_path, path.basename(cert.pdf_path));
});

router.get('/historico/geral', (req, res) => {
  const rows = db.prepare(`
    SELECT h.*, c.nome AS certidao_nome, c.tipo, e.nome AS empresa_nome
    FROM historico h
    JOIN certidoes c ON h.certidao_id = c.id
    JOIN empresas e ON c.empresa_id = e.id
    WHERE e.user_id = ?
    ORDER BY h.created_at DESC LIMIT 100
  `).all(req.userId);
  res.json(rows);
});

module.exports = router;
