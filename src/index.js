'use strict';

const config = require('./config');
const { fetchUnidades } = require('./cvcrm');
const { getClients, ensureSpreadsheet, writeTab } = require('./sheets');
const { buildUnidadesTable, buildResumoTable } = require('./transform');

/**
 * Executa um ciclo completo:
 *  1. Busca unidades na API CVDW
 *  2. Transforma em tabelas (Unidades + Resumo)
 *  3. Escreve no Google Sheets
 */
async function runOnce() {
  const inicio = Date.now();
  console.log(`[${new Date().toISOString()}] Iniciando atualizacao...`);

  // 1. API
  const unidades = await fetchUnidades();
  console.log(`[cvcrm] ${unidades.length} unidades recebidas.`);

  // 2. Transform
  const tabelaUnidades = buildUnidadesTable(unidades);
  const tabelaResumo = buildResumoTable(unidades);

  // 3. Sheets
  const { sheets, drive } = await getClients();
  const spreadsheetId = await ensureSpreadsheet(sheets, drive);

  await writeTab(sheets, spreadsheetId, config.google.tabResumo, tabelaResumo);
  await writeTab(sheets, spreadsheetId, config.google.tabUnidades, tabelaUnidades);

  const seg = ((Date.now() - inicio) / 1000).toFixed(1);
  console.log(
    `[ok] Planilha atualizada (${unidades.length} unidades) em ${seg}s. ` +
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
  );
  return { spreadsheetId, total: unidades.length };
}

// Execucao direta: `node src/index.js`
if (require.main === module) {
  runOnce()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[erro]', err.response ? err.response.data || err.message : err.message);
      process.exit(1);
    });
}

module.exports = { runOnce };
