// Pure filtering over normalised Luanda records (admin panel). No storage or network.
import { describeEnvelope } from './answerLabels.js';

const cache = new WeakMap();

/** Cached per-record view: municipality label and lower-cased searchable text. */
export function enrich(record) {
  let e = cache.get(record);
  if (!e) {
    const rows = describeEnvelope(record.envelope);
    const mun = record.envelope?.answers?.find((a) => a.template_id === 'municipality' || a.template_id === 'seller_municipality'
      || a.id === 'municipality' || a.id === 'seller_municipality');
    e = {
      municipality: mun?.answer?.label ?? '–',
      text: rows.map((r) => `${r.question} ${r.answer}`).join(' ').toLowerCase(),
    };
    cache.set(record, e);
  }
  return e;
}

// Daily reporting always uses Angola time (WAT, UTC+1, no DST), never the browser's zone.
export const REPORT_TZ = 'Africa/Luanda';
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: REPORT_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
/** YYYY-MM-DD of an instant in Angola time. */
export const localDay = (iso) => dayFmt.format(new Date(iso));
/** Shifts a YYYY-MM-DD by whole days (calendar arithmetic, zone independent). */
export const shiftDay = (day, delta) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

/** @returns {{from: string|null, to: string|null}} Angola-time YYYY-MM-DD bounds for a preset. */
export function presetRange(preset, now = new Date()) {
  const day = (offset) => shiftDay(localDay(now.toISOString()), -offset);
  if (preset === 'today') return { from: day(0), to: day(0) };
  if (preset === '7d') return { from: day(6), to: day(0) };
  if (preset === '30d') return { from: day(29), to: day(0) };
  return { from: null, to: null };
}

export const EMPTY_FILTERS = Object.freeze({
  survey: '', preset: 'all', from: null, to: null, municipality: '', interviewer: '', flaggedOnly: false, text: '',
});

export function applyFilters(records, f, { flags = new Map() } = {}) {
  const q = (f.text || '').trim().toLowerCase();
  return records.filter((r) => {
    if (f.survey && r.survey_type !== f.survey) return false;
    const day = localDay(r.completed_at);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (f.interviewer && (r.owner_id || r.interviewer) !== f.interviewer) return false;
    if (f.municipality && enrich(r).municipality !== f.municipality) return false;
    if (f.flaggedOnly && !(flags.get(r.survey_id)?.length)) return false;
    if (q && !`${r.survey_id} ${r.interviewer} ${r.owner_id} ${enrich(r).text}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

const tally = (items) => {
  const m = new Map();
  for (const [key, label] of items) {
    const cur = m.get(key) ?? { key, label, count: 0 };
    cur.count += 1;
    m.set(key, cur);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
};

/** Option lists with counts for the filter selects. */
export function facets(records) {
  return {
    interviewers: tally(records.map((r) => [r.owner_id || r.interviewer, r.interviewer || r.owner_id])),
    municipalities: tally(records.map((r) => [enrich(r).municipality, enrich(r).municipality])),
  };
}

export function activeFilterCount(f) {
  return ['survey', 'municipality', 'interviewer', 'text'].filter((k) => f[k]).length
    + (f.preset !== 'all' ? 1 : 0) + (f.flaggedOnly ? 1 : 0);
}

/** Plain-text summary of active filters, written into export definition sheets. Never includes free text. */
export function describeFilters(f, extra = '') {
  const parts = [];
  if (f.survey) parts.push(`inquérito=${f.survey}`);
  if (f.preset && f.preset !== 'all') parts.push(f.preset === 'custom' ? `período=${f.from ?? ''}..${f.to ?? ''}` : `período=${f.preset}`);
  if (f.municipality) parts.push(`município=${f.municipality}`);
  if (f.interviewer) parts.push('entrevistador filtrado');
  if (f.flaggedOnly) parts.push('só sinalizados');
  if (f.text) parts.push('pesquisa de texto activa');
  if (extra) parts.push(extra);
  return parts.join('; ');
}
