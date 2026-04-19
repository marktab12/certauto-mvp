const https = require('https');
const API_KEY = process.env.TWOCAPTCHA_KEY || '';
function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      let data = '';
      res.on('data', d => (data += d));
      res.on('end', () => resolve(data.trim()));
    }).on('error', reject);
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function resolverCaptcha(siteKey, pageUrl) {
  if (!API_KEY) throw new Error('TWOCAPTCHA_KEY nao configurada no .env');
  console.log('[2captcha] Enviando captcha para resolucao...');
  const submitUrl = `https://2captcha.com/in.php?key=${API_KEY}&method=userrecaptcha&googlekey=${siteKey}&pageurl=${encodeURIComponent(pageUrl)}&json=1`;
  const submitResp = await get(submitUrl);
  let submitData;
  try { submitData = JSON.parse(submitResp); } catch { throw new Error(`2captcha submit invalido: ${submitResp}`); }
  if (submitData.status !== 1) throw new Error(`2captcha erro ao enviar: ${submitData.request}`);
  const captchaId = submitData.request;
  console.log(`[2captcha] ID ${captchaId} aguardando resolucao...`);
  for (let i = 0; i < 24; i++) {
    await sleep(8000);
    const resultUrl = `https://2captcha.com/res.php?key=${API_KEY}&action=get&id=${captchaId}&json=1`;
    const resultResp = await get(resultUrl);
    let resultData;
    try { resultData = JSON.parse(resultResp); } catch { continue; }
    if (resultData.status === 1) { console.log('[2captcha] Captcha resolvido!'); return resultData.request; }
    if (resultData.request !== 'CAPCHA_NOT_READY') throw new Error(`2captcha erro: ${resultData.request}`);
    console.log(`[2captcha] Processando... (${i + 1}/24)`);
  }
  throw new Error('2captcha timeout.');
}
module.exports = { resolverCaptcha };
