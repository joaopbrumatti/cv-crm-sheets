'use strict';

require('dotenv').config();

function required(name) {
  const v = process.env[name];
  if (!v || !String(v).trim()) {
    throw new Error(
      `Variavel de ambiente obrigatoria ausente: ${name}. ` +
        `Copie .env.example para .env e preencha.`,
    );
  }
  return String(v).trim();
}

function optional(name, fallback) {
  const v = process.env[name];
  return v && String(v).trim() ? String(v).trim() : fallback;
}

function parseList(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const config = {
  cvcrm: {
    subdomain: required('CVCRM_SUBDOMAIN'),
    email: required('CVCRM_EMAIL'),
    token: required('CVCRM_TOKEN'),
    endpoint: optional('CVCRM_ENDPOINT', '/unidades'),
    pageSize: Number(optional('CVCRM_PAGE_SIZE', '500')),
  },
  google: {
    credentialsPath: optional(
      'GOOGLE_CREDENTIALS_PATH',
      './credentials/service-account.json',
    ),
    spreadsheetId: optional('SPREADSHEET_ID', ''),
    shareWithEmail: optional('SHARE_WITH_EMAIL', ''),
    tabUnidades: optional('SHEET_TAB_UNIDADES', 'Unidades'),
    tabResumo: optional('SHEET_TAB_RESUMO', 'Resumo'),
  },
  rules: {
    // Codigos do campo situacao_mapa_disponibilidade considerados "disponivel".
    // 1 = Disponivel (padrao). Veja MAPA_LABELS em transform.js.
    codigosDisponiveis: parseList(optional('CODIGOS_DISPONIVEIS', '1')),
  },
  schedule: {
    cron: optional('CRON_SCHEDULE', '*/20 * * * *'),
    timezone: optional('TIMEZONE', 'America/Sao_Paulo'),
  },
};

module.exports = config;
