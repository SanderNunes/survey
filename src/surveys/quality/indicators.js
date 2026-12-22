// Supervisor quality indicators over normalised records. Pure, no I/O.
// FLAGS ONLY: nothing here rejects, deletes or changes a record. A flag means
// "a person should look", and revisits to the same outlet are legitimate.

import { closeFixes, haversineMeters } from './geo.js';
import { THRESHOLDS } from './thresholds.js';

export const FLAG_CODES = Object.freeze([
  'invalid_times', 'short_duration', 'gps_missing', 'gps_low_accuracy', 'gps_accuracy_warning', 'photo_missing',
  'possible_duplicate_phone', 'possible_duplicate_location', 'impossible_travel',
  'overlapping_interviews', 'too_many_per_hour', 'straight_lining', 'collected_while_mode_unknown',
]);

export const FLAG_MESSAGES = Object.freeze({
  invalid_times: 'Registos de hora inválidos',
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
const byId = (a, b) => String(a.survey_id).localeCompare(String(b.survey_id));
const ids = (list) => list.map((r) => r.survey_id).sort();

/** The GPS answer when its coordinates are usable, otherwise null. */
const fixOf = (rec) => {
  const g = gpsOf(rec);
  return g && Number.isFinite(g.latitude) && Number.isFinite(g.longitude)
    && Math.abs(g.latitude) <= 90 && Math.abs(g.longitude) <= 180 ? g : null;
};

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
  const limit = th.shortSeconds[rec.survey_type] ?? 0;
  if (d < 0) add('invalid_times', { evidence: { startedAt: rec.started_at, completedAt: rec.completed_at } });
  else if (d < limit) add('short_duration', { detail: `${Math.round(d)} s`, evidence: { durationS: Math.round(d), thresholdS: limit } });

  if (rec.survey_type === 'luanda_retail') {
    const g = gpsOf(rec);
    if (!g) add('gps_missing');
    else if (g.accuracy_m > th.gps.acceptM) {
      const low = g.accuracy_m > th.gps.warnUntilM;
      add(low ? 'gps_low_accuracy' : 'gps_accuracy_warning', {
        detail: `±${Math.round(g.accuracy_m)} m`,
        evidence: { accuracyM: Math.round(g.accuracy_m), thresholdM: low ? th.gps.warnUntilM : th.gps.acceptM },
      });
    }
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
 * Consecutive GPS fixes of one interviewer. A pair is timed either by the two
 * capture times or by the two interviews' finish/start times, never a mix.
 */
function travelFlags(list, th, add) {
  const fixes = list
    .map((r) => ({ r, g: fixOf(r) }))
    .filter((x) => x.g && !((x.g.accuracy_m ?? 0) > th.gps.warnUntilM))
    .map((x) => ({ ...x, captured: ms(x.g.captured_at) }));
  const allCaptured = fixes.every((x) => Number.isFinite(x.captured));
  const key = (x) => (allCaptured ? x.captured : ms(x.r.started_at) || 0);
  fixes.sort((a, b) => key(a) - key(b) || byId(a.r, b.r));

  for (let i = 1; i < fixes.length; i += 1) {
    const prev = fixes[i - 1];
    const cur = fixes[i];
    const captured = Number.isFinite(prev.captured) && Number.isFinite(cur.captured);
    if (!captured && (durationS(prev.r) < 0 || durationS(cur.r) < 0)) continue;
    const seconds = captured
      ? (cur.captured - prev.captured) / 1000
      : (ms(cur.r.started_at) - ms(prev.r.completed_at)) / 1000;
    if (!(seconds >= 0)) continue; // overlapping or unusable times
    const metres = haversineMeters(prev.g, cur.g);
    if (metres <= th.minTravelM) continue;
    const speed = seconds > 0 ? (metres / seconds) * 3.6 : null;
    if (speed !== null && speed <= th.maxSpeedKmh) continue;
    add(cur.r.survey_id, 'impossible_travel', {
      related: [prev.r.survey_id],
      detail: `${(metres / 1000).toFixed(1)} km`,
      evidence: {
        distanceM: Math.round(metres),
        elapsedS: Math.round(seconds),
        speedKmh: speed === null ? null : Math.round(speed),
        thresholdKmh: th.maxSpeedKmh,
        timingSource: captured ? 'gps_captured_at' : 'interview_times',
      },
    });
  }
}

/** Every earlier interview still running when one starts. Long and invalid intervals are left out. */
function overlapFlags(list, th, add) {
  const intervals = list
    .map((r) => ({ r, start: ms(r.started_at), end: ms(r.completed_at) }))
    .filter((x) => x.end >= x.start && x.end - x.start < th.longInterviewSeconds * 1000)
    .sort((a, b) => a.start - b.start || byId(a.r, b.r));
  let active = [];
  for (const cur of intervals) {
    active = active.filter((p) => p.end > cur.start);
    if (active.length) {
      const related = ids(active.map((p) => p.r));
      add(cur.r.survey_id, 'overlapping_interviews', { related, evidence: { count: related.length } });
    }
    active.push(cur);
  }
}

/**
 * @param {Array} records normalised {survey_id, survey_type, owner_id, interviewer, started_at, completed_at, envelope, ...}
 * @returns {Map<string, Array<{code, message, detail?, related?, evidence?}>>} flags by survey_id (every record has an entry).
 *   `evidence` holds language-free values for the screen; `message` and `detail` feed the Excel export.
 */
export function computeFlags(records, th = THRESHOLDS) {
  const out = new Map(records.map((r) => [r.survey_id, perRecordFlags(r, th)]));
  const add = (id, code, extra = {}) => out.get(id).push({ code, message: FLAG_MESSAGES[code], ...extra });
  const retail = records.filter((r) => r.survey_type === 'luanda_retail');

  // Same seller phone in more than one interview (possibly different interviewers).
  for (const [phone, group] of groupBy(retail, (r) => answerOf(r, 'seller_phone') || null)) {
    if (group.length < 2) continue;
    for (const r of group) add(r.survey_id, 'possible_duplicate_phone', { related: ids(group.filter((o) => o !== r)), evidence: { phone } });
  }

  // Locations within the radius (only reliable fixes are compared).
  const withGps = retail.map((r) => ({ r, g: fixOf(r) })).filter((x) => x.g);
  for (let i = 0; i < withGps.length; i += 1) {
    const related = [];
    let nearest = Infinity;
    for (let j = 0; j < withGps.length; j += 1) {
      if (i !== j && closeFixes(withGps[i].g, withGps[j].g, th.duplicateRadiusM, th.gps.warnUntilM)) {
        related.push(withGps[j].r);
        nearest = Math.min(nearest, haversineMeters(withGps[i].g, withGps[j].g));
      }
    }
    if (related.length) {
      add(withGps[i].r.survey_id, 'possible_duplicate_location', {
        related: ids(related), evidence: { distanceM: Math.round(nearest), radiusM: th.duplicateRadiusM },
      });
    }
  }

  // Per interviewer: travel plausibility, overlaps, volume.
  for (const list of groupBy(records, (r) => r.owner_id).values()) {
    travelFlags(list, th, add);
    overlapFlags(list, th, add);
    const byEnd = [...list].sort((a, b) => ms(a.completed_at) - ms(b.completed_at) || byId(a, b));
    for (let i = 0; i < byEnd.length; i += 1) {
      const windowEnd = ms(byEnd[i].completed_at);
      const inHour = byEnd.filter((r) => ms(r.completed_at) <= windowEnd && ms(r.completed_at) > windowEnd - 3_600_000);
      if (inHour.length > th.maxPerHour) {
        add(byEnd[i].survey_id, 'too_many_per_hour', {
          detail: `${inHour.length}/h`,
          related: ids(inHour.filter((r) => r !== byEnd[i])),
          evidence: { count: inHour.length, limit: th.maxPerHour },
        });
      }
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
      medianDurationS: median(list.map(durationS).filter((d) => d >= 0)),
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
