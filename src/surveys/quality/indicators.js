// Supervisor quality indicators over normalised records. Pure, no I/O.
// FLAGS ONLY: nothing here rejects, deletes or changes a record. A flag means
// "a person should look", and revisits to the same outlet are legitimate.

import { closeFixes, haversineMeters } from './geo.js';
import { THRESHOLDS } from './thresholds.js';

export const FLAG_CODES = Object.freeze([
  'short_duration', 'gps_missing', 'gps_low_accuracy', 'gps_accuracy_warning', 'photo_missing',
  'possible_duplicate_phone', 'possible_duplicate_location', 'impossible_travel',
  'overlapping_interviews', 'too_many_per_hour', 'straight_lining', 'collected_while_mode_unknown',
]);

export const FLAG_MESSAGES = Object.freeze({
  short_duration: 'Entrevista muito curta',
  gps_missing: 'Sem localização GPS',
  gps_low_accuracy: 'Precisão do GPS insuficiente',
  gps_accuracy_warning: 'Precisão do GPS moderada',
  photo_missing: 'Sem fotografia',
  possible_duplicate_phone: 'Possível duplicado: mesmo telefone do vendedor',
  possible_duplicate_location: 'Possível duplicado: localização muito próxima',
  impossible_travel: 'Deslocação improvável entre entrevistas',
  overlapping_interviews: 'Entrevistas sobrepostas do mesmo entrevistador',
  too_many_per_hour: 'Demasiadas entrevistas numa hora',
  straight_lining: 'Respostas idênticas em todas as operadoras',
  collected_while_mode_unknown: 'Recolhido com estado da campanha desconhecido',
});

const ms = (iso) => Date.parse(iso);
const answerOf = (rec, id) => rec.envelope?.answers?.find((a) => a.id === id)?.answer;
const entriesOf = (rec, templateId) => (rec.envelope?.answers ?? []).filter((a) => (a.template_id ?? a.id) === templateId);
const gpsOf = (rec) => {
  const g = answerOf(rec, 'gps');
  return g && g.status === 'captured' ? g : null;
};
const durationS = (rec) => (ms(rec.completed_at) - ms(rec.started_at)) / 1000;

function stripCodes(cell) {
  return Object.fromEntries(Object.entries(cell).map(([k, v]) => [k, v && typeof v === 'object' && 'code' in v ? v.code : v]));
}

function straightLining(rec, th) {
  if (rec.survey_type === 'luanda_customer') {
    const sat = entriesOf(rec, 'satisfaction').map((e) => e.answer?.code ?? e.answer);
    return sat.length >= th.minOperatorsStraightLining && sat.every((v) => v === sat[0]);
  }
  const grids = entriesOf(rec, 'daily_sales').map((e) => JSON.stringify(stripCodes(e.answer ?? {})));
  return grids.length >= 2 && grids.every((g) => g === grids[0]);
}

function perRecordFlags(rec, th) {
  const flags = [];
  const add = (code, extra = {}) => flags.push({ code, message: FLAG_MESSAGES[code], ...extra });

  const d = durationS(rec);
  if (Number.isFinite(d) && d < (th.shortSeconds[rec.survey_type] ?? 0)) add('short_duration', { detail: `${Math.round(d)} s` });

  if (rec.survey_type === 'luanda_retail') {
    const g = gpsOf(rec);
    if (!g) add('gps_missing');
    else if (g.accuracy_m > th.gps.warnUntilM) add('gps_low_accuracy', { detail: `±${Math.round(g.accuracy_m)} m` });
    else if (g.accuracy_m > th.gps.acceptM) add('gps_accuracy_warning', { detail: `±${Math.round(g.accuracy_m)} m` });
    const photo = answerOf(rec, 'branding_photo');
    if (!photo || !photo.attachment_id) add('photo_missing');
  }
  if (straightLining(rec, th)) add('straight_lining');
  if (rec.collected_while_mode_unknown) add('collected_while_mode_unknown');
  return flags;
}

function groupBy(items, keyFn) {
  const m = new Map();
  for (const it of items) {
    const k = keyFn(it);
    if (k == null) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(it);
  }
  return m;
}

/**
 * @param {Array} records normalised {survey_id, survey_type, owner_id, interviewer, started_at, completed_at, envelope, ...}
 * @returns {Map<string, Array<{code, message, detail?, related?}>>} flags by survey_id (every record has an entry)
 */
export function computeFlags(records, th = THRESHOLDS) {
  const out = new Map(records.map((r) => [r.survey_id, perRecordFlags(r, th)]));
  const add = (id, code, extra = {}) => out.get(id).push({ code, message: FLAG_MESSAGES[code], ...extra });
  const retail = records.filter((r) => r.survey_type === 'luanda_retail');

  // Same seller phone in more than one interview (possibly different interviewers).
  for (const group of groupBy(retail, (r) => answerOf(r, 'seller_phone') || null).values()) {
    if (group.length < 2) continue;
    for (const r of group) add(r.survey_id, 'possible_duplicate_phone', { related: group.filter((o) => o !== r).map((o) => o.survey_id) });
  }

  // Locations within the radius (only reliable fixes are compared).
  const withGps = retail.map((r) => ({ r, g: gpsOf(r) })).filter((x) => x.g);
  for (let i = 0; i < withGps.length; i += 1) {
    const related = [];
    for (let j = 0; j < withGps.length; j += 1) {
      if (i !== j && closeFixes(withGps[i].g, withGps[j].g, th.duplicateRadiusM, th.gps.warnUntilM)) related.push(withGps[j].r.survey_id);
    }
    if (related.length) add(withGps[i].r.survey_id, 'possible_duplicate_location', { related });
  }

  // Per interviewer: travel plausibility, overlaps, volume.
  for (const list of groupBy(records, (r) => r.owner_id).values()) {
    const sorted = [...list].sort((a, b) => ms(a.started_at) - ms(b.started_at));
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      if (ms(cur.started_at) < ms(prev.completed_at)) {
        add(cur.survey_id, 'overlapping_interviews', { related: [prev.survey_id] });
        continue;
      }
      const a = gpsOf(prev);
      const b = gpsOf(cur);
      if (!a || !b) continue;
      const metres = haversineMeters(a, b);
      const hours = (ms(cur.started_at) - ms(prev.completed_at)) / 3_600_000;
      if (metres > th.minTravelM && (hours <= 0 || metres / 1000 / hours > th.maxSpeedKmh)) {
        add(cur.survey_id, 'impossible_travel', { related: [prev.survey_id], detail: `${(metres / 1000).toFixed(1)} km` });
      }
    }
    const byEnd = [...list].sort((a, b) => ms(a.completed_at) - ms(b.completed_at));
    for (let i = 0; i < byEnd.length; i += 1) {
      const windowEnd = ms(byEnd[i].completed_at);
      const inHour = byEnd.filter((r) => ms(r.completed_at) <= windowEnd && ms(r.completed_at) > windowEnd - 3_600_000);
      if (inHour.length > th.maxPerHour) add(byEnd[i].survey_id, 'too_many_per_hour', { detail: `${inHour.length}/h` });
    }
  }
  return out;
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function summarizeByInterviewer(records, flagsById) {
  const rows = [];
  for (const [owner, list] of groupBy(records, (r) => r.owner_id)) {
    const flagCounts = {};
    let flagged = 0;
    for (const r of list) {
      const f = flagsById.get(r.survey_id) ?? [];
      if (f.length) flagged += 1;
      for (const x of f) flagCounts[x.code] = (flagCounts[x.code] ?? 0) + 1;
    }
    rows.push({
      owner_id: owner,
      interviewer: list.find((r) => r.interviewer)?.interviewer ?? owner,
      submitted: list.length,
      flagged,
      flaggedPct: Math.round((flagged / list.length) * 100),
      flagCounts,
      medianDurationS: median(list.map(durationS).filter(Number.isFinite)),
    });
  }
  return rows.sort((a, b) => b.flaggedPct - a.flaggedPct || b.submitted - a.submitted);
}

/** Counts per survey type and municipality; adds target/remaining only when quotas are supplied (D10). */
export function quotaBalance(records, quotas = {}) {
  const counts = {};
  for (const r of records) {
    const mun = answerOf(r, r.survey_type === 'luanda_retail' ? 'seller_municipality' : 'municipality');
    const code = mun?.code ?? 'UNKNOWN';
    const key = `${r.survey_type}:${code}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return Object.entries(counts).map(([key, count]) => {
    const target = quotas[key];
    return { key, count, target: target ?? null, remaining: target == null ? null : Math.max(0, target - count) };
  }).sort((a, b) => a.key.localeCompare(b.key));
}
