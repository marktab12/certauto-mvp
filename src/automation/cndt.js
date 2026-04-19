const { chromium } = require('playwright');
const path = require('path');
const https = require('https');

const URL_CNDT = 'https://cndt-certidao.tst.jus.br/gerarCertidao.faces';

async function resolverCaptchaImagem(base64img) {
  const API_KEY = process.env.TWOCAPTCHA_KEY;
  if (!API_KEY) throw new Error('TWOCAPTCHA_KEY nao configurada');
  const post = (url, data) => new Promise((resolve, reject) => {
    const req = https.request(url, { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'} }, res => {
      let d=''; res.on('data',c=>d+=c); res.on('end',()=>resolve(d.trim()));
    });
    req.on('error',reject); req.write(data); req.end();
  });
  const get = url => new Promise((resolve, reject) => {
    https.get(url, res => { let d=''; res.on('data',c=>d+=c); res.on('end',()=>resolve(d.trim())); }).on('error',reject);
  });
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  console.log('[2captcha] Enviando imagem do captcha...');
  const resp = JSON.parse(await post('https://2captcha.com/in.php',
    `key=${API_KEY}&method=base64&body=${encodeURIComponent(base64img)}&json=1`
  ));
  if (resp.status !== 1) throw new Error(`2captcha submit erro: ${resp.request}`);
  const id = resp.request;
  console.log(`[2captcha] ID ${id} — aguardando resolucao...`);
  for (let i = 0; i < 24; i++) {
    await sleep(5000);
    const r = JSON.parse(await get(`https://2captcha.com/res.php?key=${API_KEY}&action=get&id=${id}&json=1`));
    if (r.status === 1) { console.log(`[2captcha] Captcha resolvido: "${r.request}"`); return r.request; }
    if (r.request !== 'CAPCHA_NOT_READY') throw new Error(`2captcha erro: ${r.request}`);
    console.log(`[2captcha] Aguardando... (${i+1}/24)`);
  }
  throw new Error('2captcha timeout');
}

async function emitirCNDT(cnpj, pdfDir) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({
    acceptDownloads: true,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  try {
    console.log(`[cndt] Acessando TST para CNPJ ${cnpj}...`);
    await page.goto(URL_CNDT, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector('#gerarCertidaoForm\\:cpfCnpj', { timeout: 15000 });
    await page.fill('#gerarCertidaoForm\\:cpfCnpj', cnpj);
    await page.waitForTimeout(2000);

    // O captcha do TST está em img#idImgBase64 com src data:image/png;base64,...
    const captchaImg = page.locator('#idImgBase64');
    const temCaptcha = await captchaImg.count() > 0;

    if (temCaptcha) {
      console.log('[cndt] Captcha encontrado: #idImgBase64');
      // Extrai o base64 diretamente do src da imagem (já vem embutido)
      const srcAttr = await captchaImg.getAttribute('src');
      let base64str;
      if (srcAttr && srcAttr.startsWith('data:image')) {
        // Remove o prefixo "data:image/png;base64,"
        base64str = srcAttr.split(',')[1];
        console.log(`[cndt] Base64 extraído do src (${base64str.length} chars)`);
      } else {
        // Fallback: tira screenshot do elemento
        const screenshot = await captchaImg.screenshot({ type: 'png' });
        base64str = screenshot.toString('base64');
        console.log('[cndt] Base64 via screenshot');
      }

      const texto = await resolverCaptchaImagem(base64str);

      // Campo de resposta do captcha
      const campoResposta = page.locator('#idCampoResposta, input[name="resposta"], input[id*="Resposta"]').first();
      await campoResposta.fill(texto);
      console.log(`[cndt] Captcha preenchido com: "${texto}"`);
    } else {
      console.log('[cndt] Sem captcha detectado');
    }

    // Clica no botão de submissão
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}),
      page.locator('input[type="submit"]').first().click(),
    ]);
    await page.waitForTimeout(3000);

    // Verifica erros
    const erros = await page.locator('.rich-messages-marker, .erroMsg, .ui-messages-error-detail').allTextContents();
    if (erros.length > 0 && erros.some(e => e.trim())) {
      throw new Error(erros.filter(e => e.trim()).join(' '));
    }

    const filename = `cndt_${cnpj}_${Date.now()}.pdf`;
    const filePath = path.join(pdfDir, filename);
    await page.pdf({ path: filePath, format: 'A4', printBackground: true });
    console.log(`[cndt] ✅ PDF oficial do TST salvo: ${filename}`);
    return filePath;
  } finally {
    await browser.close();
  }
}

module.exports = { emitirCNDT };
