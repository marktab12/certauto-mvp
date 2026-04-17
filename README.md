# CertAuto – MVP de Emissão Automática de Certidões

Sistema web para automatizar a emissão e renovação de certidões negativas e regularidades para múltiplas empresas.

---

## Stack

| Camada       | Tecnologia                          |
|--------------|-------------------------------------|
| Backend      | Node.js + Express                   |
| Banco        | SQLite (better-sqlite3)             |
| Automação    | Playwright (Chromium headless)      |
| Scheduler    | node-cron (verificação diária 07h)  |
| Auth         | JWT + bcrypt                        |
| Frontend     | HTML/CSS/JS puro (SPA)              |

---

## Instalação

```bash
# 1. Instalar dependências
npm install

# 2. Instalar o browser do Playwright
npm run setup-browser

# 3. Criar arquivo .env (opcional)
echo "PORT=3001" > .env
echo "JWT_SECRET=mude_essa_chave_em_producao" >> .env

# 4. Rodar
npm start
# ou em desenvolvimento com auto-reload:
npm run dev
```

Acesse: http://localhost:3001

---

## Certidões suportadas

| Tipo           | Órgão       | Validade  | Automação |
|----------------|-------------|-----------|-----------|
| FGTS / CRF     | CEF         | 90 dias   | ✅         |
| CND Federal    | RFB / PGFN  | 180 dias  | ✅         |
| CNDT           | TST         | 180 dias  | ✅         |
| IBAMA          | IBAMA       | 365 dias  | ✅         |
| CND Estadual   | SEFAZ       | 60 dias   | 🔜 Em breve|
| ISS Municipal  | Prefeitura  | 180 dias  | 🔜 Em breve|
| INSS           | RFB         | 90 dias   | 🔜 Em breve|

---

## Arquitetura

```
certidoes-mvp/
├── src/
│   ├── server.js          # Servidor Express + rotas
│   ├── db.js              # SQLite + schema
│   ├── scheduler.js       # Cron job diário (07:00)
│   ├── routes/
│   │   ├── auth.js        # Register / Login (JWT)
│   │   ├── empresas.js    # CRUD de empresas
│   │   ├── certidoes.js   # CRUD de certidões
│   │   └── emissao.js     # Trigger emissão + download PDF
│   ├── automation/
│   │   ├── runner.js      # Orquestrador central + scheduler
│   │   ├── fgts.js        # Playwright → conectividade.caixa.gov.br
│   │   ├── cnd-federal.js # Playwright → receita.fazenda.gov.br
│   │   ├── cndt.js        # Playwright → cndt.tst.jus.br
│   │   └── ibama.js       # Playwright → servicos.ibama.gov.br
│   └── middleware/
│       └── auth.js        # JWT middleware
├── frontend/
│   └── index.html         # SPA completo (login, dashboard, certidões)
├── pdfs/                  # PDFs emitidos (gerados automaticamente)
├── certidoes.db           # Banco SQLite (gerado automaticamente)
└── .env                   # Configurações (não versionar)
```

---

## CAPTCHA

Alguns portais exigem CAPTCHA. Quando isso ocorre, o runner retorna erro
`CAPTCHA_REQUIRED`. Para resolver automaticamente em produção, integre com:

- **2Captcha** (https://2captcha.com) — ~$3/1000 resoluções
- **AntiCaptcha** (https://anti-captcha.com)

Basta incluir a API key no `.env` e adicionar o handler no runner.

---

## Roadmap (próximas versões)

### v0.2
- [ ] CND Estadual (SP, MG, RJ, RS)
- [ ] ISS Municipal (São Paulo, Rio)
- [ ] Notificações por e-mail (nodemailer)
- [ ] Suporte a CAPTCHA via 2Captcha

### v0.3
- [ ] Multi-tenancy completo com planos (Free/Pro/Business)
- [ ] Painel de cobrança / Stripe
- [ ] API pública para integração ERP
- [ ] Notificações via WhatsApp (Z-API / Evolution API)

### v0.4
- [ ] App mobile (React Native)
- [ ] Relatórios em PDF
- [ ] Integração Contador/Escritório de contabilidade
- [ ] White-label para revenda

---

## API Endpoints

```
POST   /api/auth/register          Criar conta
POST   /api/auth/login             Login

GET    /api/empresas               Listar empresas
POST   /api/empresas               Criar empresa
PUT    /api/empresas/:id           Editar empresa
DELETE /api/empresas/:id           Remover empresa

GET    /api/certidoes              Listar certidões
GET    /api/certidoes/tipos        Tipos disponíveis
POST   /api/certidoes              Criar certidão
PUT    /api/certidoes/:id          Editar certidão
DELETE /api/certidoes/:id          Remover certidão

POST   /api/emissao/:id            Emitir (background)
GET    /api/emissao/:id/status     Checar status
GET    /api/emissao/:id/pdf        Download PDF
GET    /api/emissao/historico/geral Histórico geral
```

---

## Como vender

O sistema funciona como **SaaS** com planos por empresa monitorada:

| Plano    | Empresas | Certidões | Preço sugerido |
|----------|----------|-----------|----------------|
| Free     | 1        | 3         | Grátis         |
| Pro      | 5        | Ilimitado | R$ 89/mês      |
| Business | Ilimitado| Ilimitado | R$ 249/mês     |

Diferenciais para vender:
- Nunca perde prazo de certidão
- Zero tempo manual
- Histórico completo para auditoria
- Multi-empresa em um painel

---

Desenvolvido com Node.js + Playwright. Licença proprietária.
