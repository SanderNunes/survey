// Pure adapters: existing tally/metric results and records -> chart-ready data. No React.
// Unknown stays unknown (counted as missing), never drawn as zero. Percentages carry their base.
import { localDay, shiftDay } from '@/surveys/admin/filters';
import { MAX_CATEGORIES } from './palette.js';

/** Rows from a tally -> chart slices. `base` is what percentages are over (answered). */
export function toSlices(metric) {
  return metric.rows.map((r) => ({
    key: String(r.code), label: r.label, labelKey: r.labelKey, value: r.count, pct: r.pct, ids: r.ids,
    nonOperator: !!r.nonOperator, base: metric.answered,
  }));
}

/** Which chart suits a metric. Multiple choice is never a donut: respondent percentages can exceed 100%. */
export function chartForMetric(metric) {
  if (metric.kind === 'num') return metric.answered ? 'histogram' : 'empty';
  if (!metric.rows || metric.rows.length === 0) return 'empty';
  if (metric.kind === 'multi') return 'bar';
  if (metric.kind === 'likert') return 'likert';
  return metric.rows.length <= MAX_CATEGORIES - 1 ? 'donut' : 'bar';
}

/** Equal-width style bins from explicit edges; last bin is open-ended. `unknown` counts non-finite values. */
export function histogram(values, edges, labelOf) {
  const bins = edges.map((from, i) => ({ from, to: edges[i + 1] ?? Infinity, count: 0, label: labelOf(from, edges[i + 1]) }));
  let unknown = 0;
  for (const v of values) {
    if (!Number.isFinite(v)) { unknown += 1; continue; }
    const b = bins.find((x) => v >= x.from && v < x.to) ?? bins[bins.length - 1];
    b.count += 1;
  }
  return { bins, unknown, total: values.length - unknown };
}

const secs = (r) => (Date.parse(r.completed_at) - Date.parse(r.started_at)) / 1000;
export const DURATION_EDGES = [0, 120, 240, 360, 480, 600];
export function durationBins(records) {
  const label = (a, b) => (b === undefined ? `${a / 60}m+` : `${a / 60}–${b / 60}m`);
  return histogram(records.map((r) => { const s = secs(r); return Number.isFinite(s) && s >= 0 ? s : NaN; }), DURATION_EDGES, label);
}

export const GPS_EDGES = [0, 10, 25, 50, 100];
export function gpsAccuracyBins(records) {
  const retail = records.filter((r) => r.survey_type === 'luanda_retail');
  const vals = []; let noGps = 0;
  for (const r of retail) {
    const g = r.envelope?.answers?.find((a) => a.id === 'gps')?.answer;
    if (g?.status === 'captured' && Number.isFinite(g.accuracy_m)) vals.push(g.accuracy_m); else noGps += 1;
  }
  const label = (a, b) => (b === undefined ? `${a} m+` : `${a}–${b} m`);
  return { ...histogram(vals, GPS_EDGES, label), noGps, retailCount: retail.length };
}

const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Luanda', weekday: 'short', hour: '2-digit', hourCycle: 'h23' });
/** 7 x 24 counts (Mon..Sun, hour 0..23) in Angola time. Invalid timestamps are excluded and counted. */
export function activityMatrix(records) {
  const m = Array.from({ length: 7 }, () => Array(24).fill(0));
  const ids = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => []));
  let invalid = 0;
  for (const r of records) {
    const ms = Date.parse(r.completed_at);
    if (!Number.isFinite(ms)) { invalid += 1; continue; }
    const parts = Object.fromEntries(hourFmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
    const d = WD.indexOf(parts.weekday); const h = Number(parts.hour);
    if (d < 0 || !Number.isFinite(h)) { invalid += 1; continue; }
    m[d][h] += 1; ids[d][h].push(r.survey_id);
  }
  return { matrix: m, ids, invalid, max: Math.max(0, ...m.flat()) };
}

/** Daily counts split by survey type over the last `days` days (Angola time). */
export function perDayBySurvey(records, days = 14, now = new Date()) {
  const today = localDay(now.toISOString());
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) out.push({ day: shiftDay(today, -i), customer: 0, retail: 0 });
  const idx = new Map(out.map((o) => [o.day, o]));
  for (const r of records) {
    const o = idx.get(localDay(r.completed_at));
    if (o) o[r.survey_type === 'luanda_retail' ? 'retail' : 'customer'] += 1;
  }
  return out;
}

/** Interviews per interviewer split by survey type. Grouped by stable owner id. */
export function byInterviewer(records) {
  const by = new Map();
  for (const r of records) {
    const k = r.owner_id || r.interviewer || 'unknown';
    const c = by.get(k) ?? { owner_id: k, name: '', customer: 0, retail: 0 };
    if (r.interviewer) c.name = r.interviewer;
    c[r.survey_type === 'luanda_retail' ? 'retail' : 'customer'] += 1;
    by.set(k, c);
  }
  return [...by.values()].map((c) => ({ ...c, name: c.name || c.owner_id, total: c.customer + c.retail })).sort((a, b) => b.total - a.total);
}

/** Flag code -> number of INTERVIEWS carrying it (one interview can carry several). */
export function flagCounts(records, flags) {
  const counts = new Map();
  for (const r of records) for (const f of new Set((flags.get(r.survey_id) ?? []).map((x) => x.code))) counts.set(f, (counts.get(f) ?? 0) + 1);
  return counts;
}
export function composition(records, flags) {
  const flagged = records.filter((r) => (flags.get(r.survey_id) ?? []).length > 0);
  return { total: records.length, flagged: flagged.length, clean: records.length - flagged.length, flaggedIds: flagged.map((r) => r.survey_id), cleanIds: records.filter((r) => !(flags.get(r.survey_id) ?? []).length).map((r) => r.survey_id) };
}

/** Likert rows (codes 1..5) -> one stacked row in fixed order; absent scores are 0 only because they were not chosen. */
export function likertSegments(metric) {
  return [1, 2, 3, 4, 5].map((c) => {
    const r = metric.rows.find((x) => Number(x.code) === c);
    return { key: String(c), label: r?.label ?? String(c), value: r?.count ?? 0, pct: r?.pct ?? 0, ids: r?.ids ?? [], base: metric.answered };
  });
}

/** Table alternative rows for any slice list. */
export const sliceTable = (slices, labelOf = (s) => s.label) => ({
  columns: ['label', 'count', 'pct'],
  rows: slices.map((s) => [labelOf(s), s.value, s.pct ?? '']),
});

/** Up to `k` equal-width bins over the observed range of a numeric answer (min/max shown in the labels). */
export function numericBins(values, k = 6) {
  const v = values.filter(Number.isFinite);
  if (v.length === 0) return { bins: [], unknown: values.length, total: 0 };
  const lo = Math.min(...v); const hi = Math.max(...v);
  if (lo === hi) return { bins: [{ from: lo, to: hi, count: v.length, label: String(lo) }], unknown: values.length - v.length, total: v.length };
  const step = Math.ceil((hi - lo + 1) / k);
  const edges = Array.from({ length: k }, (_, i) => lo + i * step).filter((e) => e <= hi);
  const label = (a, b) => (b === undefined ? `${a}+` : `${a}–${b - 1}`);
  return histogram(v, edges, label);
}
