const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  await page.goto('https://servicos.ibama.gov.br/ctf/publico/areasembargadas/ConsultaPublicaAreasEmbargadas.php', 
    { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3000);

  // Lista todos inputs e selects
  const campos = await page.evaluate(() =>
    Array.from(document.querySelectorAll('input, select, textarea')).map(el => ({
      tag: el.tagName, id: el.id, name: el.name, type: el.type,
      placeholder: el.placeholder, value: el.value,
      visible: el.offsetParent !== null
    }))
  );
  console.log('CAMPOS:', JSON.stringify(campos, null, 2));
  console.log('URL final:', page.url());
  console.log('Título:', await page.title());
  
  await browser.close();
})();
