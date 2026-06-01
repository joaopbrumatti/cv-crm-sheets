'use strict';

const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const config = require('./config');

const STATE_PATH = path.resolve(__dirname, '..', '.state.json');

const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive',
];

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch (_) {
    return {};
  }
}

function writeState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function getAuth() {
  const credPath = path.resolve(__dirname, '..', config.google.credentialsPath);
  if (!fs.existsSync(credPath)) {
    throw new Error(
      `Credenciais da Service Account nao encontradas em: ${credPath}\n` +
        `Baixe o JSON da conta de servico (Google Cloud) e salve nesse caminho ` +
        `(ou ajuste GOOGLE_CREDENTIALS_PATH no .env).`,
    );
  }
  return new google.auth.GoogleAuth({ keyFile: credPath, scopes: SCOPES });
}

async function getClients() {
  const auth = getAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const drive = google.drive({ version: 'v3', auth });
  return { sheets, drive };
}

/**
 * Garante que existe uma planilha de destino. Ordem de prioridade:
 *  1. SPREADSHEET_ID do .env
 *  2. ID salvo em .state.json (de uma criacao anterior)
 *  3. Cria uma nova, compartilha e salva o ID em .state.json
 *
 * @returns {Promise<string>} spreadsheetId
 */
async function ensureSpreadsheet(sheets, drive) {
  const fromEnv = config.google.spreadsheetId;
  if (fromEnv) return fromEnv;

  const state = readState();
  if (state.spreadsheetId) return state.spreadsheetId;

  // Cria nova planilha com as duas abas.
  const created = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: 'CV CRM - Unidades (atualizacao automatica)' },
      sheets: [
        { properties: { title: config.google.tabResumo } },
        { properties: { title: config.google.tabUnidades } },
      ],
    },
  });

  const spreadsheetId = created.data.spreadsheetId;
  const url = created.data.spreadsheetUrl;

  // Compartilha com o email informado para aparecer no Drive do usuario.
  if (config.google.shareWithEmail) {
    try {
      await drive.permissions.create({
        fileId: spreadsheetId,
        requestBody: {
          type: 'user',
          role: 'writer',
          emailAddress: config.google.shareWithEmail,
        },
        sendNotificationEmail: true,
      });
    } catch (e) {
      console.warn(
        `[sheets] Planilha criada, mas falhou ao compartilhar com ` +
          `${config.google.shareWithEmail}: ${e.message}`,
      );
    }
  }

  writeState({ spreadsheetId, spreadsheetUrl: url, createdAt: new Date().toISOString() });
  console.log(`[sheets] Planilha criada: ${url}`);
  return spreadsheetId;
}

/** Garante que uma aba existe; cria se faltar. */
async function ensureTab(sheets, spreadsheetId, title) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const exists = (meta.data.sheets || []).some(
    (s) => s.properties && s.properties.title === title,
  );
  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title } } }],
      },
    });
  }
}

/**
 * Sobrescreve o conteudo de uma aba com a matriz `values`.
 * Limpa o range antigo antes para nao deixar linhas orfas.
 */
async function writeTab(sheets, spreadsheetId, title, values) {
  await ensureTab(sheets, spreadsheetId, title);

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${title}`,
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${title}!A1`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values },
  });
}

module.exports = {
  getClients,
  ensureSpreadsheet,
  writeTab,
  readState,
};
