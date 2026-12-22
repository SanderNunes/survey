/** Outlet type label of a retail interview, or null. */
export const outletLabel = (rec) => rec.envelope?.answers?.find((a) => a.id === 'outlet_type')?.answer?.label ?? null;

export const SURVEY_NAME = { luanda_customer: 'Clientes', luanda_retail: 'Pontos de venda' };
export const fmt = (iso) => (iso ? new Date(iso).toLocaleString('pt-PT') : '–');
export const fmtDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' });
const seconds = (r) => Math.round((Date.parse(r.completed_at) - Date.parse(r.started_at)) / 1000);
const pad = (n) => String(n).padStart(2, '0');
/**
 * Interview duration (first answer to submission): m:ss, then "2h 05m", then "2d 13h";
 * "–" when the times are unusable.
 */
export const dur = (r) => {
  const s = seconds(r);
  if (!Number.isFinite(s)) return '–';
  if (s >= 86400) return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${pad(Math.floor((s % 3600) / 60))}m`;
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
};
/** An hour or more is more likely a draft finished later than one long sitting. */
export const isLongDuration = (r) => seconds(r) >= 3600;
