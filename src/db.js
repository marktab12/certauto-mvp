const initSqlJs = require('../node_modules/sql.js/dist/sql-asm.js');
const fs   = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'certidoes.db');
let _db  = null;
let _dirty = false;

// Persiste em disco a cada 3s se houver alterações
setInterval(() => { if (_dirty && _db) { _persist(); _dirty = false; } }, 3000);

function _persist() {
  fs.writeFileSync(DB_PATH, Buffer.from(_db.export()));
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    senha TEXT NOT NULL,
    plano TEXT DEFAULT 'free',
    created_at DATETIME DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS empresas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    nome TEXT NOT NULL,
    cnpj TEXT NOT NULL,
  uf TEXT,
    created_at DATETIME DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS certidoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    empresa_id INTEGER NOT NULL,
    tipo TEXT NOT NULL,
    nome TEXT NOT NULL,
    orgao TEXT NOT NULL,
    status TEXT DEFAULT 'pendente',
    data_emissao DATETIME,
    data_validade DATETIME,
    pdf_path TEXT,
    auto_emitir INTEGER DEFAULT 1,
    dias_antecedencia INTEGER DEFAULT 15,
    created_at DATETIME DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS historico (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    certidao_id INTEGER NOT NULL,
    evento TEXT NOT NULL,
    detalhes TEXT,
    created_at DATETIME DEFAULT (datetime('now'))
  );
`;

const db = {
  prepare(sql) {
    return {
      run(...args) {
        const params = args.flat();
        // Usa _db.run para manter last_insert_rowid correto
        _db.run(sql, params.length ? params : undefined);
        const rid = _db.exec('SELECT last_insert_rowid() as id');
        const lastInsertRowid = rid[0] ? rid[0].values[0][0] : null;
        const changes = _db.getRowsModified();
        _dirty = true;
        return { lastInsertRowid, changes };
      },
      get(...args) {
        const params = args.flat();
        const stmt = _db.prepare(sql);
        if (params.length) stmt.bind(params);
        const row = stmt.step() ? stmt.getAsObject() : undefined;
        stmt.free();
        return row;
      },
      all(...args) {
        const params = args.flat();
        const rows = [];
        const stmt = _db.prepare(sql);
        if (params.length) stmt.bind(params);
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return rows;
      },
    };
  },
};

async function init() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    _db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    _db = new SQL.Database();
  }
  _db.run(SCHEMA);
  _persist();
  console.log('[db] Banco inicializado em', DB_PATH);
}

module.exports = { db, init };
