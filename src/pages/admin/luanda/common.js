export const SURVEY_NAME = { luanda_customer: 'Clientes', luanda_retail: 'Pontos de venda' };
export const fmt = (iso) => (iso ? new Date(iso).toLocaleString('pt-PT') : '–');
export const fmtDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' });
