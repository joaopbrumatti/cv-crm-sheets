'use strict';

const axios = require('axios');
const config = require('./config');

/**
 * Cliente da API CVDW (CV Data Warehouse) do CV CRM.
 *
 * Documentacao: a API CVDW usa autenticacao por headers `email` e `token`,
 * URL base no formato https://{subdominio}.cvcrm.com.br/api/v1/cvdw/
 * e paginacao via os parametros `pagina` e `registros_por_pagina`.
 *
 * Caso o subdominio do seu cliente use um host diferente (ex: bi.cvcrm.com.br),
 * ajuste BASE_URL abaixo.
 */
const BASE_URL = `https://${config.cvcrm.subdomain}.cvcrm.com.br/api/v1/cvdw`;

const http = axios.create({
  baseURL: BASE_URL,
  timeout: 60000,
  headers: {
    email: config.cvcrm.email,
    token: config.cvcrm.token,
    Accept: 'application/json',
  },
});

/**
 * A resposta do CVDW costuma vir como:
 * { total_de_registros, pagina, total_de_paginas, registros_por_pagina, dados: [...] }
 * Mas o array de dados as vezes vem sob outra chave. Esta funcao localiza o array.
 */
function extractRows(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  if (Array.isArray(payload.dados)) return payload.dados;
  if (Array.isArray(payload.registros)) return payload.registros;
  if (Array.isArray(payload.unidades)) return payload.unidades;
  // fallback: primeiro array encontrado no objeto
  const arr = Object.values(payload).find((v) => Array.isArray(v));
  return arr || [];
}

function extractTotalPages(payload, pageSize) {
  if (payload && typeof payload === 'object') {
    if (payload.total_de_paginas) return Number(payload.total_de_paginas);
    if (payload.total_de_registros) {
      return Math.max(1, Math.ceil(Number(payload.total_de_registros) / pageSize));
    }
  }
  return null;
}

/**
 * Busca TODAS as unidades, paginando ate o fim.
 * @returns {Promise<Array<object>>}
 */
async function fetchUnidades() {
  const pageSize = config.cvcrm.pageSize;
  const all = [];
  let pagina = 1;
  let totalPaginas = null;

  // Limite de seguranca para evitar loop infinito.
  const MAX_PAGINAS = 1000;

  do {
    const { data } = await http.get(config.cvcrm.endpoint, {
      params: {
        pagina,
        registros_por_pagina: pageSize,
      },
    });

    const rows = extractRows(data);
    all.push(...rows);

    if (totalPaginas === null) {
      totalPaginas = extractTotalPages(data, pageSize);
    }

    // Se nao soubermos o total, paramos quando uma pagina vier menor que o pageSize.
    if (totalPaginas === null && rows.length < pageSize) break;

    pagina += 1;
  } while (
    (totalPaginas === null || pagina <= totalPaginas) &&
    pagina <= MAX_PAGINAS
  );

  return all;
}

module.exports = { fetchUnidades, BASE_URL };
