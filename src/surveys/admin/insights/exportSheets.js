// Builds Excel workbooks for a metric, a cross table or the team table. Local only: nothing is
// sent anywhere. Every workbook carries a "Definição" sheet with the base, eligibility, filters
// and generation time, so a spreadsheet never travels without its denominator.
import * as XLSX from 'xlsx';

const lab = (row, t) => (row.labelKey ? t(`luanda.admin.insights.labels.${row.labelKey}`) : row.label);

export function workbookBytes(sheets) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s.rows), s.name.slice(0, 31));
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}

export const definitionSheet = (pairs, { filters, now = new Date() } = {}) => ({
  name: 'Definição',
  rows: [['Campo', 'Valor'], ...pairs, ['Filtros activos', filters || '—'], ['Gerado em (UTC)', now.toISOString()],
    ['Nota', 'Proporções entre os inquiridos; não representam quota de mercado.']],
});

export function metricSheets(metric, { t, title, eligibility, filters, now }) {
  const def = definitionSheet([
    ['Indicador', title], ['Elegíveis (base)', metric.base], ['Respondentes', metric.answered],
    ['Sem resposta / não aplicável', metric.missing], ['Regra de elegibilidade', eligibility],
  ], { filters, now });
  if (metric.stats !== undefined) {
    const s = metric.stats;
    return [{ name: 'Dados', rows: [['Mínimo', 'Mediana', 'Máximo', 'Grátis (0)'], s ? [s.min, s.median, s.max, metric.zeroCount] : ['', '', '', '']] }, def];
  }
  return [{ name: 'Dados', rows: [['Categoria', 'Contagem', '% dos respondentes'], ...metric.rows.map((r) => [lab(r, t), r.count, r.pct ?? ''])] }, def];
}

export function crossSheets(table, { t, title, filters, now }) {
  const head = ['', 'n (base da linha)', ...table.cols.map((c) => lab(c, t))];
  const rows = table.rows.map((r) => [lab(r, t), r.n, ...r.cells.map((c) => `${c.count} (${c.pct ?? 0}%)`)]);
  return [
    { name: 'Dados', rows: [head, ...rows] },
    definitionSheet([['Cruzamento', title], ['Entrevistas na base', table.base], ['Com ambas as respostas', table.both], ['Excluídas por falta de resposta', table.excluded],
      ['Regra', '% calculada sobre a base de cada linha (entrevistas com ambas as respostas)']], { filters, now }),
  ];
}

export function teamSheets(rows, { filters, now }) {
  const head = ['Entrevistador', 'Entrevistas', 'Hoje', 'Dias activos', 'Média por dia activo', 'Média por dia de calendário', 'Sinalizadas', '% sinalizadas', 'Duração mediana (s)', 'Última entrevista'];
  return [
    { name: 'Dados', rows: [head, ...rows.map((r) => [r.name, r.interviews, r.today, r.activeDays, r.avgPerActiveDay, r.avgPerCalendarDay, r.flaggedInterviews, r.flaggedPct ?? '', r.medianDurationS ?? '', r.lastInterviewAt ?? ''])] },
    definitionSheet([['Média por dia activo', 'entrevistas / dias com pelo menos uma entrevista'], ['Média por dia de calendário', 'entrevistas / dias entre a primeira e a última entrevista (inclusive), hora de Angola'],
      ['Sinalizadas', 'entrevistas únicas com pelo menos uma sinalização; é um pedido de revisão, não uma conclusão']], { filters, now }),
  ];
}
