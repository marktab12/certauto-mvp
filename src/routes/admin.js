const express = require('express');
const { db } = require('../db');
const { authMiddleware, SECRET } = require('../middleware/auth');
const router = express.Router();

const soAdmin = (req, res, next) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  if (!user || user.plano !== 'admin') {
    return res.status(403).json({ erro: 'Acesso negado.' });
  }
  next();
};

router.get('/clientes', authMiddleware, soAdmin, (req, res) => {
  const clientes = db.prepare(`
    SELECT 
      u.id, u.nome, u.email, u.plano, u.created_at,
      COUNT(DISTINCT e.id) as total_empresas,
      COUNT(DISTINCT c.id) as total_certidoes,
      SUM(CASE WHEN c.status = 'valida' THEN 1 ELSE 0 END) as certidoes_ativas,
      (SELECT COUNT(*) FROM historico h 
       JOIN certidoes c2 ON h.certidao_id = c2.id 
       JOIN empresas e2 ON c2.empresa_id = e2.id 
       WHERE e2.user_id = u.id AND h.evento = 'emitida') as total_emissoes
    FROM users u
    LEFT JOIN empresas e ON e.user_id = u.id
    LEFT JOIN certidoes c ON c.empresa_id = e.id
    GROUP BY u.id
    ORDER BY u.created_at DESC
  `).all();
  res.json(clientes);
});

module.exports = router;
