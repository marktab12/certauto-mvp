require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const { init } = require('./db');

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.use('/api/auth',      require('./routes/auth'));
app.use('/api/empresas',  require('./routes/empresas'));
app.use('/api/certidoes', require('./routes/certidoes'));
app.use('/api/emissao',  require('./routes/emissao'));
app.use('/api/admin',   require('./routes/admin'));
app.get('/api/health',    (req, res) => res.json({ ok: true, ts: new Date().toISOString() }));
app.get('*',              (req, res) => res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html')));

init().then(() => {
  if (process.env.NODE_ENV !== 'test') {
    require('./scheduler').iniciarScheduler();
  }
  app.listen(PORT, () => console.log(`\n✅  CertAuto em http://localhost:${PORT}\n`));
}).catch(err => { console.error('Erro ao iniciar banco:', err); process.exit(1); });
