const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { db }  = require('../db');
const { SECRET } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
  const { nome, email, senha } = req.body;
  if (!nome || !email || !senha)
    return res.status(400).json({ erro: 'Preencha todos os campos.' });

  const hash = bcrypt.hashSync(senha, 10);
  try {
    const result = db.prepare('INSERT INTO users (nome, email, senha) VALUES (?, ?, ?)').run(nome, email, hash);
    const token  = jwt.sign({ id: result.lastInsertRowid }, SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: result.lastInsertRowid, nome, email, plano: 'free' } });
  } catch (e) {
    if (e.message?.includes('UNIQUE')) return res.status(409).json({ erro: 'E-mail já cadastrado.' });
    console.error('[auth/register]', e.message);
    res.status(500).json({ erro: 'Erro interno.' });
  }
});

router.post('/login', (req, res) => {
  const { email, senha } = req.body;
  if (!email || !senha) return res.status(400).json({ erro: 'Preencha e-mail e senha.' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(senha, user.senha))
    return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });

  const token = jwt.sign({ id: user.id }, SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, nome: user.nome, email: user.email, plano: user.plano } });
});

module.exports = router;
