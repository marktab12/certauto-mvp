const cron = require('node-cron');
const { verificarVencimentos } = require('./automation/runner');

function iniciarScheduler() {
  // Executa todo dia às 07:00
  cron.schedule('0 7 * * *', async () => {
    console.log('[scheduler] Verificando vencimentos:', new Date().toLocaleString('pt-BR'));
    try {
      await verificarVencimentos();
      console.log('[scheduler] Ciclo concluído.');
    } catch (err) {
      console.error('[scheduler] Erro no ciclo:', err.message);
    }
  });

  console.log('[scheduler] Agendado — verificação diária às 07:00.');
}

module.exports = { iniciarScheduler };
