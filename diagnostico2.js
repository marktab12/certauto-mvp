const { chromium } = require('playwright');

const portais = [
  { nome: 'CND_Federal', url: 'https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/pj/Emitir' },
  { nome: 'CND_Federal_novo', url: 'https://cnd.rfb.gov.br/pj/emitir' },
  { nome: 'FGTS', url: 'https://www.fgts.gov.br/empregador/index.asp' },
  { nome: 'FGTS_caixa', url: 'https://consulta-crf.caixa.gov.br/consultaRegularidade/pesquisarCnpj' },
  { nome: 'CNDT_novo', url: 'https://cndt-certidao.tst.jus.br/gerarCertidao.faces' },
  { nome: 'CNDT_tst', url: 'https://www.tst.jus.br/certidao' },
  { nome: 'IBAMA', url: 'https://servicos.ibama.gov.br/ctf/publico/areasembargadas/ConsultaPublicaAreasEmbargadas.php' },
  { nome: 'CND_Estadual_SP', url: 'https://www10.fazenda.sp.gov.br/CertidaoNegativaDeb/Pages/EmissaoCertidao.aspx' },
  { nome: 'CND_Municipal_SP', url: 'https://nfp.prefeitura.sp.gov.br/cgi-bin/dscprint.cgi' },
];

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const p of portais) {
    const page = await browser.newPage();
    try {
      await page.goto(p.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(2000);
      const titulo = await page.title();
      const finalUrl = page.url();
      const inputs = await page.evaluate(() =>
        Array.from(document.querySelectorAll('input:not([type=hidden])')).slice(0,3).map(i=>({
          id: i.id, name: i.name, type: i.type, placeholder: i.placeholder
        }))
      );
      const status = titulo.includes('404') || titulo.includes('not found') || titulo.includes('erro') ? '❌' : '✅';
      console.log(`${status} [${p.nome}]`);
      console.log(`   Título: ${titulo.substring(0,60)}`);
      console.log(`   URL final: ${finalUrl.substring(0,80)}`);
      console.log(`   Inputs visíveis: ${JSON.stringify(inputs)}`);
    } catch(e) {
      console.log(`❌ [${p.nome}] ERRO: ${e.message.split('\n')[0]}`);
    }
    await page.close();
  }
  await browser.close();
})();
