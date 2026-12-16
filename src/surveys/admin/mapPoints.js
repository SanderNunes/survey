// Pure map data for the admin "Mapa" view. No storage, network or DOM.
// Carries no phone number and no free text. Only retail interviews capture GPS today; a customer
// interview is mapped only if it ever carries a captured fix (no data is invented).
import { enrich } from './filters.js';

/** Display bands for the reported GPS accuracy (metres). Configurable; not a verification of location. */
export const ACCURACY_BANDS = Object.freeze({ highM: 20, moderateM: 50 });

export function accuracyBand(m) {
  if (!Number.isFinite(m)) return 'unknown';
  if (m <= ACCURACY_BANDS.highM) return 'high';
  if (m <= ACCURACY_BANDS.moderateM) return 'moderate';
  return 'low';
}

const answerOf = (rec, id) => rec.envelope?.answers?.find((a) => a.id === id);

/**
 * @param records the (already filtered) interviews
 * @returns {{points: Array, total: number, gpsCapable: number, invalid: number, withoutFix: number}}
 *   gpsCapable = interviews of a survey that can carry GPS; invalid = a fix with unusable coordinates;
 *   withoutFix = capable interviews with no captured fix (denied, unavailable, missing).
 */
export function buildMapPoints(records) {
  const points = [];
  let gpsCapable = 0;
  let invalid = 0;
  let withoutFix = 0;
  for (const rec of records) {
    const gps = answerOf(rec, 'gps');
    if (rec.survey_type !== 'luanda_retail' && !gps) continue; // the survey has no GPS question
    gpsCapable += 1;
    const g = gps?.answer;
    if (g?.status !== 'captured') { withoutFix += 1; continue; }
    const lat = Number(g.latitude);
    const lng = Number(g.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) { invalid += 1; continue; }
    const accuracy = g.accuracy_m === null || g.accuracy_m === undefined || g.accuracy_m === '' ? NaN : Number(g.accuracy_m);
    const outlet = answerOf(rec, 'outlet_type');
    const brands = answerOf(rec, 'branding')?.answer ?? [];
    points.push({
      survey_id: rec.survey_id,
      surveyType: rec.survey_type,
      lat,
      lng,
      accuracy_m: Number.isFinite(accuracy) ? accuracy : null,
      accuracyBand: accuracyBand(accuracy),
      outletType: { code: outlet?.answer?.code ?? 'UNKNOWN', label: outlet?.answer?.label ?? '–' },
      municipality: enrich(rec).municipality,
      operators: brands.map((b) => b.code).filter((c) => c !== 'NONE'),
      brands: brands.map((b) => ({ code: b.code, label: b.label })),
      interviewer: rec.interviewer || rec.owner_id || '',
      completed_at: rec.completed_at,
      record: rec,
    });
  }
  return { points, total: records.length, gpsCapable, invalid, withoutFix };
}

/** Map-local filters (the shared dashboard filters are applied before this). */
export function filterPoints(points, { operators = [], band = '', photo = '' } = {}, index = {}) {
  return points.filter((p) => {
    if (operators.length && !operators.some((o) => p.operators.includes(o))) return false;
    if (band && p.accuracyBand !== band) return false;
    const has = !!index[p.survey_id]?.photoName;
    if (photo === 'with' && !has) return false;
    if (photo === 'without' && has) return false;
    return true;
  });
}

/** Counts from real records only; null = unknown (never a fake 0 or NaN). */
export function summarizePoints(points, built) {
  const acc = points.map((p) => p.accuracy_m).filter((x) => x !== null);
  return {
    mapped: points.length,
    total: built.total,
    retail: points.filter((p) => p.surveyType === 'luanda_retail').length,
    customer: points.filter((p) => p.surveyType === 'luanda_customer').length,
    municipalities: new Set(points.map((p) => p.municipality).filter((m) => m && m !== '–')).size,
    coverage: built.gpsCapable ? Math.round((built.gpsCapable - built.withoutFix - built.invalid) / built.gpsCapable * 1000) / 10 : null,
    avgAccuracy: acc.length ? Math.round(acc.reduce((a, b) => a + b, 0) / acc.length) : null,
  };
}

/** Operator codes seen on the points, most frequent first (for the operator filter). */
export function operatorsSeen(points) {
  const n = new Map();
  for (const p of points) for (const o of p.operators) n.set(o, (n.get(o) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([code, count]) => ({ code, count }));
}
