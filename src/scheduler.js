'use strict';

const cron = require('node-cron');
const config = require('./config');
const { runOnce } = require('./index');

let executando = false;

async function tick() {
  if (executando) {
    console.warn('[scheduler] Execucao anterior ainda em andamento; pulando este ciclo.');
    return;
  }
  executando = true;
  try {
    await runOnce();
  } catch (err) {
    // Nao derruba o processo: apenas loga e espera o proximo ciclo.
    console.error(
      '[scheduler][erro]',
      err.response ? err.response.data || err.message : err.message,
    );
  } finally {
    executando = false;
  }
}

if (!cron.validate(config.schedule.cron)) {
  console.error(`[scheduler] CRON_SCHEDULE invalido: "${config.schedule.cron}"`);
  process.exit(1);
}

console.log(
  `[scheduler] Iniciado. Agenda: "${config.schedule.cron}" ` +
    `(timezone ${config.schedule.timezone}). Rodando o 1o ciclo agora...`,
);

// Roda imediatamente uma vez e depois segue o cron.
tick();

cron.schedule(config.schedule.cron, tick, {
  timezone: config.schedule.timezone,
});
