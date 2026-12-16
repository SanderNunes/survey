// Counting primitives. Every result states its base (eligible interviews), how many answered
// and how many did not; unanswered and "not applicable" cannot be told apart in stored
// interviews, so they share one honestly-named bucket (`missing`). Percentages use `answered`.
export const SMALL_N = 30; // below this the figures are descriptive only (not a significance claim)
const NON_OPERATOR = new Set(['NO_DATA', 'DONT_KNOW', 'NONE', 'NOT_SOLD', 'NO', 'NONE_IN_STOCK']);

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);
const sortRows = (a, b) => b.count - a.count || String(a.label).localeCompare(String(b.label));

function finish(rows, base, answered) {
  rows.sort(sortRows);
  const real = rows.filter((r) => !r.nonOperator);
  const top = real[0]?.count;
  const tied = top > 0 ? real.filter((r) => r.count === top) : [];
  return {
    base, answered, missing: base - answered, small: answered < SMALL_N,
    rows, tiedTop: tied.length > 1 ? tied.map((r) => r.code) : [],
  };
}
function bump(map, item, id) {
  const key = String(item.code);
  const cur = map.get(key) ?? { code: item.code, label: item.label, labelKey: item.labelKey, nonOperator: item.nonOperator ?? NON_OPERATOR.has(item.code), count: 0, ids: [] };
  cur.count += 1;
  cur.ids.push(id);
  map.set(key, cur);
}
const withPct = (rows, answered) => rows.map((r) => ({ ...r, pct: pct(r.count, answered) }));

/** getter(rec) -> {code,label,labelKey?} | null. */
export function tallySingle(records, getter) {
  const map = new Map();
  let answered = 0;
  for (const r of records) {
    const v = getter(r);
    if (!v) continue;
    answered += 1;
    bump(map, v, r.survey_id);
  }
  const out = finish([...map.values()], records.length, answered);
  return { ...out, rows: withPct(out.rows, answered) };
}

/** getter(rec) -> [{code,label}] | null. Percentages are of RESPONDENTS, so rows may sum above 100%. */
export function tallyMulti(records, getter) {
  const map = new Map();
  let answered = 0;
  for (const r of records) {
    const v = getter(r);
    if (!v) continue;
    answered += 1;
    for (const item of v) bump(map, item, r.survey_id);
  }
  const out = finish([...map.values()], records.length, answered);
  return { ...out, rows: withPct(out.rows, answered) };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** getter(rec) -> number | null. null is "unknown" and is never counted as zero. */
export function tallyNumber(records, getter) {
  const vals = [];
  for (const r of records) { const v = getter(r); if (v !== null) vals.push({ v, id: r.survey_id }); }
  const nums = vals.map((x) => x.v);
  return {
    base: records.length, answered: nums.length, missing: records.length - nums.length, small: nums.length < SMALL_N,
    stats: nums.length ? { min: Math.min(...nums), median: median(nums), max: Math.max(...nums) } : null,
    zeroCount: nums.filter((n) => n === 0).length,
    ids: vals.map((x) => x.id),
    values: nums,
  };
}

/** Mean of Likert codes among answered rows; ordinal scale, descriptive only. */
export function likertMean(rows) {
  const n = rows.reduce((s, r) => s + r.count, 0);
  if (!n) return null;
  return Math.round((rows.reduce((s, r) => s + Number(r.code) * r.count, 0) / n) * 100) / 100;
}
