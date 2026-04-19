const { chromium } = require('playwright');

const portais = [
  // CND Federal — tentando novas URLs
  { nome: 'RFB_nova', url: 'https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/PJ/Emitir' },
  { nome: 'RFB_gov', url: 'https://servicos.receita.fazenda.gov.br/Servicos/certidaointernet/PJ/Emitir' },
  // FGTS — tentando outras rotas
  { nome: 'FGTS_conectividade', url: 'https://conectividade.caixa.gov.br/emissao-crf' },
  { nome: 'FGTS_portal', url: 'https://www.caixa.gov.br/beneficios-trabalhador/fgts/regularidade-fgts/Paginas/default.aspx' },
  // IBAMA — URL que funcionou
  { nome: 'IBAMA', url: 'https://servicos.ibama.gov.br/ctf/publico/areasembargadas/ConsultaPublicaAreasEmbargadas.php' },
  // RJ — Estadual SEFAZ-RJ
  { nome: 'SEFAZ_RJ', url: 'https://www.fazenda.rj.gov.br/sefaz/faces/oracle/webcenter/portalapp/pages/navigation-renderer.jspx?_adf.ctrl-state=1' },
  { nome: 'SEFAZ_RJ2', url: 'https://certidao.fazenda.rj.gov.br/certidao/' },
  // RJ — Municipal Prefeitura Rio
  { nome: 'PREFEITURA_RIO', url: 'https://carioca.rio/servicos/certidao-de-debitos-tributarios/' },
  { nome: 'PREFEITURA_RIO2', url: 'https://www.rio.rj.gov.br/web/smf/exibirconteudo?id=160876' },
];

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  for (const p of portais) {
    const page = await browser.newPage();
    try {
      await page.goto(p.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(2000);
      const titulo = await page.title();
      const finalUrl = page.url();
      const inputs = await page.evaluate(() =>
        Array.from(document.querySelectorAll('input:not([type=hidden]),select')).slice(0,3).map(i=>({
          id: i.id, name: i.name, type: i.type||i.tagName, placeholder: i.placeholder
        }))
      );
      const ok = !titulo.toLowerCase().includes('404') && !titulo.toLowerCase().includes('not found') && !titulo.toLowerCase().includes('azion');
      console.log(`${ok?'✅':'❌'} [${p.nome}] "${titulo.substring(0,50)}"`);
      console.log(`   URL: ${finalUrl.substring(0,80)}`);
      if(inputs.length) console.log(`   Inputs: ${JSON.stringify(inputs)}`);
    } catch(e) {
      console.log(`❌ [${p.nome}] ${e.message.split('\n')[0]}`);
    }
    await page.close();
  }
  await browser.close();
  console.log('\nDiagnóstico 3 concluído!');
})();
