'use strict';

const config = require('./config');

/** Pega o primeiro campo nao-vazio dentre varios nomes possiveis. */
function pick(obj, ...keys) {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
      return obj[k];
    }
  }
  return '';
}

/**
 * Codigos do "mapa de disponibilidade" do CV CRM
 * (campo situacao_mapa_disponibilidade), decodificados a partir dos dados reais
 * do cliente Ecocil:
 *   1 = Disponivel | 2 = Reservada | 3 = Vendida | 4 = Bloqueada | 5 = Reservada
 */
const MAPA_LABELS = {
  '1': 'Disponivel',
  '2': 'Reservada',
  '3': 'Vendida',
  '4': 'Bloqueada',
  '5': 'Reservada',
};

/** Codigos considerados disponiveis para venda (configuravel via .env). */
const CODIGOS_DISPONIVEIS = new Set(config.rules.codigosDisponiveis);

function getCodigoMapa(u) {
  const v = u.situacao_mapa_disponibilidade;
  return v === undefined || v === null ? '' : String(v).trim();
}

/** Uma unidade esta disponivel para venda? */
function isDisponivel(u) {
  return CODIGOS_DISPONIVEIS.has(getCodigoMapa(u));
}

/** Rotulo legivel da situacao da unidade, enriquecido com motivo/nome quando houver. */
function getSituacaoLabel(u) {
  const code = getCodigoMapa(u);
  let label = MAPA_LABELS[code] || (code ? `Codigo ${code}` : 'Indefinida');
  const nome = pick(u, 'situacao_reservada_nomesituacao');
  if (u.situacao_bloqueada === 'S') {
    const motivo = pick(u, 'situacao_bloqueada_motivo');
    if (motivo) label = `${label} (${motivo})`;
  } else if (nome) {
    label = `${label} - ${nome}`;
  }
  return label;
}

/** Cabecalho da aba de Unidades. */
const HEADER = [
  'Empreendimento',
  'Etapa',
  'Bloco',
  'Unidade',
  'Tipologia',
  'Tipo',
  'Area priv. (m2)',
  'Valor',
  'Situacao',
  'Disponivel p/ venda',
  'ID Unidade',
];

const I = Object.fromEntries(HEADER.map((h, i) => [h, i]));

/** Converte uma unidade da API CVDW (/unidades) em uma linha da planilha. */
function unidadeToRow(u) {
  return [
    pick(u, 'nome_empreendimento', 'empreendimento'),
    pick(u, 'etapa'),
    pick(u, 'bloco'),
    pick(u, 'nome', 'unidade', 'numero'),
    pick(u, 'tipologia'),
    pick(u, 'tipo'),
    pick(u, 'area_privativa', 'area'),
    pick(u, 'valor', 'valor_avaliacao'),
    getSituacaoLabel(u),
    isDisponivel(u) ? 'Sim' : 'Nao',
    pick(u, 'idunidade', 'id_unidade', 'id'),
  ];
}

/** Monta as linhas (incluindo cabecalho) da aba de Unidades. */
function buildUnidadesTable(unidades) {
  const rows = unidades.map(unidadeToRow);
  // Ordena: disponiveis primeiro, depois por empreendimento e unidade.
  rows.sort((a, b) => {
    if (a[I['Disponivel p/ venda']] !== b[I['Disponivel p/ venda']]) {
      return a[I['Disponivel p/ venda']] === 'Sim' ? -1 : 1;
    }
    const ea = String(a[I.Empreendimento]);
    const eb = String(b[I.Empreendimento]);
    if (ea !== eb) return ea.localeCompare(eb, 'pt-BR');
    return String(a[I.Unidade]).localeCompare(String(b[I.Unidade]), 'pt-BR', {
      numeric: true,
    });
  });
  return [HEADER, ...rows];
}

/**
 * Tabela-resumo: total / disponiveis / indisponiveis por empreendimento,
 * mais a contagem por situacao e o horario da ultima atualizacao.
 */
function buildResumoTable(unidades) {
  const porEmp = new Map();
  const porSituacao = new Map();

  for (const u of unidades) {
    const emp = pick(u, 'nome_empreendimento', 'empreendimento') || '(sem empreendimento)';
    const disp = isDisponivel(u);
    const sit = getSituacaoLabel(u);

    if (!porEmp.has(emp)) porEmp.set(emp, { total: 0, disp: 0, indisp: 0 });
    const e = porEmp.get(emp);
    e.total += 1;
    if (disp) e.disp += 1;
    else e.indisp += 1;

    // Resumo por situacao usa so o rotulo base (sem motivo entre parenteses).
    const base = sit.split(' (')[0].split(' - ')[0];
    porSituacao.set(base, (porSituacao.get(base) || 0) + 1);
  }

  const agora = new Date().toLocaleString('pt-BR', { timeZone: config.schedule.timezone });

  const out = [];
  out.push([`Ultima atualizacao: ${agora}`, '', '', '']);
  out.push([]);
  out.push(['Empreendimento', 'Total', 'Disponiveis', 'Indisponiveis']);

  let tTotal = 0;
  let tDisp = 0;
  let tIndisp = 0;
  for (const [emp, e] of [...porEmp.entries()].sort((a, b) =>
    a[0].localeCompare(b[0], 'pt-BR'),
  )) {
    out.push([emp, e.total, e.disp, e.indisp]);
    tTotal += e.total;
    tDisp += e.disp;
    tIndisp += e.indisp;
  }
  out.push(['TOTAL GERAL', tTotal, tDisp, tIndisp]);

  out.push([]);
  out.push(['Contagem por situacao', 'Qtd']);
  for (const [s, q] of [...porSituacao.entries()].sort((a, b) => b[1] - a[1])) {
    out.push([s, q]);
  }

  return out;
}

module.exports = { buildUnidadesTable, buildResumoTable, isDisponivel, HEADER };
