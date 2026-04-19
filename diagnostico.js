const { chromium } = require('playwright');
const fs = require('fs');

const portais = [
  { nome: 'CND Federal', url: 'https://solucoes.receita.fazenda.gov.br/Servicos/certidaointernet/PJ/Emitir' },
  { nome: 'FGTS', url: 'https://consulta-crf.caixa.gov.br/consultaRegularidade/pesquisarCnpj.asp' },
  { nome: 'CNDT', url: 'https://cndt.tst.jus.br/CNDT/visualizarPesquisaEmpregador.do?parametros.tipoPesquisa=1' },
  { nome: 'IBAMA', url: 'https://servicos.ibama.gov.br/ctf/publico/areasembargadas/ConsultaPublicaAreasEmbargadas.php' },
  { nome: 'CND Estadual SP', url: 'https://www.fazenda.sp.gov.br/CNDPJ/Paginas/CND.aspx' },
  { nome: 'CND Municipal SP', url: 'https://notadomilhao.prefeitura.sp.gov.br/contribuinte/CertidaoNegativa' },
];

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  for (const p of portais) {
    const page = await browser.newPage();
    try {
      console.log(`\n[${p.nome}] Acessando ${p.url}`);
      await page.goto(p.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForTimeout(3000);
      const finalUrl = page.url();
      const titulo = await page.title();
      await page.screenshot({ path: `/tmp/shot_${p.nome.replace(/\s/g,'_')}.png`, fullPage: false });
      // Tenta encontrar inputs
      const inputs = await page.locator('input').count();
      console.log(`  URL final: ${finalUrl}`);
      console.log(`  Título: ${titulo}`);
      console.log(`  Inputs encontrados: ${inputs}`);
      // Lista os inputs disponíveis
      const inputInfo = await page.evaluate(() =>
        Array.from(document.querySelectorAll('input')).slice(0,5).map(i=>({
          id: i.id, name: i.name, type: i.type, placeholder: i.placeholder
        }))
      );
      console.log(`  Inputs:`, JSON.stringify(inputInfo));
    } catch(e) {
      console.log(`  ERRO: ${e.message.split('\n')[0]}`);
    }
    await page.close();
  }
  await browser.close();
  console.log('\nDiagnóstico concluído!');
})();
